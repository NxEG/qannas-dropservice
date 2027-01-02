# Sync local working tree to remote HEAD exactly (download any blob that is missing or differs).
import base64, json, os, sys, hashlib, urllib.request

TOKEN = open('/home/sandbox/.vault/github-deploy-token-ahmedashour3020-c274b9/password').read().strip()
OWNER, REPO = 'NxEG', 'qannas-dropservice'
ROOT = '/home/sandbox/projects/qannas-drop'
IGNORED = ('data/raw/',)

def api(p):
    req = urllib.request.Request('https://api.github.com' + p, headers={'Authorization': 'token ' + TOKEN, 'User-Agent': 'sync'})
    return json.load(urllib.request.urlopen(req, timeout=180))

head = api(f'/repos/{OWNER}/{REPO}/git/ref/heads/main')['object']['sha']
tree = api(f'/repos/{OWNER}/{REPO}/git/trees/{head}?recursive=1')
remote = [x for x in tree.get('tree', []) if x['type'] == 'blob']
print(f'head {head}')
print(f'remote blobs {len(remote)}')

def git_sha(path):
    try:
        data = open(path, 'rb').read()
    except FileNotFoundError:
        return None
    h = hashlib.sha1()
    h.update(b'blob %d\0' % len(data))
    h.update(data)
    return h.hexdigest()

missing, differ, same = [], [], 0
for x in remote:
    if x['path'].startswith(IGNORED):
        continue
    p = os.path.join(ROOT, x['path'])
    cur = git_sha(p)
    if cur is None:
        missing.append(x)
    elif cur != x['sha']:
        differ.append(x)
    else:
        same += 1

print(f'same {same} · missing {len(missing)} · differ {len(differ)}')
print('--- differ list ---')
for x in differ:
    print('  ≠', x['path'])
print('--- missing list ---')
for x in missing:
    print('  +', x['path'])

if '--apply' in sys.argv:
    failed = 0
    for x in differ + missing:
        try:
            blob = api(f'/repos/{OWNER}/{REPO}/git/blobs/{x["sha"]}')
            dest = os.path.join(ROOT, x['path'])
            os.makedirs(os.path.dirname(dest) or '.', exist_ok=True)
            open(dest, 'wb').write(base64.b64decode(blob['content']))
        except Exception as e:
            failed += 1
            print('  ✗', x['path'], e)
    print(f'applied {len(differ)+len(missing)-failed} · failed {failed}')

# local files not on remote
remote_paths = {x['path'] for x in remote}
extra = []
for dirpath, dirnames, filenames in os.walk(ROOT):
    if '/.git' in dirpath or dirpath.endswith('/.git'):
        dirnames[:] = [d for d in dirnames if d != '.git']
    rel_dir = os.path.relpath(dirpath, ROOT)
    for f in filenames:
        rel = f if rel_dir == '.' else os.path.join(rel_dir, f)
        if rel.startswith(IGNORED) or rel in ('.deploy-allow-delete',):
            continue
        if rel not in remote_paths:
            extra.append(rel)
print(f'--- local-only files ({len(extra)}) ---')
for e in sorted(extra)[:60]:
    print('  !', e)
