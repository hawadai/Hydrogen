from pathlib import Path
import os
import tempfile
import threading
import cv2
from fastapi import FastAPI, HTTPException, UploadFile, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from PIL import Image
from detector import analyze, session
from models import SPECS
from signals import reader

app = FastAPI(title="Framecheck", version="2.0")
base = Path(__file__).parent
limit = 100*1024*1024
busy = threading.Lock()
if os.getenv("UI_ORIGIN"):
    app.add_middleware(CORSMiddleware,allow_origins=[os.environ["UI_ORIGIN"]],
                       allow_methods=["GET","POST"],allow_headers=["Content-Type"])

@app.get("/")
def page():
    return FileResponse(base/"index.html")

@app.get("/client.js")
def client():
    return FileResponse(base/"client.js",media_type="text/javascript")

@app.get("/health")
def health():
    return {"models":{k:session(k) is not None for k in SPECS},"ocr_ready":reader() is not None,
            "watermarks":["SDXL","StableDiffusionV1"]}

@app.post("/analyze")
def scan(file: UploadFile, samples: int = Query(8,ge=2,le=24)):
    ext = Path(file.filename or "").suffix.lower()
    video = ext in {".mp4",".mov",".webm",".m4v"}
    if not video and ext not in {".png",".jpg",".jpeg",".bmp",".webp"}:
        raise HTTPException(415,"Choose a supported still image or video.")
    if file.size and file.size>limit:
        raise HTTPException(413,"Maximum upload is 100 MiB.")
    if not busy.acquire(blocking=False):
        raise HTTPException(429,"Scanner busy. Retry shortly.")
    try:
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder)/("input"+ext)
            with path.open("wb") as output:
                while chunk:=file.file.read(1024*1024):
                    if output.tell()+len(chunk)>limit:
                        raise HTTPException(413,"Maximum upload is 100 MiB.")
                    output.write(chunk)
            if video:
                with path.open("rb") as stream:
                    head=stream.read(16)
                if head[4:8]!=b"ftyp" and head[:4]!=bytes.fromhex("1a45dfa3"):
                    raise HTTPException(422,"Expected MP4, QuickTime or WebM container.")
            try:
                return analyze(path,video,samples)
            except (OSError,ValueError,cv2.error,Image.DecompressionBombError,OverflowError):
                raise HTTPException(422,"Cannot decode media. Check codec, dimensions and file integrity.")
    finally:
        busy.release()
