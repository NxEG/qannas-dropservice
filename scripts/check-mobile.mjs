// بوابة الموبايل: بتفتح الصفحة على عرض 390 وتتأكد إن مفيش فيض أفقي
// وإن مفيش أي عنصر تفاعلي خارج الشاشة. بتفشل (exit 1) لو الشرط اتكسر.
// الاستخدام: node scripts/check-mobile.mjs [url]
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const URL_ARG = process.argv[2] || 'file://' + path.join(ROOT, 'index.html');
const W = 390, H = 844;
const PORT = 9300 + Math.floor(Math.random() * 400);
const CHROME = process.env.CHROME_BIN || 'google-chrome';

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

async function json(port, p) {
  for (let i = 0; i < 60; i++) {
    try { const r = await fetch(`http://127.0.0.1:${port}${p}`); if (r.ok) return await r.json(); } catch { /* لسه بيقوم */ }
    await sleep(150);
  }
  throw new Error('chrome devtools مش بيرد');
}

function rpc(ws, id, method, params) {
  return new Promise((resolve, reject) => {
    const onMsg = (ev) => {
      const m = JSON.parse(ev.data);
      if (m.id === id) { ws.removeEventListener('message', onMsg); m.error ? reject(new Error(m.error.message)) : resolve(m.result); }
    };
    ws.addEventListener('message', onMsg);
    ws.send(JSON.stringify({ id, method, params }));
  });
}

const chrome = spawn(CHROME, [
  '--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
  '--remote-debugging-port=' + PORT, '--user-data-dir=/tmp/chrome-mobile-' + PORT,
  'about:blank'
], { stdio: 'ignore' });

let code = 0;
try {
  const list = await json(PORT, '/json/list');
  const page = list.find(t => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej); });

  await rpc(ws, 1, 'Page.enable', {});
  await rpc(ws, 2, 'Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 2, mobile: true });
  await rpc(ws, 3, 'Page.navigate', { url: URL_ARG });
  // استنى لحد ما الصفحة تخلص تحميل وترقيم الكروت يشتغل (مش مدة ثابتة)
  let ready = false;
  for (let i = 0; i < 80; i++) {
    await sleep(200);
    try {
      const r = await rpc(ws, 100 + i, 'Runtime.evaluate', { expression: "document.readyState==='complete' && !!document.getElementById('grid') && document.getElementById('grid').children.length>0", returnByValue: true });
      if (r.result && r.result.value === true) { ready = true; break; }
    } catch { /* لسه */ }
  }
  if (!ready) throw new Error('الصفحة ما خلصتش تحميل في 16 ثانية');
  await sleep(400);

  const expr = `(() => {
    const iw = innerWidth, sw = document.documentElement.scrollWidth;
    const sel = 'a,button,input,select,textarea,[role="button"],[tabindex]';
    const out = [];
    for (const el of document.querySelectorAll(sel)) {
      if (el.hasAttribute('hidden') || el.offsetParent === null) continue;
      const drawer = el.closest('.drawer');
      if (drawer && !drawer.classList.contains('open')) continue; // الدرج المقفول بره الشاشة بالتصميم
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) continue;
      if (r.right > iw + 1 || r.left < -1) out.push({ id: el.id || '', tag: el.tagName.toLowerCase(), cls: (el.className||'').toString().slice(0,30), left: Math.round(r.left), right: Math.round(r.right), text: (el.textContent||'').trim().slice(0,24) });
    }
    // تسريب ماركب: نص ظاهر فيه وسوم HTML خام (حصل مع أزرار المزيد)
    const leaked = (document.body.innerText.match(/<\\/?(span|div|a|b|i|p|br)\\b[^>]*>/gi) || []).slice(0, 5);
    const more = document.getElementById('more');
    return { iw, sw, leaked, cw: document.documentElement.clientWidth, bodyLeft: Math.round(document.body.getBoundingClientRect().left), outCount: out.length, out: out.slice(0, 8), moreW: more ? Math.round(more.getBoundingClientRect().width) : null, moreSW: more ? more.scrollWidth : null };
  })()`;
  const res = await rpc(ws, 4, 'Runtime.evaluate', { expression: expr, returnByValue: true });
  const m = res.result && res.result.value;
  if (!m) throw new Error('القياس رجع فاضي: ' + JSON.stringify(res).slice(0, 300));
  ws.close();

  const errs = [];
  if (m.iw !== W) errs.push(`innerWidth = ${m.iw} (المفروض ${W})`);
  if (m.sw !== W) errs.push(`scrollWidth = ${m.sw} (المفروض ${W}) — فيه فيض أفقي`);
  if (m.outCount > 0) errs.push(`${m.outCount} عنصر تفاعلي بره الشاشة`);
  if (m.leaked && m.leaked.length) errs.push(`نص ظاهر فيه وسوم HTML خام: ${m.leaked.join(' | ')}`);

  console.log(`موبايل ${W}px · innerWidth ${m.iw} · scrollWidth ${m.sw} · clientWidth ${m.cw} · bodyLeft ${m.bodyLeft} · عناصر بره الشاشة ${m.outCount}` + (m.moreW != null ? ` · #more عرض ${m.moreW} ومحتواه ${m.moreSW}` : ''));
  if (m.leaked && m.leaked.length) m.leaked.forEach(l => console.log('  ✗ ماركب ظاهر: ' + l));
  for (const o of m.out) console.log(`  ✗ بره الشاشة: ${o.tag}${o.id ? '#' + o.id : ''} [${o.left}..${o.right}] «${o.text}»`);
  if (errs.length) { errs.forEach(e => console.log('  ✗ ' + e)); console.log('بوابة الموبايل فشلت'); code = 1; }
  else console.log('بوابة الموبايل نجحت');
} catch (e) {
  console.log('بوابة الموبايل فشلت: ' + e.message); code = 1;
} finally {
  chrome.kill('SIGKILL');
}
process.exit(code);
