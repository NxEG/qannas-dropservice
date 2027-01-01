// إثبات ما بعد النشر على الصفحة **المرندرة**: كروت مرندرة = خدمات مخزّنة · كل الصور 200 ·
// كل روابط السايتماب 200 · وكارت أي خدمة جديدة ظاهر بسعرها وهامشها.
// الاستخدام: node scripts/verify-live.mjs [id ...]
import { spawn } from 'node:child_process';
const SITE = 'https://nxeg.github.io/qannas-dropservice/';
const IDS = process.argv.slice(2);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const PORT = 9700 + Math.floor(Math.random() * 200);
const ch = spawn('google-chrome', ['--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars', '--remote-debugging-port=' + PORT, '--user-data-dir=/tmp/vl-' + PORT, 'about:blank'], { stdio: 'ignore' });
async function j(p) { for (let i = 0; i < 60; i++) { try { const r = await fetch(`http://127.0.0.1:${PORT}${p}`); if (r.ok) return r.json(); } catch {} await sleep(150); } throw new Error('devtools'); }
function rpc(ws, id, m, p) { return new Promise((res, rej) => { const h = e => { const x = JSON.parse(e.data); if (x.id === id) { ws.removeEventListener('message', h); x.error ? rej(new Error(x.error.message)) : res(x.result); } }; ws.addEventListener('message', h); ws.send(JSON.stringify({ id, method: m, params: p })); }); }
let code = 0;
try {
  const list = await j('/json/list'); const pg = list.find(t => t.type === 'page');
  const ws = new WebSocket(pg.webSocketDebuggerUrl); await new Promise(r => ws.addEventListener('open', r));
  let i = 0; const call = (m, p) => rpc(ws, ++i, m, p); const ev = e => call('Runtime.evaluate', { expression: e, returnByValue: true });
  await call('Page.enable', {});
  await call('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  const nav = await call('Page.navigate', { url: SITE + '?cb=' + Math.random() });
  await sleep(3200);
  await ev("(()=>{const b=document.getElementById('showAll'); if(b&&!b.hidden) b.click(); return 1})()");
  await sleep(2000);
  const r = await ev(`(()=>{
    const D=JSON.parse(document.getElementById('data').textContent);
    const cards=[...document.querySelectorAll('.card')];
    const srcs=[...new Set(cards.map(c=>{const im=c.querySelector('img');return im?im.getAttribute('src'):''}).filter(Boolean))];
    const pick=${JSON.stringify(IDS)}.map(id=>{const c=document.querySelector('.card[data-id="'+id+'"]');if(!c)return{id,present:false};
      const t=c.innerText.replace(/\\s+/g,' ');const im=c.querySelector('img');
      return{id,present:true,src:im?im.getAttribute('src'):null,price:/ريال/.test(t),margin:/%/.test(t),text:t.slice(0,160)}});
    return JSON.stringify({stored:D.services.length,rendered:cards.length,imgCount:cards.filter(c=>c.querySelector('img')).length,unique:srcs.length,srcs,pick});
  })()`);
  const o = JSON.parse(r.result.value);
  console.log(`صفحة ${SITE} · مخزّن ${o.stored} · مرندر ${o.rendered} · صور ${o.imgCount} · فريدة ${o.unique}`);
  if (o.stored !== o.rendered) { console.log(`  ✗ المرندر (${o.rendered}) ≠ المخزّن (${o.stored})`); code = 1; }
  let bad = 0;
  const urls = o.srcs.map(s => SITE + s);
  for (let k = 0; k < urls.length; k += 12) {
    const chunk = urls.slice(k, k + 12);
    const res = await Promise.all(chunk.map(u => fetch(u).then(x => x.status).catch(() => 0)));
    bad += res.filter(s => s !== 200).length;
  }
  console.log(`صور: ${urls.length} مفحوصة · ${urls.length - bad} بـ200 · ${bad} فاشل`);
  if (bad) code = 1;
  const sm = await (await fetch(SITE + 'sitemap.xml?cb=' + Math.random())).text();
  const locs = [...sm.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
  let badLoc = 0;
  for (let k = 0; k < locs.length; k += 12) {
    const chunk = locs.slice(k, k + 12);
    const res = await Promise.all(chunk.map(u => fetch(u).then(x => x.status).catch(() => 0)));
    badLoc += res.filter(s => s !== 200).length;
  }
  console.log(`سايتماب: ${locs.length} loc · ${locs.length - badLoc} بـ200 · ${badLoc} فاشل`);
  if (badLoc) code = 1;
  for (const p of o.pick) {
    if (!p.present) { console.log(`  ✗ ${p.id}: الكارت مش موجود في الصفحة المرندرة`); code = 1; continue; }
    console.log(`  ${p.id}: كارت موجود · صورة ${p.src} · سعر ${p.price ? 'ظاهر' : 'مفقود'} · هامش ${p.margin ? 'ظاهر' : 'مفقود'}`);
    if (!p.price || !p.margin) code = 1;
    console.log('    نص الكارت: ' + p.text);
  }
  ws.close();
} catch (e) { console.log('فشل الفحص: ' + e.message); code = 1; } finally { ch.kill('SIGKILL'); }
console.log(code ? 'فحص اللايف فشل' : 'فحص اللايف نجح');
process.exit(code);
