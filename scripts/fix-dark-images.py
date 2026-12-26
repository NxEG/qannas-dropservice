# معالجة الصور الغامقة: إعادة توليدها من المصدر على سطح فاتح واضح (بلاطة + إطار) مع تفتيح خفيف
import json, os, io, urllib.request
from PIL import Image, ImageStat, ImageDraw, ImageEnhance

THRESH = float(os.environ.get('THRESH', 58))
MAXW = int(os.environ.get('MAXW', 660))
INSET = float(os.environ.get('INSET', 0.78))       # نسبة عرض الصورة من البلاطة
LIFT = float(os.environ.get('LIFT', 1.12))         # تفتيح خفيف للصورة نفسها
UA = {'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'}

cat = json.load(open('data/catalog.json'))
fixed = []
for s in cat['services']:
    if s.get('imgNote'): continue  # صورة بديلة: متولّدة محليًا، متعاد توليدهاش من المصدر
    p = s.get('imgLocal')
    if not p or not os.path.exists(p): continue
    forced = os.environ.get('IDS', '').split(',') if os.environ.get('IDS') else None
    cur = Image.open(p).convert('RGB')
    if forced is None and ImageStat.Stat(cur.convert('L')).mean[0] >= THRESH: continue
    if forced is not None and s['id'] not in forced: continue

    # إعادة التوليد من المصدر الأصلي (بدون تراكم قص/ضغط)
    buf = urllib.request.urlopen(urllib.request.Request(s['img'], headers=UA), timeout=40).read()
    im = Image.open(io.BytesIO(buf)).convert('RGB')
    w, h = im.size; t = 16 / 10
    if w / h > t:
        nw = int(h * t); im = im.crop(((w - nw) // 2, 0, (w - nw) // 2 + nw, h))
    else:
        nh = int(w / t); im = im.crop((0, (h - nh) // 2, w, (h - nh) // 2 + nh))
    if im.size[0] > MAXW:
        im = im.resize((MAXW, int(im.size[1] * MAXW / im.size[0])), Image.LANCZOS)
    im = ImageEnhance.Brightness(im).enhance(LIFT)

    W, H = im.size
    plate = Image.new('RGB', (W, H))
    d = ImageDraw.Draw(plate)
    for y in range(H):
        f = y / max(1, H - 1)
        d.line([(0, y), (W, y)], fill=(int(247 - 26 * f), int(250 - 24 * f), int(253 - 20 * f)))
    iw = int(W * INSET); ih = int(im.size[1] * iw / im.size[0])
    inner = im.resize((iw, ih), Image.LANCZOS)
    x = (W - iw) // 2; y0 = (H - ih) // 2
    d.rectangle([x - 3, y0 - 3, x + iw + 2, y0 + ih + 2], fill=(198, 206, 216))
    plate.paste(inner, (x, y0))
    plate.save(p, 'WEBP', quality=64, method=6)
    after = ImageStat.Stat(Image.open(p).convert('L')).mean[0]
    fixed.append((s['id'], round(after, 1)))
    s['imgW'], s['imgH'] = W, H
json.dump(cat, open('data/catalog.json', 'w'), ensure_ascii=False, indent=1)
print(f'عولجت {len(fixed)} صورة')
for sid, a in sorted(fixed, key=lambda r: r[1]): print(f'  {sid}: -> {a}')
