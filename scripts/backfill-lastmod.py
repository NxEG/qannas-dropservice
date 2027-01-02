# ترحيل مرة واحدة: كل صفحة في السايتماب ليها lastmod بتاريخ حقيقي من البيانات.
# القاعدة: تاريخ المحتوى نفسه (آخر خدمة ظهرت في الصفحة)، مش تاريخ البناء.
import json, re
SITE = 'https://nxeg.github.io/qannas-dropservice'
st = json.load(open('data/sitemap-state.json'))
cat = json.load(open('data/catalog.json'))['services']
by_id = {s['id']: s for s in cat}

def d(iso):
    return iso[:10] if iso else None

def newest_cat(key):
    ds = [d(s.get('capturedAt')) for s in cat if s.get('cat') == key and s.get('capturedAt')]
    return max(ds) if ds else None

def newest_offer(sid):
    s = by_id.get(sid)
    if not s:
        return None
    ds = [x for x in (d(s.get('capturedAt')), d(s.get('lastCheck'))) if x]
    return max(ds) if ds else None

fixed = 0
for loc, v in st['pages'].items():
    if v.get('lastmod'):
        continue
    rel = loc.replace(SITE, '')
    m = re.match(r'^/cat/([^/]+)/$', rel)
    o = re.match(r'^/offer/([^/]+)/$', rel)
    val = None
    if m:
        val = newest_cat(m.group(1))
    elif o:
        val = newest_offer(o.group(1))
    if not val:
        ds = [d(s.get('capturedAt')) for s in cat if s.get('capturedAt')]
        val = max(ds) if ds else None
    if val:
        v['lastmod'] = val
        fixed += 1
        print('  +', rel, val)
print('اتضاف تاريخ لـ', fixed, 'صفحة')
json.dump(st, open('data/sitemap-state.json', 'w'), ensure_ascii=False, indent=1)
