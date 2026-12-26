# تحويل صور الخدمات إلى WebP: قص 16:10 (نفس نسبة الكارت)، أقصى عرض 760، بدون تكبير
from PIL import Image
import glob, os, json, sys

MAXW = int(os.environ.get('MAXW', 760))
Q = int(os.environ.get('QUALITY', 74))
files = [f for f in glob.glob('assets/img/*') if f.lower().endswith(('.jpg', '.jpeg', '.png'))]
if not files:
    print('nothing to convert'); sys.exit(0)
dims = {}
old = new = 0
for f in files:
    base = os.path.splitext(f)[0]
    im = Image.open(f).convert('RGB')
    w, h = im.size
    target = 16 / 10
    if w / h > target:
        nw = int(h * target); left = (w - nw) // 2; im = im.crop((left, 0, left + nw, h))
    else:
        nh = int(w / target); top = (h - nh) // 2; im = im.crop((0, top, w, top + nh))
    w, h = im.size
    if w > MAXW:
        nh = int(h * MAXW / w); im = im.resize((MAXW, nh), Image.LANCZOS)
    out = base + '.webp'
    im.save(out, 'WEBP', quality=Q, method=6)
    old += os.path.getsize(f); new += os.path.getsize(out)
    dims[os.path.basename(base)] = [im.size[0], im.size[1], out]
    os.remove(f)

cat = json.load(open('data/catalog.json'))
n = 0
for s in cat['services']:
    if s.get('imgNote'): continue
    if s['id'] in dims:
        w, h, path = dims[s['id']]
        s['imgLocal'] = path; s['imgW'] = w; s['imgH'] = h
        n += 1
json.dump(cat, open('data/catalog.json', 'w'), ensure_ascii=False, indent=1)
print(f'converted {len(files)} images: {old/1e6:.2f}MB -> {new/1e6:.2f}MB; catalog updated {n}')
