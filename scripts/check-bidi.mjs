// إثبات بالبكسل إن نطاق الدرجة بيتعرض (0–100) مش (100–0).
// الاستخدام: node scripts/check-bidi.mjs <url> [out.png] [width]
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const URL_ = process.argv[2];
const OUT = process.argv[3] || '/downloads/bidi-h5.png';
const WIDTH = Number(process.argv[4] || 390);
const SEL = '#method .cols > .panel:nth-child(2) > h5';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const PORT = 9400 + Math.floor(Math.random() * 200);
const ch = spawn('google-chrome', ['--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
  '--remote-debugging-port=' + PORT, '--user-data-dir=/tmp/bidi-' + PORT, 'about:blank'], { stdio: 'ignore' });

async function j(p) { for (let i = 0; i < 60; i++) { try { const r = await fetch(`http://127.0.0.1:${PORT}${p}`); if (r.ok) return r.json(); } catch {} await sleep(150); } throw new Error('devtools'); }
function rpc(ws, id, m, p) { return new Promise((res, rej) => { const h = e => { const x = JSON.parse(e.data); if (x.id === id) { ws.removeEventListener('message', h); x.error ? rej(new Error(x.error.message)) : res(x.result); } }; ws.addEventListener('message', h); ws.send(JSON.stringify({ id, method: m, params: p })); }); }

let code = 1;
try {
  const list = await j('/json/list'); const pg = list.find(t => t.type === 'page');
  const ws = new WebSocket(pg.webSocketDebuggerUrl); await new Promise(r => ws.addEventListener('open', r));
  let i = 0; const call = (m, p) => rpc(ws, ++i, m, p);
  const ev = async e => {
    const r = await call('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.text + ' ' + (r.exceptionDetails.exception?.description || ''));
    return r.result.value;
  };
  await call('Page.enable', {});
  await call('Emulation.setDeviceMetricsOverride', { width: WIDTH, height: 900, deviceScaleFactor: 2, mobile: true });
  await call('Page.navigate', { url: URL_ + (URL_.includes('?') ? '&' : '?') + 'cb=' + Math.random() });
  await sleep(3000);

  const res = await ev(`(() => {
    const SEL = ${JSON.stringify(SEL)};
    const els = document.querySelectorAll(SEL);
    // كل عقد النص في الصفحة (المقياس اللي بنقارن بيه قبل/بعد)
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let nodes = 0, chars = 0; const nt = [];
    while (walker.nextNode()) { nodes++; chars += walker.currentNode.data.trim().length; nt.push(walker.currentNode); }
    const out = { selectorCount: els.length, textNodes: nodes, textChars: chars };
    if (!els.length) return out;
    const h = els[0];
    out.dir = getComputedStyle(h).direction;
    out.unicodeBidi = getComputedStyle(h).unicodeBidi;
    out.text = h.textContent;
    // خريطة حرف → مستطيل داخل العنصر
    const tw = document.createTreeWalker(h, NodeFilter.SHOW_TEXT);
    const chars2 = [];
    let n;
    while ((n = tw.nextNode())) {
      for (let k = 0; k < n.data.length; k++) {
        const r = document.createRange(); r.setStart(n, k); r.setEnd(n, k + 1);
        const b = r.getBoundingClientRect();
        chars2.push({ ch: n.data[k], x: b.left, right: b.right, w: b.width });
      }
    }
    const s = chars2.map(c => c.ch).join('');
    const start = s.indexOf('(');
    const inside = s.slice(start, s.indexOf(')') + 1);
    out.visualString = s;
    out.range = inside;
    // موضع أول «0» (بداية النطاق) و«100» (نهايته)
    const i0 = start + 1;
    const i100 = s.indexOf('100', i0);
    out.charZero = { ch: s[i0], x: +chars2[i0].x.toFixed(1) };
    out.char100 = { ch: s.slice(i100, i100 + 3), x: +chars2[i100].x.toFixed(1) };
    out.zeroLeftOf100 = chars2[i0].x < chars2[i100].x;
    const b = h.getBoundingClientRect();
    out.rect = { x: +b.x.toFixed(1), y: +b.y.toFixed(1), w: +b.width.toFixed(1), h: +b.height.toFixed(1) };
    return out;
  })()`);

  const box = res.rect ? { x: Math.max(0, res.rect.x - 8), y: Math.max(0, res.rect.y - 8), width: Math.min(WIDTH, res.rect.w + 16), height: res.rect.h + 16, scale: 3 } : null;
  const shot = await call('Page.captureScreenshot', box ? { format: 'png', clip: box, captureBeyondViewport: true } : { format: 'png' });
  writeFileSync(OUT, Buffer.from(shot.data, 'base64'));

  console.log(JSON.stringify({ ...res, shot: OUT, width: WIDTH }, null, 1));
  code = (res.selectorCount === 1 && res.zeroLeftOf100) ? 0 : 1;
  console.log(code === 0 ? 'BIDI OK — «0» على شمال «100»' : 'BIDI FAIL');
} catch (e) {
  console.error('ERR', e.message);
} finally {
  try { ch.kill('SIGKILL'); } catch {}
  process.exit(code);
}
