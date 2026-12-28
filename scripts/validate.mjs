// بوابة جودة قبل النشر
import fs from 'node:fs/promises';

const html = await fs.readFile('index.html', 'utf8');
// The day comes from the page being validated, not from a constant in this file: the
// old default said 2026-12-17 forever and was never even read.
const PAGE_DAY = (html.match(/data-observed="(\d{4}-\d{2}-\d{2})/) || [])[1] || 'غير معروف';
console.log(`بوابة الجودة: الصفحة المرصودة ${PAGE_DAY}`);
const data = JSON.parse(html.match(/<script id="data" type="application\/json">([\s\S]*?)<\/script>/)[1]);
const errors = [];
const warn = [];
const ids = new Set();
const CATS = new Set(data.cats.map(c => c.key));

for (const s of data.services) {
  if (ids.has(s.id)) errors.push(`id مكرر: ${s.id}`);
  ids.add(s.id);
  if (!CATS.has(s.cat)) errors.push(`${s.id}: فئة غير معروفة ${s.cat}`);
  if (!s.titleAr || s.titleAr.length < 8 || s.titleAr.length > 70) errors.push(`${s.id}: طول العنوان ${s.titleAr?.length}`);
  if (!s.why || s.why.length < 60) errors.push(`${s.id}: شرح الاختيار قصير`);
  if (!s.priceBasis || s.priceBasis.length < 40) errors.push(`${s.id}: أساس التسعير قصير`);
  if (!s.videoIdea || s.videoIdea.length < 15) errors.push(`${s.id}: فكرة الفيديو قصيرة`);
  if (!Array.isArray(s.risks) || !s.risks.length) errors.push(`${s.id}: لا مخاطر مذكورة`);
  if (!/^https:\/\/(www\.)?(fiverr\.com|khamsat\.com)\//.test(s.url)) errors.push(`${s.id}: رابط غير موثوق ${s.url}`);
  if (!(s.resaleSAR > s.costSAR)) errors.push(`${s.id}: سعر البيع أقل من التكلفة`);
  if (!(s.marginPct > 30)) warn.push(`${s.id}: هامش منخفض ${s.marginPct}%`);
  if (!(s.rating >= 4.5)) warn.push(`${s.id}: تقييم ${s.rating}`);
  if (s.reviews < 10) warn.push(`${s.id}: تقييمات قليلة (${s.reviews})`);
  if (!s.img || !s.img.startsWith('assets/img/')) errors.push(`${s.id}: صورة غير محلية`);
  try { const st = await fs.stat(s.img); if (st.size < 1200) errors.push(`${s.id}: صورة صغيرة ${st.size}`); }
  catch { errors.push(`${s.id}: ملف الصورة مفقود ${s.img}`); }
  for (const f of ['titleAr', 'why', 'priceBasis', 'videoIdea', 'desc']) {
    if (/[\u0660-\u0669]/.test(String(s[f]))) warn.push(`${s.id}: أرقام هندية في ${f} (خطر انقلاب bidi)`);
  }
}

const markets = new Set(data.services.map(s => s.market));
if (markets.size < 2) errors.push('منصة واحدة فقط');
if (data.services.length < 20) errors.push('أقل من 20 فرصة');
if (!html.includes('assets/style.css') || !html.includes('assets/app.js')) errors.push('ملفات الواجهة غير مربوطة');

// بوابة الصور البديلة: أي خدمة عليها شارة «صورة بديلة» لازم صورتها الفعلية تكون ملف alt موجود،
// مش الصورة الأصلية — عشان ما ينفعش تتنشر شارة على صورة أصلية.
for (const s of data.services) {
  if (!s.imgNote) continue;
  const local = String(s.img || '');
  if (!/-alt\.webp$/.test(local)) errors.push(`${s.id}: عليها شارة «صورة بديلة» بس الصورة المستخدمة ${local || '(فاضية)'} — لازم تنتهي بـ-alt.webp`);
  else { try { await fs.stat(local); } catch { errors.push(`${s.id}: ملف الصورة البديلة مش موجود: ${local}`); } }
}
console.log(`فرص: ${data.services.length} · فئات: ${new Set(data.services.map(s => s.cat)).size} · منصات: ${[...markets].join(',')}`);
console.log(`تحذيرات: ${warn.length}`); warn.forEach(w => console.log('  ! ' + w));
console.log(`أخطاء: ${errors.length}`); errors.forEach(e => console.log('  ✗ ' + e));
// بوابة الموبايل: تفتح الصفحة على 390 وتفشل لو فيه فيض أفقي أو عنصر بره الشاشة
import { spawnSync } from 'node:child_process';
const mob = spawnSync(process.execPath, ['scripts/check-mobile.mjs'], { encoding: 'utf8' });
process.stdout.write(mob.stdout || '');
if (mob.status !== 0) { console.log('  ✗ بوابة الموبايل فشلت (فيه فيض أفقي على 390)'); errors.push('mobile'); }
if (errors.length) process.exit(1);
console.log('البوابة نجحت');
