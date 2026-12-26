import io
import unittest
from pathlib import Path
from unittest.mock import patch
import numpy as np
from PIL import Image, PngImagePlugin
from fastapi.testclient import TestClient
from app import app
from signals import visible

EXAMPLES=Path(__file__).with_name("examples")

class EvidenceTests(unittest.TestCase):
    client=TestClient(app)

    def scan(self,name,data):
        res=self.client.post("/analyze?samples=3",files={"file":(name,data)})
        self.assertEqual(res.status_code,200,res.text)
        return res.json()

    def test_visible_image(self):
        report=self.scan("label.png",(EXAMPLES/"label.png").read_bytes())
        self.assertIn("sora",[s.lower() for s in report["summary"]["visible"]["labels"]])
        match=report["frames"][0]["visible"]["matches"][0]
        self.assertGreater(match["xywh"][1],300)
        self.assertLessEqual(match["ocr_score"],1)

    def test_video_text_and_tags(self):
        import av
        out=io.BytesIO()
        with Image.open(EXAMPLES/"label.png") as label, av.open(out,mode="w",format="mp4") as dst:
            dst.metadata["comment"]="Made with AI using ComfyUI"
            stream=dst.add_stream("mpeg4",rate=3)
            stream.width,stream.height=label.size
            stream.pix_fmt="yuv420p"
            for i in range(9):
                frame=av.VideoFrame.from_image(label if i>=3 else Image.new("RGB",label.size))
                frame.pts=i
                dst.mux(stream.encode(frame))
            dst.mux(stream.encode())
        report=self.scan("labels.mp4",out.getvalue())
        self.assertIn("container",report["metadata"]["matched_locations"])
        self.assertIn("comfyui",report["metadata"]["keywords"])
        self.assertEqual(report["summary"]["visible"]["frames_read"],3)
        self.assertFalse(report["frames"][0]["visible"]["matches"])
        self.assertTrue(any(row["seconds"]>=1 and row["visible"]["matches"] for row in report["frames"]))

    def test_compressed_png(self):
        info=PngImagePlugin.PngInfo()
        info.add_text("Description","Adobe Firefly compositeWithTrainedAlgorithmicMedia urn:c2pa:example PRIVATE_STRING",zip=True)
        out=io.BytesIO()
        Image.new("RGB",(320,320)).save(out,"PNG",pnginfo=info)
        report=self.scan("meta.png",out.getvalue())
        m=report["metadata"]
        self.assertIn("PNG",m["matched_locations"])
        self.assertIn("adobe firefly",m["keywords"])
        self.assertTrue(m["c2pa_hint"])
        self.assertFalse(m["verified"])
        self.assertIn("compositeWithTrainedAlgorithmicMedia",m["source_markers"])
        self.assertNotIn("PRIVATE_STRING",str(report))
        self.assertEqual(report["frames"][0]["visible"]["status"],"no_match")

    def test_exif_and_raw(self):
        exif=Image.Exif()
        exif[305]="Midjourney"
        out=io.BytesIO()
        Image.new("RGB",(320,320)).save(out,"JPEG",exif=exif)
        m=self.scan("exif.jpg",out.getvalue()+b" trainedAlgorithmicMedia")["metadata"]
        self.assertIn("EXIF",m["matched_locations"])
        self.assertIn("midjourney",m["keywords"])
        self.assertIn("trainedAlgorithmicMedia",m["source_markers"])

    def test_misread_capital_i(self):
        lines=[([[0,0],[90,0],[90,20],[0,20]],"Made with Al",0.9)]
        with patch("signals.reader",return_value=lambda image:(lines,None)):
            found=visible(np.zeros((64,128,3),np.uint8))
        self.assertEqual(found["matches"][0]["labels"],["Made with AI"])

    def test_ocr_unavailable(self):
        with patch("signals.reader",return_value=None):
            self.assertEqual(visible(None)["status"],"unavailable")


