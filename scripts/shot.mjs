// سكرين شوت كامل للصفحة (للمراجعة بالعين).
// الاستخدام: node scripts/shot.mjs <url> <out.png> <width> [fullPage=1]
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const URL_ = process.argv[2];
const OUT = process.argv[3] || '/downloads/shot.png';
const WIDTH = Number(process.argv[4] || 1440);
const FULL = (process.argv[5] ?? '1') !== '0';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const PORT = 9800 + Math.floor(Math.random() * 150);
const ch = spawn('google-chrome', ['--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
  '--remote-debugging-port=' + PORT, '--user-data-dir=/tmp/shot-' + PORT, 'about:blank'], { stdio: 'ignore' });

async function j(p) { for (let i = 0; i < 60; i++) { try { const r = await fetch(`http://127.0.0.1:${PORT}${p}`); if (r.ok) return r.json(); } catch {} await sleep(150); } throw new Error('devtools'); }
function rpc(ws, id, m, p) { return new Promise((res, rej) => { const h = e => { const x = JSON.parse(e.data); if (x.id === id) { ws.removeEventListener('message', h); x.error ? rej(new Error(x.error.message)) : res(x.result); } }; ws.addEventListener('message', h); ws.send(JSON.stringify({ id, method: m, params: p })); }); }

try {
  const list = await j('/json/list'); const pg = list.find(t => t.type === 'page');
  const ws = new WebSocket(pg.webSocketDebuggerUrl); await new Promise(r => ws.addEventListener('open', r));
  let i = 0; const call = (m, p) => rpc(ws, ++i, m, p);
  const ev = async e => { const r = await call('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true }); return r.result.value; };
  await call('Page.enable', {});
  await call('Emulation.setDeviceMetricsOverride', { width: WIDTH, height: 1000, deviceScaleFactor: 1, mobile: WIDTH < 700 });
  await call('Page.navigate', { url: URL_ + (URL_.includes('?') ? '&' : '?') + 'cb=' + Math.random() });
  await sleep(3200);
  await ev(`(() => { const b = document.querySelector('#showAll'); if (b && !b.hidden) b.click(); return 1; })()`);
  await sleep(2200);
  const dims = await ev(`({ w: document.documentElement.scrollWidth, h: document.documentElement.scrollHeight, cards: document.querySelectorAll('.card').length })`);
  const shot = await call('Page.captureScreenshot', FULL
    ? { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width: Math.min(WIDTH, dims.w), height: dims.h, scale: 1 } }
    : { format: 'png' });
  writeFileSync(OUT, Buffer.from(shot.data, 'base64'));
  console.log(JSON.stringify({ out: OUT, width: WIDTH, page: dims }, null, 1));
} catch (e) { console.error('ERR', e.message); process.exit(1); }
finally { try { ch.kill('SIGKILL'); } catch {} }
