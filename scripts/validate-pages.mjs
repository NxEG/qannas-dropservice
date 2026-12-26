// بوابة الصفحات الثابتة: كل رابط في السايتماب له ملف حقيقي، وكل صفحة فيها محتواها،
// والعناوين والأوصاف مش قالب واحد. الأرقام تُقاس، مش تُدَّعى.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://nxeg.github.io/qannas-dropservice/';
const errors = [];
const warns = [];

const locToFile = loc => {
  const rel = loc.replace(SITE, '');
  if (!rel) return path.join(ROOT, 'index.html');
  return path.join(ROOT, rel.endsWith('/') ? rel + 'index.html' : rel);
};
const strip = h => h.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '');
const text = h => strip(h).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const norm = s => String(s || '').toLowerCase()
  .replace(/[\u064B-\u0652]/g, '')
  .replace(/[^\w\u0600-\u06FF ]+/g, ' ')
  .replace(/\s+/g, ' ').trim();

const sitemap = await fs.readFile(path.join(ROOT, 'sitemap.xml'), 'utf8');
const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
if (!locs.length) errors.push('sitemap has no <loc>');

// كلمة وظيفية معلّقة في آخر العنوان = جملة اتقطعت في نصها
const DANGLING = new Set(('في التي الذي مع من على و أو عن إلى ثم قد لا ما أن إن كان كانت بين بعد قبل حتى ' +
  'كل هذا هذه ذلك وهي وهو لكن كما عند لدى ضمن حول خلال دون سوى أي أيضاً إذ إذا لأن كي هل').split(/\s+/).filter(Boolean));
let catTitlesOk = 0, offerTitlesOk = 0, descSentencesOk = 0;

const pages = [];
for (const loc of locs) {
  const file = locToFile(loc);
  let html;
  try { html = await fs.readFile(file, 'utf8'); }
  catch { errors.push(`sitemap loc has no file: ${loc}`); continue; }
  if (/<meta[^>]+name=["']robots["'][^>]*noindex/i.test(html)) {
    errors.push(`noindex page inside the sitemap: ${loc}`);
  }
  const title = (html.match(/<title>([\s\S]*?)<\/title>/) || [, ''])[1].trim();
  const desc = (html.match(/<meta name="description" content="([^"]*)"/) || [, ''])[1].trim();
  const canon = (html.match(/<link rel="canonical" href="([^"]*)"/) || [, ''])[1].trim();
  const h1 = (html.match(/<h1>([\s\S]*?)<\/h1>/) || [, ''])[1].replace(/<[^>]+>/g, '').trim();
  const body = text(html);
  if (!title) errors.push(`${loc}: no <title>`);
  if (title.length > 70) warns.push(`${loc}: title ${title.length} chars`);
  if (!desc) errors.push(`${loc}: no meta description`);
  if (desc.length < 70 || desc.length > 175) warns.push(`${loc}: description ${desc.length} chars`);
  if (canon !== loc) errors.push(`${loc}: canonical is ${canon || 'missing'}`);
  if (!h1) errors.push(`${loc}: no <h1>`);
  const before = errors.length;
  const tw = title.split(/\s+/).filter(Boolean);
  const lastTok = tw[tw.length - 1] || '';
  if (DANGLING.has(lastTok)) errors.push(`${loc}: title ends on a dangling word «${lastTok}»`);
  if (/^[\d.,٫]+$/.test(lastTok) && tw[tw.length - 2] !== 'من') {
    errors.push(`${loc}: title ends on a truncated number «${lastTok}»`);
  }
  if (loc.includes('/cat/') && h1 && title.split(h1).length - 1 >= 2) {
    errors.push(`${loc}: category name appears twice in its own title`);
  }
  const titleOk = errors.length === before;
  if (!/[.!؟]$/.test(desc)) errors.push(`${loc}: description does not end as a sentence: …${desc.slice(-30)}`);
  else descSentencesOk++;
  // فهرس /offer/ صفحة تجميع مش صفحة فرصة — يتفحص كصفحة فهرس
  const isOfferIndex = /\/offer\/?$/.test(loc);
  const isExcluded = /\/excluded\/?$/.test(loc);
  const kind = isExcluded ? 'excluded' : isOfferIndex ? 'index' : loc.includes('/offer/') ? 'offer' : loc.includes('/cat/') ? 'cat' : 'home';
  if (titleOk && kind === 'cat') catTitlesOk++;
  if (titleOk && kind === 'offer') offerTitlesOk++;
  pages.push({ loc, html, title, desc, body, kind });
}

// --- content each page type must actually carry ---
const home = pages.find(p => p.kind === 'home');
if (!home) errors.push('home page missing from sitemap');
const catLocs = pages.filter(p => p.kind === 'cat').map(p => p.loc);
if (home) {
  for (const c of catLocs) {
    if (!home.html.includes(c.replace(SITE, ''))) errors.push(`home does not link to ${c}`);
  }
}
for (const p of pages.filter(x => x.kind === 'offer')) {
  const need = [
    [/خمسات|فيفرر/, 'platform'],
    [/السعر على المنصة/, 'platform price'],
    [/آخر رصد|تاريخ الرصد/, 'capture date'],
    [/وصف الخدمة/, 'description section'],
    [/أساس التسعير/, 'pricing basis'],
    [/المخاطر/, 'risks'],
    [/href="https:\/\/(www\.)?(khamsat|fiverr)\.com\//, 'source link'],
    [/href="\.\.\/\.\.\/cat\/[a-z0-9-]+\/"/, 'category link'],
  ];
  for (const [re, label] of need) if (!re.test(p.html)) errors.push(`${p.loc}: missing ${label}`);
  const related = (p.html.match(/href="\.\.\/\.\.\/offer\/[^"]+\/"/g) || []).length;
  if (related < 2) errors.push(`${p.loc}: ${related} related offer link(s), need 2`);
  if (p.body.length < 900) errors.push(`${p.loc}: body only ${p.body.length} chars`);
}
for (const p of pages.filter(x => x.kind === 'cat')) {
  const offers = (p.html.match(/href="\.\.\/\.\.\/offer\/[^"]+\/"/g) || []).length;
  if (offers < 1) errors.push(`${p.loc}: no offer links`);
  const copy = p.body.length;
  if (copy < 700) errors.push(`${p.loc}: body only ${copy} chars`);
  if (!/class="lede"/.test(p.html)) errors.push(`${p.loc}: no category description paragraph`);
}

// --- titles and descriptions must not be one template ---
// كلمات وظيفية عربية وأرقام: استبعادها يقيس تشابه التركيب لا تشابه اللغة نفسها
const STOP = new Set(('من في على إلى عن مع هذا هذه ذلك التي الذي وهو وهي كل بين بعد قبل حتى أو ثم قد لا ما أن إن كان كانت ' +
  'ريال دولار جنيهاً جنيها سعر السعر بيع البيع هامش الهامش تكلفة التكلفة المتوقع متوقع فرصة فرص الآن ' +
  'على المنصة خمسات فيفرر تسليم تقييم المقدّم التقييم').split(/\s+/).filter(Boolean));
const contentTokens = x => new Set(norm(x).split(' ')
  .filter(t => t && !STOP.has(t) && !/^[\d.]+$/.test(t) && t.length > 1));

// شكل التركيب: كل كلمة محتوى تُستبدل بعلامة واحدة، فالسطور المبنية من نفس القالب
// تطلع بنفس الشكل مهما اختلفت الكلمات. ده القياس المباشر لسؤال «قالب واحد؟»
const shapeWords = x => String(x || '').toLowerCase()
  .replace(/[\u064B-\u0652]/g, '')
  .replace(/([^\w\u0600-\u06FF ])/g, ' $1 ')
  .split(/\s+/).filter(Boolean);
const shapeOf = x => {
  const words = shapeWords(x);
  const hasFunction = words.some(t => STOP.has(t));
  // نص بلا كلمات وظيفية (عنوان مجرد) مالوش «قالب» يتشابه مع غيره: شكله هو نفسه
  if (!hasFunction) return 'RAW:' + words.join(' ');
  const out = [];
  for (const t of words) {
    const isContent = !STOP.has(t) && !/^[\d.]+$/.test(t) && /[\w\u0600-\u06FF]/.test(t) && t.length > 1;
    const mark = isContent ? 'C' : t;
    if (mark === 'C' && out[out.length - 1] === 'C') continue;
    out.push(mark);
  }
  return out.join(' ');
};

function similarityReport(list, label, floor) {
  const toks = list.map(contentTokens);
  const df = new Map();
  for (const t of toks) for (const w of t) df.set(w, (df.get(w) || 0) + 1);
  const common = new Set([...df].filter(([, n]) => n / list.length > 0.25).map(([w]) => w));
  const toksF = toks.map(t => new Set([...t].filter(w => !common.has(w))));
  const shapes = list.map(shapeOf);
  const shapeCount = new Map();
  for (const sh of shapes) shapeCount.set(sh, (shapeCount.get(sh) || 0) + 1);
  const biggestShape = Math.max(...shapeCount.values());
  const shapeShare = biggestShape / list.length;
  const tails = list.map(x => norm(x).split(' ').slice(-3).join(' '));
  const maxSim = toksF.map((a, i) => {
    let best = 0;
    for (let j = 0; j < toks.length; j++) {
      if (i === j) continue;
      const b = toksF[j];
      const inter = [...a].filter(t => b.has(t)).length;
      const uni = new Set([...a, ...b]).size;
      best = Math.max(best, uni ? inter / uni : 0);
    }
    return best;
  });
  const similar = maxSim.filter(v => v >= 0.5).length;
  const tailCount = new Map();
  for (const t of tails) tailCount.set(t, (tailCount.get(t) || 0) + 1);
  const biggestTail = Math.max(...tailCount.values());
  const share = similar / list.length;
  const tailShare = biggestTail / list.length;
  const avg = maxSim.reduce((a, b) => a + b, 0) / list.length;
  console.log(`${label}: ${list.length} · نفس التركيب ${(shapeShare * 100).toFixed(1)}% (أكبر مجموعة ${biggestShape}) · ` +
    `تشابه كلمات المحتوى ≥0.5 = ${(share * 100).toFixed(1)}% (متوسط ${avg.toFixed(2)}) · أكبر ذيل مشترك ${(tailShare * 100).toFixed(1)}%`);
  if (shapeShare > floor) errors.push(`${label}: ${(shapeShare * 100).toFixed(1)}% share one structure (max ${floor * 100}%)`);
  if (tailShare > floor) errors.push(`${label}: one tail shared by ${(tailShare * 100).toFixed(1)}% (max ${floor * 100}%)`);
  const dupes = new Map();
  for (const t of list) dupes.set(t, (dupes.get(t) || 0) + 1);
  for (const [t, n] of dupes) if (n > 1) errors.push(`${label}: duplicate text x${n}: ${t.slice(0, 60)}`);
  return { avg, share, tailShare };
}

const offers = pages.filter(p => p.kind === 'offer');
// فهرس /offer/ لازم يوصل لكل فرصة برابط <a href> حقيقي
const idx = pages.find(p => p.kind === 'index');
if (idx) {
  const linked = new Set([...idx.html.matchAll(/<a\s[^>]*href="([a-z0-9-]+)\//g)].map(m => m[1]));
  const missing = offers.map(o => o.loc.split('/offer/')[1].replace(/\/$/, '')).filter(id => !linked.has(id));
  if (missing.length) errors.push(`فهرس /offer/ لا يوصل لـ${missing.length} فرصة: ${missing.slice(0, 5).join(', ')}`);
  else console.log(`فهرس /offer/: يوصل لكل ${offers.length} فرصة`);
} else {
  errors.push('لا توجد صفحة فهرس /offer/');
}

const cats = pages.filter(p => p.kind === 'cat');
similarityReport(offers.map(p => p.title), 'عناوين الفرص', 0.30);
similarityReport(offers.map(p => p.desc), 'أوصاف الفرص', 0.30);
similarityReport(cats.map(p => p.title), 'عناوين الفئات', 0.30);

console.log(`عناوين عدّت البوابة: الفئات ${catTitlesOk}/40 · الفرص ${offerTitlesOk}/116 · أوصاف تنتهي بجملة: ${descSentencesOk}/${pages.length}`);
console.log(`صفحات: ${pages.length} (رئيسية ${pages.filter(p => p.kind === 'home').length} · فئات ${cats.length} · فرص ${offers.length})`);
for (const w of warns.slice(0, 8)) console.log('  تحذير:', w);
if (warns.length > 8) console.log(`  … و${warns.length - 8} تحذيراً آخر`);
if (errors.length) {
  console.log(`\nبوابة الصفحات فشلت — ${errors.length} خطأ:`);
  for (const e of errors.slice(0, 25)) console.log('  ✗', e);
  process.exit(1);
}
console.log('\nبوابة الصفحات نجحت — كل رابط في السايتماب له صفحة، وكل صفحة فيها محتواها.');
