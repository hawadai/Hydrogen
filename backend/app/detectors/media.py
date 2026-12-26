"""Image metadata and provenance inspection. Works on bytes in memory; nothing is saved."""
import io
import warnings

from PIL import ExifTags, Image, UnidentifiedImageError

from ..schemas import Indicator
from .risk import indicator

MAX_BYTES = 8 * 1024 * 1024
MAX_PIXELS = 30_000_000
Image.MAX_IMAGE_PIXELS = MAX_PIXELS

GENERATOR_NAMES = ("stable diffusion", "midjourney", "dall-e", "dall·e", "comfyui", "automatic1111", "firefly",
                   "novelai", "invokeai", "imagen", "flux", "gemini", "openai")
EDITORS = ("photoshop", "gimp", "lightroom", "snapseed", "picsart", "canva", "pixlr", "affinity", "paint.net", "facetune", "inshot")


class InvalidImage(ValueError):
    pass


def sniff(data: bytes) -> str | None:
    if data.startswith(b"\xff\xd8\xff"):
        return "JPEG"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "PNG"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "WEBP"
    return None


def analyse_image(data: bytes, lang: str = "en") -> tuple[str, list[Indicator], dict]:
    if not data:
        raise InvalidImage("The file is empty.")
    if len(data) > MAX_BYTES:
        raise InvalidImage("The image must be 8 MB or smaller.")
    kind = sniff(data)
    if not kind:
        raise InvalidImage("Only real JPG, PNG or WEBP images are accepted.")
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("error", Image.DecompressionBombWarning)
            with Image.open(io.BytesIO(data), formats=[kind]) as probe:
                width, height = probe.size
                if width * height > MAX_PIXELS:
                    raise InvalidImage("The image has too many pixels (limit 30 megapixels).")
                probe.verify()
            image = Image.open(io.BytesIO(data), formats=[kind])
            image.load()
    except InvalidImage:
        raise
    except (UnidentifiedImageError, OSError, SyntaxError, ValueError, Image.DecompressionBombError, Image.DecompressionBombWarning) as exc:
        raise InvalidImage("The image is damaged or too large to read safely.") from exc

    exif: dict[str, str] = {}
    has_gps = False
    try:
        raw = image.getexif()
        has_gps = bool(raw.get_ifd(ExifTags.IFD.GPSInfo))
        for tag_id, value in [*raw.items(), *raw.get_ifd(ExifTags.IFD.Exif).items()]:
            name = ExifTags.TAGS.get(tag_id, str(tag_id))
            if name in ("Make", "Model", "Software", "DateTime", "DateTimeOriginal", "Artist", "ImageDescription", "UserComment"):
                text = value.decode("utf-8", "ignore") if isinstance(value, bytes) else str(value)
                exif[name] = text.replace("\x00", "").strip()[:200]
    except Exception:  # malformed EXIF must not fail the whole analysis
        exif = {}
    text_chunks = {str(k): str(v)[:500] for k, v in image.info.items() if isinstance(v, str)}
    image.close()

    found: list[Indicator] = []
    lowered_bytes = data.lower()
    meta_text = " ".join([*exif.values(), *text_chunks.values()]).lower()
    software = f"{exif.get('Software', '')} {text_chunks.get('Software', text_chunks.get('software', ''))}".lower()

    generation_keys = [k for k in text_chunks if k.lower() in ("parameters", "prompt", "workflow")]
    ai_evidence = None
    if b"trainedalgorithmicmedia" in lowered_bytes:
        ai_evidence = "IPTC digital source type: trainedAlgorithmicMedia"
    elif generation_keys:
        ai_evidence = f"Metadata field '{generation_keys[0]}': {text_chunks[generation_keys[0]][:120]}"
    else:
        name = next((g for g in GENERATOR_NAMES if g in software), None)
        if name:
            ai_evidence = f"Software tag names '{name}'"
    if ai_evidence:
        found.append(indicator("ai_generation_metadata", ai_evidence, lang))
    editor = next((e for e in EDITORS if e in software), None)
    if editor:
        found.append(indicator("editing_software", f"Software: {software.strip()[:80]}", lang))
    c2pa = b"c2pa" in lowered_bytes and (b"jumb" in lowered_bytes or b"c2pa.manifest" in lowered_bytes or b"c2pa.claim" in lowered_bytes)
    if c2pa:
        found.append(indicator("c2pa_present", "C2PA manifest marker", lang))
    if "simulated" in meta_text:
        found.append(indicator("simulation_label", "CyberSaathi demo sample", lang))

    camera = " ".join(filter(None, [exif.get("Make"), exif.get("Model")]))
    if ai_evidence:
        verdict = "potentially_ai"
    elif editor:
        verdict = "potentially_manipulated"
    elif camera:
        verdict = "no_significant_indicators"
    else:
        verdict = "insufficient_evidence"

    details = {
        "verdict": verdict, "format": kind, "width": width, "height": height, "size_bytes": len(data),
        "camera": camera or None, "software": exif.get("Software") or None,
        "captured_at": exif.get("DateTimeOriginal") or exif.get("DateTime") or None,
        "has_gps_location": has_gps, "metadata_fields": sorted({*exif, *text_chunks})[:30],
        "content_credentials": "present_unverified" if c2pa else "not_found",
    }
    return verdict, found, details
