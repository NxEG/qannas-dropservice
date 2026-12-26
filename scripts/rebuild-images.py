# إعادة بناء كل صور الكتالوج من المصدر الأصلي إلى WebP (قص 16:10، أقصى عرض، جودة)
import json, os, io, urllib.request
from concurrent.futures import ThreadPoolExecutor
from PIL import Image

UA = {'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'}
MAXW = int(os.environ.get('MAXW', 700))
Q = int(os.environ.get('QUALITY', 68))
cat = json.load(open('data/catalog.json'))

def work(s):
    if s.get('imgNote'):
        return s['id'], None, 0, True
    try:
        buf = urllib.request.urlopen(urllib.request.Request(s['img'], headers=UA), timeout=30).read()
        im = Image.open(io.BytesIO(buf)).convert('RGB')
        w, h = im.size; t = 16 / 10
        if w / h > t:
            nw = int(h * t); im = im.crop(((w - nw) // 2, 0, (w - nw) // 2 + nw, h))
        else:
            nh = int(w / t); im = im.crop((0, (h - nh) // 2, w, (h - nh) // 2 + nh))
        w, h = im.size
        if w > MAXW: im = im.resize((MAXW, int(h * MAXW / w)), Image.LANCZOS)
        out = f"assets/img/{s['id']}.webp"
        im.save(out, 'WEBP', quality=Q, method=6)
        return s['id'], im.size, os.path.getsize(out), True
    except Exception:
        return s['id'], None, 0, False

res = []
with ThreadPoolExecutor(max_workers=8) as ex:
    for r in ex.map(work, cat['services']): res.append(r)
ok = [r for r in res if r[3]]; tot = 0
for sid, size, b, _ in ok:
    s = next(x for x in cat['services'] if x['id'] == sid)
    s['imgW'], s['imgH'] = size; s['imgLocal'] = f'assets/img/{sid}.webp'; tot += b
json.dump(cat, open('data/catalog.json', 'w'), ensure_ascii=False, indent=1)
print(f'ok {len(ok)} fail {len(res)-len(ok)} total MB {tot/1e6:.2f}')
print('failed', [r[0] for r in res if not r[3]])
