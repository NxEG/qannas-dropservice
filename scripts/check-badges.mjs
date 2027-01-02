// إثبات إن الشارات ظاهرة على الصفحة المرندرة (مش موجودة في الملف بس).
// الاستخدام: node scripts/check-badges.mjs <url> [selector] [width]
import { spawn } from 'node:child_process';

const URL_ = process.argv[2];
const SEL = process.argv[3] || '.card .badge.price';
const WIDTH = Number(process.argv[4] || 1440);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const PORT = 9500 + Math.floor(Math.random() * 200);
const ch = spawn('google-chrome', ['--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
  '--remote-debugging-port=' + PORT, '--user-data-dir=/tmp/bd-' + PORT, 'about:blank'], { stdio: 'ignore' });

async function j(p) { for (let i = 0; i < 60; i++) { try { const r = await fetch(`http://127.0.0.1:${PORT}${p}`); if (r.ok) return r.json(); } catch {} await sleep(150); } throw new Error('devtools'); }
function rpc(ws, id, m, p) { return new Promise((res, rej) => { const h = e => { const x = JSON.parse(e.data); if (x.id === id) { ws.removeEventListener('message', h); x.error ? rej(new Error(x.error.message)) : res(x.result); } }; ws.addEventListener('message', h); ws.send(JSON.stringify({ id, method: m, params: p })); }); }

let code = 1;
try {
  const list = await j('/json/list'); const pg = list.find(t => t.type === 'page');
  const ws = new WebSocket(pg.webSocketDebuggerUrl); await new Promise(r => ws.addEventListener('open', r));
  let i = 0; const call = (m, p) => rpc(ws, ++i, m, p);
  const ev = async e => {
    const r = await call('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.text);
    return r.result.value;
  };
  await call('Page.enable', {});
  await call('Emulation.setDeviceMetricsOverride', { width: WIDTH, height: 1000, deviceScaleFactor: 1, mobile: WIDTH < 700 });
  await call('Page.navigate', { url: URL_ + (URL_.includes('?') ? '&' : '?') + 'cb=' + Math.random() });
  await sleep(3000);
  // اعرض كل الكروت لو فيه زرار «عرض الكل»
  await ev(`(() => { const b = document.querySelector('#showAll'); if (b && !b.hidden) b.click(); return true; })()`);
  // استنى لحد ما الرندر يستقر (العدّ ثابت مرتين ورا بعض) — قبل كده السكنر بياخد لقطة في نص الرندر
  let prev = -1, stable = 0;
  for (let k = 0; k < 20; k++) {
    await sleep(400);
    const n = await ev(`document.querySelectorAll('.card').length + ':' + document.querySelectorAll('.badge.price').length`);
    if (n === prev) { stable++; if (stable >= 2) break; } else { stable = 0; prev = n; }
  }
  const res = await ev(`(() => {
    const SEL = ${JSON.stringify(SEL)};
    const cards = document.querySelectorAll('.card');
    const hits = [...document.querySelectorAll(SEL)].map(e => {
      const r = e.getBoundingClientRect();
      const card = e.closest('.card');
      return { id: card ? card.dataset.id : null, text: e.textContent.trim(),
        visible: e.offsetParent !== null && r.width > 0 && r.height > 0,
        rect: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) } };
    });
    return { cards: cards.length, count: hits.length, hits };
  })()`);
  console.log(JSON.stringify(res, null, 1));
  code = res.hits.every(h => h.visible) ? 0 : 1;
  console.log(code === 0 ? 'BADGES OK — ظاهرة على الكروت المرندرة' : 'BADGES FAIL');
} catch (e) { console.error('ERR', e.message); }
finally { try { ch.kill('SIGKILL'); } catch {} process.exit(code); }
