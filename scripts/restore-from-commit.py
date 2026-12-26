# استرجاع ملفات من كوميت قديم إلى المجلد المحلي (لإصلاح ما مسحه نشر شجرة كاملة)
# استخدام: python3 scripts/restore-from-commit.py <sha> [prefix ...]
import base64, json, os, sys, urllib.request

TOKEN = open(os.environ.get('GH_TOKEN_FILE', '/home/sandbox/.vault/github-deploy-token-ahmedashour3020-c274b9/password')).read().strip()
OWNER, REPO = 'NxEG', 'qannas-dropservice'
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

def api(p):
    req = urllib.request.Request('https://api.github.com' + p, headers={'Authorization': 'token ' + TOKEN, 'User-Agent': 'restore'})
    return json.load(urllib.request.urlopen(req, timeout=120))

sha = sys.argv[1]
prefixes = sys.argv[2:] or ['cat/', 'offer/', 'scripts/', 'sitemap.xml', 'robots.txt', 'data/']
tree = api(f'/repos/{OWNER}/{REPO}/git/trees/{sha}?recursive=1')
want = [x for x in tree['tree'] if x['type'] == 'blob' and any(x['path'] == p or (p.endswith('/') and x['path'].startswith(p)) for p in prefixes)]
n = 0
for x in want:
    dest = os.path.join(ROOT, x['path'])
    if os.path.exists(dest):
        continue
    blob = api(f'/repos/{OWNER}/{REPO}/git/blobs/{x["sha"]}')
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    open(dest, 'wb').write(base64.b64decode(blob['content']))
    n += 1
print(f'استُرجع {n} ملف من {len(want)} مطابق في {sha[:10]}')
