# Pull قبل البناء: ينزّل أي ملف موجود على الريموت ومش موجود محليًا، قبل ما نبني وننشر.
# كده المحلي دايمًا ≥ الريموت، ونشر شجرة كاملة مش بيمسح شغل حد تاني.
import base64, json, os, sys, urllib.request

TOKEN = open(os.environ.get('GH_TOKEN_FILE', '/home/sandbox/.vault/github-deploy-token-ahmedashour3020-c274b9/password')).read().strip()
OWNER, REPO = 'NxEG', 'qannas-dropservice'
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IGNORED = ('data/raw/',)

def api(p):
    req = urllib.request.Request('https://api.github.com' + p, headers={'Authorization': 'token ' + TOKEN, 'User-Agent': 'sync'})
    return json.load(urllib.request.urlopen(req, timeout=120))

head = api(f'/repos/{OWNER}/{REPO}/git/ref/heads/main')['object']['sha']
tree = api(f'/repos/{OWNER}/{REPO}/git/trees/{head}?recursive=1')
remote = [x for x in tree.get('tree', []) if x['type'] == 'blob' and not x['path'].startswith(IGNORED)]
missing = [x for x in remote if not os.path.exists(os.path.join(ROOT, x['path']))]
print(f'الريموت {len(remote)} ملف · ناقص محليًا {len(missing)} (head {head[:10]})')
failed = 0
for x in missing:
    dest = os.path.join(ROOT, x['path'])
    try:
        blob = api(f'/repos/{OWNER}/{REPO}/git/blobs/{x["sha"]}')
        os.makedirs(os.path.dirname(dest), exist_ok=True)
        open(dest, 'wb').write(base64.b64decode(blob['content']))
        print('  ↓', x['path'])
    except Exception as e:
        failed += 1
        print('  ✗', x['path'], e)
print('نُزّل', len(missing) - failed, '· فشل', failed)
sys.exit(1 if failed else 0)
