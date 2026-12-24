# معالجة الصور الغامقة: وضعها على سطح فاتح (بلاطة متدرجة) بدل ما تظهر كمربع فاضي على كارت غامق
import json, os
from PIL import Image, ImageStat, ImageDraw

THRESH = float(os.environ.get('THRESH', 50))
cat = json.load(open('data/catalog.json'))
fixed = []
for s in cat['services']:
    p = s.get('imgLocal')
    if not p or not os.path.exists(p): continue
    im = Image.open(p).convert('RGB')
    before = ImageStat.Stat(im.convert('L')).mean[0]
    if before >= THRESH: continue
    w, h = im.size
    plate = Image.new('RGB', (w, h), (238, 242, 247))
    d = ImageDraw.Draw(plate)
    for y in range(h):  # تدرّج فاتح من أعلى لأسفل
        t = y / max(1, h - 1)
        d.line([(0, y), (w, y)], fill=(int(246 - 22 * t), int(249 - 20 * t), int(252 - 16 * t)))
    # إطار رقيق وظل بسيط حول الصورة
    iw = int(w * 0.90); ih = int(im.size[1] * iw / im.size[0])
    inner = im.resize((iw, ih), Image.LANCZOS)
    x = (w - iw) // 2; y0 = (h - ih) // 2
    d.rectangle([x - 2, y0 - 2, x + iw + 1, y0 + ih + 1], fill=(200, 208, 218))
    plate.paste(inner, (x, y0))
    plate.save(p, 'WEBP', quality=62, method=6)
    after = ImageStat.Stat(Image.open(p).convert('L')).mean[0]
    fixed.append((s['id'], round(before, 1), round(after, 1), w, h))
    s['imgW'], s['imgH'] = w, h
json.dump(cat, open('data/catalog.json', 'w'), ensure_ascii=False, indent=1)
print(f'عولجت {len(fixed)} صورة')
for sid, b, a, w, h in sorted(fixed, key=lambda r: r[1]):
    print(f'  {sid}: {b} -> {a}')
