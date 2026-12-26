"""Draws the sample images and videos offered on the media page: python make_examples.py

Every sample is a drawing made by this script. None is a real photo or real AI output. Each carries
a clue put there on purpose (or none), so visitors can see what the scanner does and does not find.
"""
from pathlib import Path

import av
import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont, PngImagePlugin

from detector import MARKS

OUT = Path(__file__).resolve().parent.parent / "frontend" / "public" / "examples" / "media"
W, H = 960, 640


def font(size):
    return ImageFont.load_default(size)


def sky(top, bottom, w=W, h=H):
    t = np.linspace(0, 1, h)[:, None, None]
    rows = np.array(top) * (1 - t) + np.array(bottom) * t
    return Image.fromarray(np.repeat(rows, w, axis=1).astype(np.uint8))


def mountains(w=W, h=H):
    img = sky((110, 160, 220), (225, 235, 245), w, h)
    d = ImageDraw.Draw(img)
    for points, colour in [
        ([(0, .72), (.22, .26), (.45, .72)], (120, 135, 160)),
        ([(.25, .72), (.55, .14), (.88, .72)], (95, 110, 140)),
        ([(.68, .72), (.86, .34), (1, .72)], (125, 140, 165)),
    ]:
        xy = [(x * w, y * h) for x, y in points]
        d.polygon(xy, fill=colour)
        (x0, y0), (px, py), (x1, y1) = xy
        snow = .28
        d.polygon([(px, py), (px + (x0 - px) * snow, py + (y0 - py) * snow), (px, py + h * .08),
                   (px + (x1 - px) * snow, py + (y1 - py) * snow)], fill=(248, 250, 252))
    d.rectangle([0, h * .72, w, h], fill=(70, 120, 80))
    return img


def lake():
    img = sky((250, 150, 90), (255, 215, 150))
    d = ImageDraw.Draw(img)
    d.ellipse([390, 210, 570, 390], fill=(255, 240, 200))
    d.rectangle([0, 360, W, H], fill=(60, 90, 130))
    for i, y in enumerate(range(385, 620, 26)):
        d.line([(360 - i * 12, y), (600 + i * 12, y)], fill=(245, 190, 130), width=5)
    return img


def city():
    img = sky((30, 35, 75), (110, 80, 130))
    d = ImageDraw.Draw(img)
    for i, height in enumerate([220, 340, 180, 400, 260, 320, 200, 360]):
        x = i * 120
        d.rectangle([x + 8, H - height, x + 112, H], fill=(25, 28, 45))
        for wx in range(x + 24, x + 96, 24):
            for wy in range(H - height + 22, H - 30, 34):
                if (wx + wy) % 5:
                    d.rectangle([wx, wy, wx + 10, wy + 16], fill=(250, 215, 110))
    return img


def flags(w=W, h=H, shift=0):
    img = sky((150, 190, 230), (230, 240, 250), w, h)
    d = ImageDraw.Draw(img)
    colours = [(40, 90, 200), (240, 240, 240), (200, 50, 50), (50, 140, 80), (235, 200, 50)]
    for row, (y0, drop) in enumerate([(.18, .14), (.45, .1)]):
        line = lambda x: h * (y0 + drop * x / w) + h * .03 * np.sin(x / w * np.pi)
        d.line([(x, line(x)) for x in range(0, w + 1, 20)], fill=(70, 70, 70), width=2)
        step = w // 11
        for i in range(11):
            x = i * step + 8
            sway = np.sin(shift / 3 + i + row) * w * .006
            d.polygon([(x, line(x)), (x + step * .7, line(x + step * .7)),
                       (x + step * .7 + sway, line(x + step * .7) + h * .1), (x + sway, line(x) + h * .1)],
                      fill=colours[i % 5])
    d.rectangle([0, h * .82, w, h], fill=(120, 105, 90))
    return img


def label(img, text, size=34):
    d = ImageDraw.Draw(img)
    box = d.textbbox((0, 0), text, font=font(size))
    w, h = box[2] - box[0], box[3] - box[1]
    x, y = img.width - w - 36, img.height - h - 36
    d.rectangle([x - 14, y - 12, x + w + 14, y + h + 16], fill=(20, 20, 30))
    d.text((x - box[0], y - box[1]), text, font=font(size), fill=(255, 255, 255))
    return img


def watermarked(img, pattern):
    """Writes one of the two public dwtDct test patterns into the colour channel of a drawing."""
    bgr = cv2.cvtColor(np.asarray(img), cv2.COLOR_RGB2BGR)
    yuv = cv2.cvtColor(bgr, cv2.COLOR_BGR2YUV)
    yuv[:, :, 0] = np.clip(yuv[:, :, 0], 60, 195)  # keeps the conversion from clipping
    yuv[:, :, 1] = 110
    yuv[:, :, 2] = np.clip(yuv[:, :, 2], 100, 160)
    h, w = yuv.shape[0] // 8 * 8, yuv.shape[1] // 8 * 8
    for i in range((h // 8) * (w // 8)):
        y, x = divmod(i, w // 8)
        yuv[y * 8 + 2:y * 8 + 4, x * 8 + 2:x * 8 + 4, 1] = 139 if pattern[i % len(pattern)] == "1" else 130
    return Image.fromarray(cv2.cvtColor(cv2.cvtColor(yuv, cv2.COLOR_YUV2BGR), cv2.COLOR_BGR2RGB))


def images():
    mountains().save(OUT / "01-hill.jpg", quality=88)
    label(lake(), "Generated with Sora").save(OUT / "02-sora.jpg", quality=88)
    label(city(), "Made with AI").save(OUT / "03-made.jpg", quality=88)

    exif = Image.Exif()
    exif[305] = "Midjourney"  # Software
    flags().save(OUT / "04-mj.jpg", quality=88, exif=exif)

    info = PngImagePlugin.PngInfo()
    info.add_text("parameters", "ComfyUI workflow compositeWithTrainedAlgorithmicMedia")
    lake().save(OUT / "05-comfy.png", pnginfo=info, optimize=True)

    info = PngImagePlugin.PngInfo()
    info.add_text("Claim", "urn:c2pa:sample-for-testing")
    city().save(OUT / "06-c2pa.png", pnginfo=info, optimize=True)

    label(mountains(), "Adobe Firefly").save(OUT / "07-fire.jpg", quality=88)
    watermarked(mountains(), MARKS["SDXL"]).save(OUT / "08-sdxl.png", optimize=True)
    watermarked(flags(), MARKS["StableDiffusionV1"]).save(OUT / "09-sd1.png", optimize=True)

    exif = Image.Exif()
    exif[271], exif[272], exif[306] = "Sample Camera", "Demo 1", "2026:12:01 10:30:00"
    gps = exif.get_ifd(0x8825)
    gps.update({1: "N", 2: (27.0, 42.0, 0.0), 3: "E", 4: (85.0, 19.0, 0.0)})
    city().save(OUT / "10-gps.jpg", quality=88, exif=exif)


def video(name, frame_at, comment=None, frames=36):
    w, h = 640, 360
    with av.open(str(OUT / name), mode="w", format="mp4", options={"movflags": "faststart"}) as out:
        if comment:
            out.metadata["comment"] = comment
        stream = out.add_stream("libx264", rate=12)
        stream.width, stream.height, stream.pix_fmt = w, h, "yuv420p"
        stream.options = {"crf": "26"}
        for i in range(frames):
            frame = av.VideoFrame.from_image(frame_at(i, w, h))
            frame.pts = i
            out.mux(stream.encode(frame))
        out.mux(stream.encode())


def sunrise(i, w, h):
    img = sky((60 + i * 2, 90 + i * 3, 160 + i * 2), (255, 190, 130), w, h)
    d = ImageDraw.Draw(img)
    y = h * .8 - i * 5
    d.ellipse([w * .4, y, w * .4 + 130, y + 130], fill=(255, 225, 140))
    d.polygon([(0, h), (w * .3, h * .55), (w * .55, h), ], fill=(70, 80, 110))
    d.polygon([(w * .35, h), (w * .72, h * .5), (w, h)], fill=(55, 65, 95))
    return img


def videos():
    video("11-sun.mp4", sunrise)
    video("12-sora.mp4", lambda i, w, h: label(flags(w, h, i), "Generated with Sora", 26))
    video("13-late.mp4",
          lambda i, w, h: label(mountains(w, h), "Made with AI", 28) if i >= 18 else mountains(w, h))
    video("14-comfy.mp4", lambda i, w, h: flags(w, h, i), comment="Made with AI using ComfyUI")
    video("15-veo.mp4", lambda i, w, h: label(sunrise(i, w, h), "Veo 3", 30))
    video("16-kling.mp4", lambda i, w, h: label(sunrise(35 - i, w, h), "Kling AI", 30))


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    images()
    videos()
    for path in sorted(OUT.iterdir()):
        print(path.name, path.stat().st_size // 1024, "KB")
