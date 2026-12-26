# نشر آمن: يبني الشجرة فوق شجرة الريموت (base_tree) ويرفض النشر لو هيمسح ملفات مش موجودة محليًا
# استخدام: python3 scripts/deploy.py "رسالة الكوميت"     |     DRY=1 للفحص بدون نشر
import base64, hashlib, json, os, sys, time, urllib.request, urllib.error

TOKEN_PATH = os.environ.get('GH_TOKEN_FILE', '/home/sandbox/.vault/github-deploy-token-ahmedashour3020-c274b9/password')
TOKEN = open(TOKEN_PATH).read().strip()
OWNER, REPO = 'NxEG', 'qannas-dropservice'
API = 'https://api.github.com'
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SKIP_DIRS = {'.git', 'node_modules', '__pycache__', os.path.join('data', 'raw')}
ALLOW_FILE = os.path.join(ROOT, '.deploy-allow-delete')



def git_blob_sha(raw):
    """SHA-1 اللي GitHub بيستخدمه للملف — بيخلينا نرفع الملفات المتغيرة بس."""
    h = hashlib.sha1()
    h.update(b'blob %d\x00' % len(raw))
    h.update(raw)
    return h.hexdigest()

def api(method, path, body=None):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(API + path, data=data, method=method, headers={
        'Authorization': 'token ' + TOKEN, 'Accept': 'application/vnd.github+json',
        'User-Agent': 'qannas-deploy', 'Content-Type': 'application/json'})
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=120) as r:
                return json.loads(r.read().decode() or '{}')
        except urllib.error.HTTPError as e:
            msg = e.read().decode()[:400]
            if e.code == 422 and 'already exists' in msg:
                return {'_exists': True, 'msg': msg}
            if attempt == 3:
                print('FAIL', method, path, e.code, msg); sys.exit(1)
            time.sleep(2 + attempt * 2)


# 1) الملفات المحلية
local = {}
for dirpath, dirnames, filenames in os.walk(ROOT):
    rel_dir = os.path.relpath(dirpath, ROOT)
    dirnames[:] = [d for d in dirnames if os.path.join(rel_dir, d) not in SKIP_DIRS and d not in SKIP_DIRS]
    for fn in filenames:
        p = os.path.join(dirpath, fn)
        rel = os.path.relpath(p, ROOT)
        if rel.startswith('.git') or rel in ('.gitignore', '.deploy-allow-delete') or rel.startswith('.deploy-'):
            continue
        local[rel] = p
print('ملفات محلية', len(local))

# 2) حالة الريموت
head = api('GET', f'/repos/{OWNER}/{REPO}/git/ref/heads/main')
parent = head['object']['sha']
remote_tree = api('GET', f'/repos/{OWNER}/{REPO}/git/trees/{parent}?recursive=1')
remote = {x['path']: x['sha'] for x in remote_tree.get('tree', []) if x['type'] == 'blob'}
print('ملفات على الريموت', len(remote), '· head', parent[:10])

# 3) الحارس: أي ملف على الريموت ومش محلي = هيمسح
allow = []
if os.path.exists(ALLOW_FILE):
    allow = [l.strip() for l in open(ALLOW_FILE) if l.strip() and not l.startswith('#')]
def allowed(p):
    return any(p == a or (a.endswith('/') and p.startswith(a)) for a in allow)

IGNORED_PREFIX = ('data/raw/',)
remote_only = sorted(p for p in set(remote) - set(local) if not p.startswith(IGNORED_PREFIX))
blocked = [p for p in remote_only if not allowed(p)]
if blocked:
    print(f'✗ توقف: النشر هيمسح {len(blocked)} ملف موجود على الريموت ومش موجود محليًا:')
    for p in blocked[:40]:
        print('   -', p)
    if len(blocked) > 40:
        print(f'   ... و{len(blocked)-40} غيرهم')
    print('لو المسح مقصود: ضيف المسارات في .deploy-allow-delete أو شغّل بـ ALLOW_DELETE=1')
    sys.exit(1)

# 4) بناء الشجرة فوق شجرة الريموت
if os.environ.get('DRY') == '1':
    changed = [p for p in local if remote.get(p) is None]
    print(f'DRY: لا حذف · ملفات جديدة محليًا: {len(changed)} · إجمالي ما سيُرفع: {len(local)}')
    for p in changed[:15]:
        print('   +', p)
    sys.exit(0)

entries = []
same = 0
for rel, p in sorted(local.items()):
    raw = open(p, 'rb').read()
    if len(raw) > 8 * 1024 * 1024:
        print('skip large', rel); continue
    if remote.get(rel) == git_blob_sha(raw):
        same += 1
        continue  # الملف نفسه على الريموت، base_tree بيحتفظ بيه
    blob = api('POST', f'/repos/{OWNER}/{REPO}/git/blobs', {'content': base64.b64encode(raw).decode(), 'encoding': 'base64'})
    entries.append({'path': rel, 'mode': '100644', 'type': 'blob', 'sha': blob['sha']})
print('ملفات مرفوعة', len(entries), '· بدون تغيير', same)
for p in remote_only:  # المسح المسموح فقط
    entries.append({'path': p, 'mode': '100644', 'type': 'blob', 'sha': None})
tree = api('POST', f'/repos/{OWNER}/{REPO}/git/trees', {'tree': entries, 'base_tree': remote_tree['sha']})

msg = sys.argv[1] if len(sys.argv) > 1 else f'نشر: تحديث الصفحة والصور ({time.strftime("%Y-%m-%d %H:%M")})'
commit = api('POST', f'/repos/{OWNER}/{REPO}/git/commits', {
    'message': msg, 'tree': tree['sha'], 'parents': [parent],
    'author': {'name': 'NxEG', 'email': 'nxeg@users.noreply.github.com'},
    'committer': {'name': 'NxEG', 'email': 'nxeg@users.noreply.github.com'}})
print('commit', commit['sha'], '·', msg[:60])
ref = api('PATCH', f'/repos/{OWNER}/{REPO}/git/refs/heads/main', {'sha': commit['sha'], 'force': False})
print('ref', ref.get('ref'), str(ref.get('object', {}).get('sha', ''))[:10])
