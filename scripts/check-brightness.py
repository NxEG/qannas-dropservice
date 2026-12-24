# حارس السطوع: يفشل النشر لو أي صورة متوسطة سطوعها أقل من الحد (صور بتظهر كمربع فاضي على كارت غامق)
import json, os, sys
from PIL import Image, ImageStat

THRESH = float(os.environ.get('THRESH', 58))
cat = json.load(open(os.environ.get('CATALOG', 'data/catalog.json')))
rows = []
for s in cat['services']:
    p = s.get('imgLocal')
    if not p or not os.path.exists(p):
        rows.append((s['id'], None, p)); continue
    im = Image.open(p).convert('L')
    rows.append((s['id'], round(ImageStat.Stat(im).mean[0], 1), p))

bad = [r for r in rows if r[1] is None or r[1] < THRESH]
rows_sorted = sorted([r for r in rows if r[1] is not None], key=lambda r: r[1])
print(f'صور: {len(rows)} · الحد الأدنى للسطوع: {THRESH}')
print('أغمق 12 صورة:')
for sid, b, p in rows_sorted[:12]:
    print(f'  {b:>6}  {sid}  {p}')
if bad:
    print(f'✗ فشل: {len(bad)} صورة تحت الحد أو مفقودة')
    for sid, b, p in bad:
        print(f'   - {sid}: {b if b is not None else "مفقودة"} ({p})')
    sys.exit(1)
print('✓ كل الصور فوق الحد')
