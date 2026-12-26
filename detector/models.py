"""Download only pinned model artifacts. No uploads are sent to model hosts."""
import hashlib
import os
from pathlib import Path
import shutil
import urllib.request

ROOT = Path(os.getenv("DETECTOR_MODELS", Path(__file__).with_name("models")))
SPECS = {
    "pixel": ("SoldadoXara/ai-image-detector-deploy-ONNX", "0df8696b5db0ab5bd72baeab571fec55d65128e7",
              "model_uint8.onnx", "d82dad26ccecdd63d425188ccbbd5be4767b719ab801d549b9683e0123290937"),
    "face": ("onnx-community/deepfake_vs_real_image_detection-ONNX", "27f622aab35163c439f6b93722e6bba0711fd6ad",
             "model_quantized.onnx", "5ff8e82ac798012af4fbb9072a2ce5322d98b7b81dd3861c4b04ad8f8d88f79b"),
}

def valid(path, digest):
    if not path.is_file():
        return False
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest() == digest

def install(name):
    repo, rev, file, digest = SPECS[name]
    ROOT.mkdir(parents=True, exist_ok=True)
    target = ROOT / (name + ".onnx")
    if valid(target, digest):
        return
    print("Fetching", repo, flush=True)
    tmp = target.with_suffix(".part")
    try:
        with urllib.request.urlopen(f"https://huggingface.co/{repo}/resolve/{rev}/onnx/{file}", timeout=180) as src, tmp.open("wb") as out:
            shutil.copyfileobj(src, out, 1024 * 1024)
        if not valid(tmp, digest):
            raise ValueError("Model checksum mismatch")
        tmp.replace(target)
    finally:
        tmp.unlink(missing_ok=True)

if __name__ == "__main__":
    for key in SPECS:
        install(key)
    print("Both model hashes verified.")
