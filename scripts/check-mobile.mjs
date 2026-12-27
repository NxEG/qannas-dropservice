// بوابة الموبايل: بتفتح الصفحة على 390 و360 وتتأكد من 4 حاجات:
//   1) مفيش فيض أفقي (innerWidth == scrollWidth == العرض)
//   2) مفيش عنصر تفاعلي بره الشاشة — إلا لو جوه درج مقفول ومحمي (inert/visibility:hidden)
//   3) الدرج المقفول مش بياخد فوكس (اختبار focus فعلي)
//   4) مفيش ماركب ظاهر كنص (وسوم HTML خام)
// أي واحدة تفشل ⇒ exit 1.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const URL_ARG = process.argv[2] || 'file://' + path.join(ROOT, 'index.html');
const WIDTHS = [390, 360];
const H = 844;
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

const EXPR = `(() => {
  const iw = innerWidth, sw = document.documentElement.scrollWidth;
  const drawer = document.getElementById('drawer');
  const drawerClosed = !!drawer && !drawer.classList.contains('open');
  const drawerProtected = !!drawer && (drawer.inert === true || getComputedStyle(drawer).visibility === 'hidden');
  const sel = 'a,button,input,select,textarea,[role="button"],[tabindex]';
  const out = [], allowed = [];
  for (const el of document.querySelectorAll(sel)) {
    if (el.hasAttribute('hidden') || el.offsetParent === null) continue;
    const r = el.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) continue;
    if (!(r.right > iw + 1 || r.left < -1)) continue;
    const inClosedDrawer = drawerClosed && drawer.contains(el);
    const rec = { id: el.id || '', tag: el.tagName.toLowerCase(), left: Math.round(r.left), right: Math.round(r.right), text: (el.textContent || '').trim().slice(0, 24) };
    if (inClosedDrawer && drawerProtected) allowed.push(rec); else out.push(rec);
  }
  let focusLeak = false, focusTarget = '';
  if (drawerClosed && drawer) {
    const b = drawer.querySelector('button, a[href], input, [tabindex]');
    if (b) { try { b.focus(); } catch {} focusLeak = (document.activeElement === b); focusTarget = b.id || b.tagName.toLowerCase(); }
  }
  const stamp = document.querySelector('.topbar .stamp');
  let stampInfo = null;
  if (stamp) { const r = stamp.getBoundingClientRect(); const cs = getComputedStyle(stamp);
    stampInfo = { text: (stamp.textContent || '').trim(), w: Math.round(r.width), h: Math.round(r.height), top: Math.round(r.top), vis: cs.visibility, disp: cs.display, opacity: cs.opacity }; }
  const leaked = (document.body.innerText.match(/<\\/?(span|div|a|b|i|p|br)\\b[^>]*>/gi) || []).slice(0, 5);
  return { iw, sw, stampInfo, outCount: out.length, out: out.slice(0, 6), allowedCount: allowed.length,
    drawerClosed, drawerProtected, focusLeak, focusTarget, leaked,
    moreW: document.getElementById('more') ? Math.round(document.getElementById('more').getBoundingClientRect().width) : null,
    moreSW: document.getElementById('more') ? document.getElementById('more').scrollWidth : null };
})()`;

// نسخة اللايف: لو فيه توكن، اسأل Pages عن آخر build (commit + status + finished_at).
// القاعدة: قياس اللايف أثناء build = قياس أسطول مختلط — لازم status == built الأول.
// بصمة الأصول: app.js?v=… و style.css?v=… — الدليل العلني الوحيد على نسخة اللايف
// (api.github.com بيرجع Not Found لأي حد بره الريبو، فالبصمة دي هى اللي أي حد يقدر يشوفها)
async function assetFingerprint() {
  try {
    let html;
    if (/^https?:/i.test(URL_ARG)) html = await (await fetch(URL_ARG)).text();
    else html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    const app = (html.match(/app\.js\?v=([0-9a-f]+)/) || [])[1];
    const css = (html.match(/style\.css\?v=([0-9a-f]+)/) || [])[1];
    return `بصمة الأصول: app.js?v=${app || '?'} · style.css?v=${css || '?'}`;
  } catch { return 'بصمة الأصول: غير متاحة'; }
}

async function liveVersion() {
  const isLive = /^https?:/i.test(URL_ARG);
  if (!isLive) return { line: 'نسخة اللايف: محلي (file://)', ok: true };
  let token = process.env.GH_TOKEN || '';
  if (!token) {
    try { token = fs.readFileSync('/home/sandbox/.vault/github-deploy-token-ahmedashour3020-c274b9/password', 'utf8').trim(); } catch { /* مفيش توكن */ }
  }
  if (!token) {
    try {
      const html = await (await fetch(URL_ARG)).text();
      const h = crypto.createHash('sha1').update(html).digest('hex').slice(0, 8);
      return { line: `نسخة اللايف: غير معروفة (مفيش توكن) · بصمة HTML ${h}`, ok: true };
    } catch { return { line: 'نسخة اللايف: غير معروفة (مفيش توكن ومقدرتش أجيب الصفحة)', ok: true }; }
  }
  try {
    const r = await fetch('https://api.github.com/repos/NxEG/qannas-dropservice/pages/builds/latest', { headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' } });
    const d = await r.json();
    const commit = (d.commit || '').slice(0, 10) || '?';
    const line = `نسخة اللايف: commit ${commit} · status ${d.status} · finished ${d.updated_at || '?'}`;
    const expect = (process.env.EXPECT_COMMIT || '').slice(0, 10);
    const ok = d.status === 'built' && (!expect || commit === expect);
    return { line: ok ? line : line + ' ⚠️ (لسه بينشر أو مش نفس الكوميت — القياس ده مش موثوق)', ok };
  } catch (e) {
    return { line: 'نسخة اللايف: فشل سؤال Pages (' + e.message + ')', ok: true };
  }
}

const chrome = spawn(CHROME, [
  '--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
  '--remote-debugging-port=' + PORT, '--user-data-dir=/tmp/chrome-mobile-' + PORT, 'about:blank'
], { stdio: 'ignore' });

let code = 0, rid = 0;
const lv = await liveVersion();
console.log(lv.line);
console.log(await assetFingerprint());
if (!lv.ok) code = 1;
try {
  if (!lv.ok) throw new Error('اللايف لسه بينشر — القياس اتوقف');
  const list = await json(PORT, '/json/list');
  const page = list.find(t => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej); });
  const call = (method, params) => rpc(ws, ++rid, method, params);

  await call('Page.enable', {});
  for (const W of WIDTHS) {
    await call('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 2, mobile: true });
    await call('Page.navigate', { url: URL_ARG });
    // استنى لحد ما الصفحة تخلص تحميل وترقيم الكروت يشتغل (مش مدة ثابتة)
    let ready = false;
    for (let i = 0; i < 80; i++) {
      await sleep(200);
      try {
        const r = await call('Runtime.evaluate', { expression: "document.readyState==='complete' && !!document.getElementById('grid') && document.getElementById('grid').children.length>0", returnByValue: true });
        if (r.result && r.result.value === true) { ready = true; break; }
      } catch { /* لسه */ }
    }
    if (!ready) throw new Error(`الصفحة ما خلصتش تحميل على ${W}px`);
    await sleep(400);

    const res = await call('Runtime.evaluate', { expression: EXPR, returnByValue: true });
    const m = res.result && res.result.value;
    if (!m) throw new Error('القياس رجع فاضي: ' + JSON.stringify(res).slice(0, 300));

    // (ب) فحص التاب الحقيقي: Shift+Tab من أول الصفحة بيكشف آخر عنصر في الدورة من أول ضغطة.
    // مسح Tab للأمام لعدد وقفات قليل بيقول «نضيف» غلط — الدرج كان آخر عنصر في الدورة.
    await call('Runtime.evaluate', { expression: "document.body.setAttribute('tabindex','-1'); document.body.focus();", returnByValue: true });
    for (const type of ['rawKeyDown', 'keyUp']) {
      await call('Input.dispatchKeyEvent', { type, modifiers: 8, key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, nativeVirtualKeyCode: 9 });
    }
    await sleep(250);
    const st = await call('Runtime.evaluate', {
      expression: `(() => { const a = document.activeElement, d = document.getElementById('drawer');
        if (!a || a === document.body) return { none: true };
        const r = a.getBoundingClientRect();
        return { id: a.id || a.tagName.toLowerCase(), inDrawer: !!d && d.contains(a), left: Math.round(r.left), right: Math.round(r.right) }; })()`,
      returnByValue: true
    });
    const t = st.result && st.result.value;

    const errs = [];
    if (m.iw !== W) errs.push(`innerWidth = ${m.iw} (المفروض ${W})`);
    if (m.sw !== W) errs.push(`scrollWidth = ${m.sw} (المفروض ${W}) — فيه فيض أفقي`);
    if (m.outCount > 0) errs.push(`${m.outCount} عنصر تفاعلي بره الشاشة ومش محمي`);
    if (m.drawerClosed && !m.drawerProtected) errs.push('الدرج مقفول بس مش محمي (لازم inert أو visibility:hidden)');
    if (m.focusLeak) errs.push(`الدرج المقفول بياخد فوكس (${m.focusTarget})`);
    if (m.leaked && m.leaked.length) errs.push(`نص ظاهر فيه وسوم HTML خام: ${m.leaked.join(' | ')}`);
    if (!m.stampInfo) errs.push('مفيش سطر «آخر رصد» في الهيدر');
    else {
      const sp = m.stampInfo;
      if (!/آخر رصد/.test(sp.text)) errs.push('سطر الهيدر مش بيقول «آخر رصد»');
      if (sp.h === 0 || sp.w === 0 || sp.vis === 'hidden' || sp.disp === 'none' || sp.opacity === '0') errs.push(`سطر «آخر رصد» مخفي على ${W}px (display=${sp.disp}, ${sp.w}x${sp.h})`);
      else if (sp.top < 0 || sp.top > 220) errs.push(`سطر «آخر رصد» بره مكانه (top=${sp.top})`);
    }
    if (t && !t.none) {
      if (t.inDrawer) errs.push(`Shift+Tab من أول الصفحة وقع على ${t.id} جوه الدرج المقفول`);
      else if (t.right > W + 1 || t.left < -1) errs.push(`Shift+Tab من أول الصفحة وقع على ${t.id} بره الشاشة [${t.left}..${t.right}]`);
    }

    // (ج) الدرج مفتوح: المحتوى ما يتقصّش + التاب ما يخرجش منه + Esc بيرجّع الفوكس للزرار اللي فتحه
    await call('Runtime.evaluate', { expression: "window.__trig = document.querySelector('.card .foot .btn'); if (window.__trig) { window.__trig.focus(); window.__trig.click(); }", returnByValue: true });
    await sleep(600);
    const dOpen = await call('Runtime.evaluate', {
      expression: `(() => { const d = document.getElementById('drawer'), b = document.getElementById('dbody');
        const bad = [...b.querySelectorAll('*')].filter(el => { const r = el.getBoundingClientRect(); return r.width > 0 && (r.left < -1 || r.right > innerWidth + 1); }).length;
        return { open: d.classList.contains('open'), cw: b.clientWidth, sw: b.scrollWidth, bad }; })()`,
      returnByValue: true
    });
    const d1 = dOpen.result && dOpen.result.value;
    let tabOut = 0, tabPath = [];
    for (let k = 0; k < 20; k++) {
      for (const type of ['rawKeyDown', 'keyUp']) await call('Input.dispatchKeyEvent', { type, key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, nativeVirtualKeyCode: 9 });
      await sleep(60);
      const st = await call('Runtime.evaluate', { expression: "(() => { const d = document.getElementById('drawer'), a = document.activeElement; return { inside: !!a && d.contains(a), id: a ? (a.id || a.tagName.toLowerCase()) : null }; })()", returnByValue: true });
      const v = st.result && st.result.value;
      if (v) { tabPath.push(v.id); if (!v.inside) tabOut++; }
    }
    for (const type of ['rawKeyDown', 'keyUp']) await call('Input.dispatchKeyEvent', { type, key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27, nativeVirtualKeyCode: 27 });
    await sleep(350);
    const dClosed = await call('Runtime.evaluate', { expression: "(() => { const d = document.getElementById('drawer'); return { open: d.classList.contains('open'), back: document.activeElement === window.__trig }; })()", returnByValue: true });
    const d2 = dClosed.result && dClosed.result.value;

    if (d1) {
      if (!d1.open) errs.push('الدرج ما اتفتحش من الكارت');
      if (d1.sw !== d1.cw) errs.push(`محتوى الدرج بيتقصّ: #dbody scrollWidth ${d1.sw} ≠ clientWidth ${d1.cw}`);
      if (d1.bad > 0) errs.push(`${d1.bad} عنصر جوه الدرج بره الشاشة`);
    }
    if (tabOut > 0) errs.push(`Tab خرج بره الدرج ${tabOut} مرة من 20 (مفيش focus trap)`);
    if (d2 && (d2.open || !d2.back)) errs.push(`Esc ما قفلش الدرج أو ما رجّعش الفوكس للزرار اللي فتحه (open=${d2.open}, back=${d2.back})`);
    console.log(`موبايل ${W}px · innerWidth ${m.iw} · scrollWidth ${m.sw} · عناصر بره الشاشة ${m.outCount} · عناصر مسموحة جوه درج محمي ${m.allowedCount} · درج مقفول ${m.drawerClosed ? (m.drawerProtected ? 'ومحمي' : 'وغير محمي') : 'مفتوح'} · فوكس مسرّب ${m.focusLeak ? 'نعم' : 'لا'} · ماركب ${m.leaked.length} · Shift+Tab → ${t ? (t.none ? 'مفيش فوكس' : t.id) : '؟'} · سطر الرصد ${m.stampInfo ? (m.stampInfo.h > 0 ? 'ظاهر' : 'مخفي') : 'مفقود'}` +
      ` · درج مفتوح: #dbody ${d1 ? d1.cw + '/' + d1.sw : '?'} · Tab بره ${tabOut}/20 · Esc رجّع الفوكس ${d2 && d2.back ? 'أيوه' : 'لأ'}` + (m.moreW != null ? ` · #more ${m.moreW}/${m.moreSW}` : ''));
    for (const o of m.out) console.log(`  ✗ بره الشاشة: ${o.tag}${o.id ? '#' + o.id : ''} [${o.left}..${o.right}] «${o.text}»`);
    if (m.leaked && m.leaked.length) m.leaked.forEach(l => console.log('  ✗ ماركب ظاهر: ' + l));
    if (errs.length) { errs.forEach(e => console.log('  ✗ ' + e)); code = 1; }
  }
  console.log(code ? 'بوابة الموبايل فشلت' : 'بوابة الموبايل نجحت');
  ws.close();
} catch (e) {
  console.log('بوابة الموبايل فشلت: ' + e.message); code = 1;
} finally {
  chrome.kill('SIGKILL');
}
process.exit(code);
