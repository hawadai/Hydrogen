import io
from PIL import Image, ImageOps
import zxingcpp
from .common import result, finish, reject, flag
from .links import add_links, URL_RE

def scan_qr(raw,preview=False):
    try:
        with Image.open(io.BytesIO(raw),formats=["JPEG","PNG","WEBP","BMP"]) as image:
            if image.width*image.height>12000000 or getattr(image,"is_animated",False):
                reject("Use a still QR image up to 12 megapixels.")
            codes=zxingcpp.read_barcodes(ImageOps.exif_transpose(image).convert("RGB"),formats=zxingcpp.QRCode)
    except (OSError,ValueError,RuntimeError,Image.DecompressionBombError):
        reject("Could not read QR image.")
    r=result("qr")
    entries=[]
    destinations=[]
    for code in codes[:8]:
        text=code.text.strip()
        prefix=text.split(":",1)[0].lower()
        if URL_RE.fullmatch(text):
            kind="url"
            destinations.append(text)
        elif prefix=="wifi":
            kind="wifi"
        elif prefix in ("upi","bitcoin","ethereum","payto","solana","lightning"):
            kind="payment"
            flag(r,"payment_qr","Payment QR. Verify recipient and amount before proceeding.","info")
        elif prefix in ("sms","smsto","mailto","tel","geo","otpauth","data","javascript"):
            kind=prefix
            if prefix in ("data","javascript"):
                flag(r,"active_qr","QR contains an active URI scheme. Do not execute.")
        elif text.upper().startswith("BEGIN:VCARD"):
            kind="contact"
        else:
            kind="text"
        item={"type":kind,"characters":len(text)}
        if preview and kind not in ("wifi","otpauth"):
            item["preview"]=text[:4096]
        entries.append(item)
    r.update(codes=entries)
    r["checks"]["decode"]="completed" if 0<len(codes)<=8 else "partial"
    if not codes:
        r["limitations"].append("No readable QR code found.")
    if len(codes)>8:
        r["limitations"].append("Only the first eight codes were reviewed.")
    r["limitations"].append("Local destination checks only. Nothing was opened or executed.")
    add_links(r,destinations)
    return finish(r)
