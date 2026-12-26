"""Unverified file hints and visible text. Avoid returning raw EXIF or OCR transcripts."""
from functools import lru_cache
from itertools import islice
import logging
import re
import cv2
from PIL import Image

LABELS = re.compile(
    r"\b(?:Sora|OpenAI|ChatGPT|DALL[ .-]?E|Midjourney|Stable Diffusion|ComfyUI|"
    r"Adobe Firefly|Kling AI|RunwayML|Veo [23]|Google Gemini|Meta AI|Pika Labs|"
    r"SynthID|AI[- ]generated|generated (?:by|with) AI|made with AI|AI[- ]edited|AI info)\b",
    re.I | re.ASCII)
MARKERS = re.compile(r"compositeWithTrainedAlgorithmicMedia|trainedAlgorithmicMedia",re.I|re.ASCII)
CREDENTIAL = re.compile(r"c2pa[.:/]|urn:c2pa",re.I|re.ASCII)

def terms(expr,text):
    return sorted(set(m.group() for m in islice(expr.finditer(text),512)),key=str.lower)[:48]

def structured(path,video):
    if video:
        import av
        with open(path,"rb") as stream:
            fmt = "matroska" if stream.read(4)==bytes.fromhex("1a45dfa3") else "mov"
            stream.seek(0)
            with av.open(stream,format=fmt,options={"protocol_whitelist":"pipe"}) as media:
                yield "container",media.metadata
                for s in islice(media.streams,16):
                    yield "stream",s.metadata
    else:
        with Image.open(path) as img:
            # PNG can store compressed text after the pixels.
            if img.format=="PNG":
                yield "PNG",img.text
            yield "image_info",img.info
            exif=img.getexif()
            yield "EXIF",exif
            if 34665 in exif:
                yield "EXIF",exif.get_ifd(34665)

def metadata(path,video):
    names,markers,locations=set(),set(),set()
    credential=False
    def inspect(source,text):
        nonlocal credential
        # ASCII-only raw scan keeps binary chunks from turning into long strings.
        lower=text.lower()
        found=terms(LABELS,text)
        tags=terms(MARKERS,text)
        hint=bool(CREDENTIAL.search(lower))
        if found or tags or hint:
            locations.add(source)
        names.update(x.lower() for x in found)
        markers.update(tags)
        credential |= hint
    size=path.stat().st_size
    cap=4*1024**2
    with path.open("rb") as stream:
        if size<=2*cap:
            inspect("file_bytes",stream.read().decode("latin1"))
        else:
            inspect("file_start",stream.read(cap).decode("latin1"))
            stream.seek(-cap,2)
            inspect("file_end",stream.read(cap).decode("latin1"))
    status="scanned"
    try:
        budget=2*1024**2
        for source,fields in structured(path,video):
            for key,value in fields.items():
                if not isinstance(value,(str,bytes)):
                    continue
                if budget<=0:
                    status="partial"
                    break
                if len(value)>budget:
                    status="partial"
                value=value[:budget]
                budget-=len(value)
                if isinstance(value,bytes):
                    value=value.decode("latin1").replace("\0","")
                inspect(source,str(key)[:256]+" "+value)
    except Exception:
        status="partial"
        logging.warning("Structured metadata unavailable")
    return dict(status=status,keywords=sorted(names),source_markers=sorted(markers),
                c2pa_hint=credential,matched_locations=sorted(locations),
                raw_scan_truncated=size>2*cap,verified=False)

@lru_cache(maxsize=1)
def reader():
    try:
        from rapidocr_onnxruntime import RapidOCR
        return RapidOCR(intra_op_num_threads=2,inter_op_num_threads=1,
                        use_cls=False,det_limit_type='max',det_limit_side_len=1280)
    except Exception:
        logging.exception("OCR unavailable")
        return None

def visible(frame):
    engine=reader()
    if engine is None:
        return {"status":"unavailable","matches":[]}
    try:
        h,w=frame.shape[:2]
        scale=min(2,1440/max(h,w))
        resized=cv2.resize(frame,(max(1,round(w*scale)),max(1,round(h*scale))),
                           interpolation=cv2.INTER_CUBIC if scale>1 else cv2.INTER_AREA)
        lines,_=engine(resized)
        matches=[]
        for points,text,confidence in lines or []:
            labels=terms(LABELS," ".join(text.split()))
            if not labels:
                continue
            xs,ys=zip(*points)
            x1,y1=max(0,round(min(xs)/scale)),max(0,round(min(ys)/scale))
            x2,y2=min(w,round(max(xs)/scale)),min(h,round(max(ys)/scale))
            matches.append(dict(labels=labels,xywh=[x1,y1,x2-x1,y2-y1],
                                ocr_score=round(float(confidence),4)))
        return {"status":"matched" if matches else "no_match","matches":matches[:32]}
    except Exception:
        logging.exception("Text recognition failed")
        return {"status":"error","matches":[]}

