"""Run python -m unittest -v. Set REQUIRE_MODELS=1 for strict integration tests."""
import os
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
import cv2
import numpy as np
from fastapi.testclient import TestClient
from app import app
from detector import watermark, score, MARKS

def fixture(pattern):
    # Independent synthetic carrier. Set one known U-channel maximum per 8x8 tile.
    yuv = np.full((512,512,3),128,np.uint8)
    yuv[:,:,1] = 110
    for i in range(4096):
        y,x = divmod(i,64)
        yuv[y*8+2:y*8+4,x*8+2:x*8+4,1] = 139 if pattern[i%len(pattern)]=="1" else 130
    return cv2.cvtColor(yuv,cv2.COLOR_YUV2BGR)

class Tests(unittest.TestCase):
    client = TestClient(app)
    def test_patterns(self):
        for name, bits in MARKS.items():
            row = watermark(fixture(bits))
            self.assertTrue(row["patterns"][name]["exact_match"])
        self.assertEqual(watermark(fixture("0"))["status"],"no_exact_match")
        self.assertEqual(watermark(np.zeros((32,32,3),np.uint8))["status"],"too_small")

    def test_image(self):
        data = cv2.imencode(".png",fixture(MARKS["SDXL"]))[1].tobytes()
        response = self.client.post("/analyze",files={"file":("test.png",data)})
        self.assertEqual(response.status_code,200,response.text)
        result=response.json()
        self.assertEqual(result["summary"]["watermark_frames"],[0])
        self.assertEqual(result["frames"][0]["deepfake"]["status"],"no_face")
        if result["model_ready"]["pixel"]:
            self.assertEqual(result["summary"]["pixel"]["scored"],1)

    def test_video(self):
        with TemporaryDirectory() as folder:
            path = Path(folder)/"test.mp4"
            out = cv2.VideoWriter(str(path),cv2.VideoWriter_fourcc(*"mp4v"),6,(512,512))
            self.assertTrue(out.isOpened())
            for i in range(12):
                out.write(np.full((512,512,3),i*12,np.uint8))
            out.release()
            resp = self.client.post("/analyze?samples=3",files={"file":("test.mp4",path.read_bytes())})
            self.assertEqual(resp.status_code,200,resp.text)
            r=resp.json()
            self.assertEqual([f["frame"] for f in r["frames"]],[0,5,11])
            self.assertFalse(r["summary"]["watermark_frames"])
            if r["model_ready"]["pixel"]:
                self.assertEqual(r["summary"]["pixel"]["scored"],3)

    def test_errors(self):
        for name,code in [("bad.jpg",422),("bad.mp4",422),("bad.txt",415)]:
            self.assertEqual(self.client.post("/analyze",files={"file":(name,b"bad")}).status_code,code)
        self.assertEqual(self.client.post("/analyze?samples=55",files={"file":("bad.jpg",b"x")}).status_code,422)

    def test_models(self):
        health=self.client.get("/health").json()
        if not all(health["models"].values()) and not os.getenv("REQUIRE_MODELS"):
            self.skipTest("Install both models to test inference")
        for key in ("pixel","face"):
            result=score(fixture("10"),key)
            self.assertEqual(result["status"],"scored",key)
            self.assertTrue(0<=result["score"]<=1)

