import os, re, html, unicodedata

ROOT = '/home/sandbox/projects/qannas-drop'

def pages():
    for dirpath, dirnames, filenames in os.walk(ROOT):
        dirnames[:] = [d for d in dirnames if d not in ('.git', 'node_modules', 'data', 'assets')]
        for f in filenames:
            if f.endswith('.html'):
                yield os.path.join(dirpath, f)

# risky = a numeric range (dash between two numbers) or two numbers joined by a neutral
RANGE = re.compile(r'\d+(?:[.,]\d+)?\s*[–—]\s*\d+(?:[.,]\d+)?')
DASHES = re.compile(r'[–—]')

ranges = {}
dash_ctx = {}
for path in pages():
    raw = open(path, encoding='utf-8', errors='replace').read()
    body = re.sub(r'<(script|style)[\s\S]*?</\1>', ' ', raw)
    text = html.unescape(re.sub(r'<[^>]+>', '\x00', body))
    rel = os.path.relpath(path, ROOT)
    for m in RANGE.finditer(text):
        seg = m.group(0)
        ctx = text[max(0, m.start()-45):m.end()+45].replace('\x00', '|')
        ranges.setdefault(seg, set()).add(rel)
        dash_ctx.setdefault(seg, ctx)
    # every en/em dash with its immediate neighbours, to spot LTR-token lists
    for m in DASHES.finditer(text):
        a = text[m.start()-1] if m.start() else ''
        b = text[m.end():m.end()+1]
        key = f'{a} – {b}'
        dash_ctx.setdefault('NEIGH:' + key, 0)
        dash_ctx['NEIGH:' + key] += 1

print('=== numeric ranges (dash between numbers) ===')
if not ranges:
    print('  none')
for seg, files in sorted(ranges.items()):
    print(f'  {seg!r} — {len(files)} file(s): {", ".join(sorted(files)[:4])}')
    print(f'      ctx: {dash_ctx[seg][:110]!r}')

print()
print('=== dash neighbour classes (how many dashes sit between two non-Arabic chars) ===')
counts = {}
for k, v in dash_ctx.items():
    if not k.startswith('NEIGH:'):
        continue
    a, b = k[6:].split(' – ') if ' – ' in k[6:] else ('', '')
    def cls(c):
        if not c: return 'none'
        if c.isdigit(): return 'digit'
        if c.isascii() and c.isalpha(): return 'latin'
        return 'other'
    counts[(cls(a), cls(b))] = counts.get((cls(a), cls(b)), 0) + v
for k, v in sorted(counts.items(), key=lambda kv: -kv[1]):
    print(f'  {k[0]:>6} – {k[1]:<6} : {v}')
