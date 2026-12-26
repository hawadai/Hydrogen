"""Frame-level forensic signals. Scores are classifier outputs, never authenticity probabilities."""
import logging
import os
from functools import lru_cache
import cv2
import numpy as np
from PIL import Image, ImageOps
from models import ROOT, SPECS, valid
from signals import metadata, visible

MAX_PIXELS = 16000000
MARKS = {
    "SDXL": "101100111110110010010000011110111011000110011110",
    "StableDiffusionV1": "".join(f"{b:08b}" for b in b"StableDiffusionV1"),
}
cv2.setNumThreads(2)

def decode_votes(votes):
    checks = {}
    for name, pattern in MARKS.items():
        length = len(pattern)
        idx = np.arange(len(votes)) % length
        bits = np.bincount(idx, weights=votes, minlength=length)*2 >= np.bincount(idx, minlength=length)
        errors = int(np.count_nonzero(bits != np.array(list(pattern), dtype=int)))
        checks[name] = {"bit_errors": errors, "bits": length, "exact_match": errors == 0}
    return checks

def watermark(frame):
    # dwtDct compatibility: Haar low-pass U channel, 4x4 blocks, scale 36.
    h, w = (v//8*8 for v in frame.shape[:2])
    if h*w < 256**2 or min(h,w) < 64:
        return {"status":"too_small"}
    u = cv2.cvtColor(frame[:h,:w], cv2.COLOR_BGR2YUV)[:,:,1]
    low = u.reshape(h//2,2,w//2,2).sum(axis=(1,3),dtype=np.float32)*0.5
    blocks = low.reshape(h//8,4,w//8,4).transpose(0,2,1,3).reshape(-1,16)
    votes = (blocks[:,1:].max(axis=1) % 36) > 18
    checks = decode_votes(votes)
    found = any(x["exact_match"] for x in checks.values())
    return {"status":"exact_match" if found else "no_exact_match", "patterns":checks}

@lru_cache(maxsize=2)
def session(key):
    path = ROOT / (key+".onnx")
    if not valid(path, SPECS[key][-1]):
        return None
    try:
        import onnxruntime as ort
        opts = ort.SessionOptions()
        opts.intra_op_num_threads = min(os.cpu_count() or 2,4)
        return ort.InferenceSession(str(path),opts,providers=["CPUExecutionProvider"])
    except Exception:
        logging.exception("Model failed to load: %s",key)
        return None

def score(frame, key):
    model = session(key)
    if model is None:
        return {"status":"unavailable"}
    try:
        if key == "pixel":
            n, method, positive = 256, Image.Resampling.BICUBIC, 0
            mean, std = [.485,.456,.406], [.229,.224,.225]
        else:
            n, method, positive = 224, Image.Resampling.BILINEAR, 1
            mean, std = [.5]*3, [.5]*3
        image = Image.fromarray(cv2.cvtColor(frame,cv2.COLOR_BGR2RGB)).resize((n,n),method)
        pixels = (np.asarray(image)/255.0-mean)/std
        tensor = np.ascontiguousarray(pixels.transpose(2,0,1)[None],dtype=np.float32)
        logits = np.asarray(model.run(None,{model.get_inputs()[0].name:tensor})[0]).reshape(2)
        if not np.isfinite(logits).all():
            raise ValueError("Nonfinite logits")
        weights = np.exp(logits-logits.max())
        return {"status":"scored","score":round(float(weights[positive]/weights.sum()),5)}
    except Exception:
        logging.exception("Inference failed: %s",key)
        return {"status":"error"}

def faces(frame):
    h,w = frame.shape[:2]
    scale = min(1,960/max(h,w))
    gray = cv2.cvtColor(cv2.resize(frame,None,fx=scale,fy=scale),cv2.COLOR_BGR2GRAY)
    cascade = cv2.CascadeClassifier(cv2.data.haarcascades+"haarcascade_frontalface_default.xml")
    if cascade.empty():
        return {"status":"unavailable","faces":[]}
    boxes = cascade.detectMultiScale(cv2.equalizeHist(gray),1.1,5,minSize=(42,42))
    results = []
    for box in sorted(boxes,key=lambda b:b[2],reverse=True)[:4]:
        x,y,a,b = [int(v/scale) for v in box]
        pad = int(.22*a)
        crop = frame[max(0,y-pad):y+b+pad,max(0,x-pad):x+a+pad]
        results.append({"xywh":[x,y,a,b],**score(crop,"face")})
    status = "no_face"
    if results:
        states = {item["status"] for item in results}
        status = states.pop() if len(states)==1 else "partial"
    return {"status":status,"faces":results}

def frames(path, video, count):
    if not video:
        with Image.open(path,formats=["PNG","JPEG","WEBP","BMP"]) as img:
            if img.width*img.height > MAX_PIXELS or getattr(img,"is_animated",False):
                raise ValueError("Use a still image up to 16 megapixels")
            rgb = ImageOps.exif_transpose(img).convert("RGB")
            yield 0,None,cv2.cvtColor(np.asarray(rgb),cv2.COLOR_RGB2BGR)
        return
    cap = cv2.VideoCapture(str(path),cv2.CAP_FFMPEG)
    try:
        total = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
        fps = cap.get(cv2.CAP_PROP_FPS)
        area = cap.get(cv2.CAP_PROP_FRAME_WIDTH)*cap.get(cv2.CAP_PROP_FRAME_HEIGHT)
        if not cap.isOpened() or not 0<area<=MAX_PIXELS or not 0<total<=200000 or not 0<fps<=500:
            raise ValueError("Unsupported video, frame size or timing")
        for index in np.linspace(0,total-1,min(total,count),dtype=int):
            if index and not cap.set(cv2.CAP_PROP_POS_FRAMES,int(index)):
                raise ValueError("Video seek failed")
            ok, frame = cap.read()
            if not ok or frame.shape[0]*frame.shape[1]>MAX_PIXELS:
                raise ValueError("Video frame unreadable")
            yield int(index),round(index/fps,3),frame
    finally:
        cap.release()

def analyze(path, video, count):
    rows = []
    for index,t,frame in frames(path,video,count):
        rows.append(dict(frame=index,seconds=t,width=frame.shape[1],height=frame.shape[0],
                         watermark=watermark(frame),pixel=score(frame,"pixel"),deepfake=faces(frame),
                         visible=visible(frame)))
    labels=sorted({label for r in rows for match in r["visible"]["matches"] for label in match["labels"]})
    completed=sum(r["visible"]["status"] in ("matched","no_match") for r in rows)
    def stats(items):
        scores = [r["score"] for r in items if r["status"]=="scored"]
        return {"scored":len(scores),"median":round(float(np.median(scores)),5) if scores else None,
                "peak":max(scores,default=None)}
    return {"kind":"video" if video else "image","frames_checked":len(rows),
            "model_ready":{k:session(k) is not None for k in SPECS},"metadata":metadata(path,video),
            "summary":{"watermark_frames":[r["frame"] for r in rows if r["watermark"]["status"]=="exact_match"],
                       "visible":{"labels":labels,"frames_read":completed,
                                  "matched_frames":[r["frame"] for r in rows if r["visible"]["matches"]]},
                       "pixel":stats([r["pixel"] for r in rows]),
                       "deepfake":stats([f for r in rows for f in r["deepfake"]["faces"]])},
            "frames":rows,"notice":"Scores are uncalibrated. Text may be captions and tags may be edited. C2PA hints are unverified. Missing signals are inconclusive."}
