#!/usr/bin/env python3
"""Generate assets/icon.png and assets/icon.ico.

Icons are generated, not stored in git (they are binary blobs).
Run this once after cloning, before building:
    pip install pillow
    python scripts/generate-icon.py
The GitHub Actions workflow does the same before building the installer.
"""
import os
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "assets")
os.makedirs(OUT, exist_ok=True)

SIZE = 512
img = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
d = ImageDraw.Draw(img)
d.rounded_rectangle([8, 8, SIZE - 8, SIZE - 8], radius=110,
                    fill=(17, 17, 17, 255), outline=(120, 180, 255, 255), width=6)
try:
    font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 280)
except Exception:
    try:
        font = ImageFont.truetype("DejaVuSans-Bold.ttf", 280)
    except Exception:
        font = ImageFont.load_default()
bbox = d.textbbox((0, 0), "M", font=font)
w, h = bbox[2] - bbox[0], bbox[3] - bbox[1]
d.text(((SIZE - w) / 2 - bbox[0], (SIZE - h) / 2 - bbox[1] - 10),
       "M", font=font, fill=(255, 255, 255, 255))
d.ellipse([SIZE - 150, SIZE - 150, SIZE - 110, SIZE - 110], fill=(120, 180, 255, 255))

img.save(os.path.join(OUT, "icon.png"))
img.save(os.path.join(OUT, "icon.ico"),
         sizes=[(256, 256), (128, 128), (64, 64), (48, 48), (32, 32), (16, 16)])
print("Generated assets/icon.png and assets/icon.ico")
