# Framecheck | Website integration for Claude

> Inside CyberSaathi this service runs on port **8001** (the main API uses 8000): use `--port 8001` where this file says 8000. `Start.cmd` already does.

Use Python 3.11 or 3.12 (64-bit). Run from this folder. Model setup needs about 286 MB of downloads. Scanning runs on the Python server without sending media to an external inference API.

## Windows PowerShell

    py -3.11 -m venv .venv
    .\.venv\Scripts\python.exe -m pip install -r requirements.txt
    .\.venv\Scripts\python.exe models.py
    $env:REQUIRE_MODELS="1"
    .\.venv\Scripts\python.exe -m unittest -v
    .\.venv\Scripts\python.exe -m uvicorn app:app --host 127.0.0.1 --port 8000

On Linux or macOS use python3.11 -m venv .venv and replace the Python executable in the remaining commands with .venv/bin/python. Use export REQUIRE_MODELS=1.

Open http://127.0.0.1:8000 for drag and drop. See /docs for FastAPI and /health for both model load states. If weights change or are missing, rerun models.py and restart the process. Set DETECTOR_MODELS to use another model directory. Missing models leave corresponding results unavailable.

## Paste into Claude

Keep the existing web design. Run this FastAPI backend as a separate Python service. Proxy /api/media/analyze and /api/media/health to /analyze and /health on that service. Copy client.js into the frontend. Call analyzeMedia(file, {baseUrl:"/api/media", samples:8}) when a user picks or drops a File. Let the browser set the multipart boundary. Use a loading state and handle errors. Show the three independent results, frame times, missing models, no-face and too-small states. Never treat missing scores as zero. Keep the notice visible. Avoid a combined percentage or a real/fake verdict.

For local development without a proxy set UI_ORIGIN to the exact frontend origin (for example http://localhost:3000) before starting the server and pass baseUrl "http://127.0.0.1:8000". A deployed website needs a hosted backend. Do not point it to the visitor's localhost.

## Contract

POST /analyze?samples=8 accepts multipart field file. Set samples from 2 to 24 for video. Images use one frame. See index.html for a complete example. Max file 100 MiB. Still JPG, PNG, BMP, WebP and MP4/M4V/MOV/WebM with supported codecs. Animated images and files over 16 megapixels per frame are rejected. Decode errors return 422, unsupported extension 415, over-limit 413, busy 429.

- summary.watermark_frames lists zero-based indices with an exact bit match. frames[].watermark.patterns gives bit errors for each tested payload. An exact match can be copied or forged. Resizing, recompression, crops and video encoding can destroy marks. Only two public dwtDct signatures are checked. No SynthID, Meta proprietary watermark, content credential authentication or visible text OCR.
- summary.pixel.median is the median artificial-class score over sampled frames. summary.deepfake.peak is the highest fake-class score among detected face crops. Both include scored counts. Peak can rise just from testing more faces. Null means no score. Inspect model_ready and individual status fields.
- frames[].seconds is approximate based on frame rate, null for a still. frames[].deepfake.faces includes xywh in decoded pixels. Frontal Haar detection can miss faces or select nonfaces. Up to four largest detections per sample. The face classifier is an image classifier used on padded crops. It cannot establish identity, prove a face swap or detect lip sync. Video uses independent frames without temporal or audio models.
- Scores are uncalibrated model outputs. Neither model has been validated for your site. Test on labeled real and generated content including social media re-encodes and diverse faces before setting any thresholds. Do not use alone for moderation.

## Deployment

This is a local prototype. Before exposing it, enforce a request size limit at the reverse proxy before multipart parsing, add authentication, rate limits and timeouts, and isolate decoding in a resource-limited worker with no outbound network. The process handles one analysis at a time. Uploaded temporary files are cleaned up after requests. Set a privacy and retention policy for any storage added by your website. Run model setup during the build or on persistent disk. Review model licenses before deployment.

## Sources

- [Pixel model ONNX](https://huggingface.co/SoldadoXara/ai-image-detector-deploy-ONNX) and [original](https://huggingface.co/haywoodsloan/ai-image-detector-deploy)
- [Face model ONNX](https://huggingface.co/onnx-community/deepfake_vs_real_image_detection-ONNX) and [original](https://huggingface.co/dima806/deepfake_vs_real_image_detection)
- [SDXL watermark](https://github.com/huggingface/diffusers/blob/main/src/diffusers/pipelines/stable_diffusion_xl/watermark.py), [SD v1 reference](https://github.com/CompVis/stable-diffusion/blob/main/scripts/txt2img.py), [dwtDct format](https://github.com/ShieldMnt/invisible-watermark/blob/main/imwatermark/maxDct.py)

models.py pins the ONNX revisions and verifies SHA-256. Weights are downloaded separately. Tests use synthetic patterns and a generated MP4 to check functionality, not detection accuracy.
