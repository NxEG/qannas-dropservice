# -*- coding: utf-8 -*-
"""يولّد صورة بديلة (رادار على بلات فاتح) لأي خدمة صورة إعلانها مش مناسبة.
الاستخدام: python3 scripts/make-alt-image.py <service-id>
"""
import sys, hashlib
from PIL import Image, ImageDraw

W, H = 760, 475
BG1, BG2 = (245, 248, 250), (236, 242, 246)
RING = (201, 214, 224)
TEAL = (46, 139, 127)
GREY = (150, 165, 178)
SECTOR = (214, 234, 217)

def main(sid):
    seed = int(hashlib.md5(sid.encode()).hexdigest()[:8], 16)
    rnd = lambda i: ((seed >> (i * 3)) & 0xFFFF) / 65535.0
    im = Image.new("RGB", (W, H), BG1)
    d = ImageDraw.Draw(im)
    for y in range(H):
        t = y / (H - 1)
        d.line([(0, y), (W, y)], fill=tuple(int(BG1[k] + (BG2[k] - BG1[k]) * t) for k in range(3)))
    cx, cy = W // 2 + 18, H // 2
    rings = [70, 120, 170, 220]
    for r in rings:
        d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=RING, width=2)
    d.line([(cx - rings[-1] - 22, cy), (cx + rings[-1] + 22, cy)], fill=RING, width=1)
    d.line([(cx, cy - rings[-1] - 22), (cx, cy + rings[-1] + 22)], fill=RING, width=1)
    ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    od = ImageDraw.Draw(ov)
    od.pieslice([cx - rings[-1], cy - rings[-1], cx + rings[-1], cy + rings[-1]], -78, -6, fill=SECTOR + (235,))
    im = Image.alpha_composite(im.convert("RGBA"), ov).convert("RGB")
    d = ImageDraw.Draw(im)
    for i in range(6):
        ang = rnd(i) * 6.283
        rr = rings[1] + rnd(i + 1) * (rings[-1] - rings[1]) * 0.85
        px, py = cx + rr * __import__("math").cos(ang), cy + rr * __import__("math").sin(ang)
        col = TEAL if i % 3 else GREY
        rad = 5 if i % 2 else 4
        d.ellipse([px - rad, py - rad, px + rad, py + rad], fill=col)
    d.ellipse([cx - 7, cy - 7, cx + 7, cy + 7], fill=TEAL)
    out = f"assets/img/{sid}-alt.webp"
    im.save(out, "WEBP", quality=72, method=6)
    px = list(im.convert("L").getdata())
    print(out, "mean", round(sum(px) / len(px), 1))

if __name__ == "__main__":
    main(sys.argv[1])
