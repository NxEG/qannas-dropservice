// بناء index.html من المصادر + النصوص اليدوية
import fs from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { buildSeo } from './build-seo.mjs';
import { buildPages } from './build-pages.mjs';

// No default day. A day written into the script is a date that ages on its own, and a
// build run without an argument silently published every page with a ten-day-old date:
// 183 pages rolled their "last seen" back from 27 December to 17 December and nothing
// complained. The day is now required, so the only way to build is to say which day.
const DAY = process.argv[2];
if (!DAY || !/^\d{4}-\d{2}-\d{2}/.test(DAY)) {
  console.error('اكتب اليوم: node scripts/build.mjs YYYY-MM-DD   (مفيش يوم افتراضى — التاريخ المكتوب فى السكربت بيتقادم ويسكت)');
  process.exit(1);
}
const USD_SAR = 3.75;
const FEE = 6;

const CATS = [
  { key: 'design', label: 'تصميم سوشيال' },
  { key: 'brand', label: 'هوية وشعار' },
  { key: 'print', label: 'بروفايل وكتاب' },
  { key: 'video', label: 'فيديو قصير' },
  { key: 'ugc', label: 'UGC وذكاء اصطناعي' },
  { key: 'motion', label: 'موشن جرافيك' },
  { key: 'auto', label: 'أتمتة AI' },
  { key: 'store', label: 'متاجر إلكترونية' },
  { key: 'web', label: 'مواقع وصفحات هبوط' },
  { key: 'ads', label: 'إعلانات وتتبع' },
  { key: 'voice', label: 'تعليق صوتي' },
  { key: 'content', label: 'محتوى وكتابة' },
  { key: 'biz', label: 'دراسات وأعمال' },
  { key: 'interior', label: 'تصميم داخلي' },
  { key: 'arch', label: 'مخططات معمارية' },
  { key: 'resume', label: 'سيرة ذاتية' },
  { key: 'packaging', label: 'تغليف ومطبوعات' },
  { key: 'image', label: 'تحرير صور' },
  { key: 'ops', label: 'تشغيل متاجر' },
  { key: 'finance', label: 'خدمات مالية' },
  { key: 'audio', label: 'هندسة صوتية' },
  { key: 'youtube', label: 'فيديو يوتيوب' },
  { key: 'translation', label: 'ترجمة' },
  { key: 'seo', label: 'سيو وروابط' },
  { key: 'smm', label: 'إدارة سوشيال' },
  { key: 'legal', label: 'خدمات قانونية' },
  { key: 'erp', label: 'أنظمة إدارة' },
  { key: '3d', label: 'نمذجة ثلاثية الأبعاد' },
  { key: 'pm', label: 'إدارة مشاريع' },
  { key: 'hr', label: 'موارد بشرية' },
  { key: 'health', label: 'تغذية ولياقة' },
  { key: 'career', label: 'مسار مهني' },
  { key: 'qs', label: 'حساب كميات' },
  { key: 'viz', label: 'إظهار معماري' },
  { key: 'data', label: 'تحليل بيانات' },
  { key: 'va', label: 'مساعد افتراضي' },
  { key: 'app', label: 'تطبيقات جوال' },
  { key: 'quran', label: 'دروس قرآن' },
  { key: 'lang', label: 'دروس لغات' },
  { key: 'struct', label: 'تحليل إنشائي' },
  { key: 'platform', label: 'إعداد منصات' },
  { key: 'slides', label: 'عروض تقديمية' },
];
const CATMAP = {
  'social-design': 'design', 'logo': 'brand', 'brand': 'brand', 'profile': 'print',
  'landing': 'web', 'short-video': 'video', 'ugc': 'ugc', 'ai-video': 'ugc',
  'motion': 'motion', 'agents': 'auto', 'shopify': 'store', 'salla': 'store',
  'ecom': 'store', 'webdev': 'web', 'ads': 'ads', 'voice': 'voice',
  'content': 'content', 'feasibility': 'biz',
};
const mapCat = k => CATMAP[k] || k;
const catLabel = k => (CATS.find(c => c.key === k) || { label: k }).label;

let src;
try { src = JSON.parse(await fs.readFile('data/catalog.json', 'utf8')); }
catch { src = JSON.parse(await fs.readFile(`data/sources-${DAY}.json`, 'utf8')); }
const cur = {};
for (const f of (await fs.readdir('data')).filter(n => /^curation.*\.json$/.test(n)).sort()) {
  Object.assign(cur, JSON.parse(await fs.readFile('data/' + f, 'utf8')).services);
}
const LOG = JSON.parse(await fs.readFile('data/log.json', 'utf8'));
let PRICE_HISTORY = [];
try { PRICE_HISTORY = JSON.parse(await fs.readFile('data/price-history.json', 'utf8')); } catch {}
const EXCLUSIONS = JSON.parse(await fs.readFile('data/exclusions.json', 'utf8'));
const fmtStamp = iso => new Intl.DateTimeFormat('ar-EG-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Africa/Cairo' }).format(new Date(iso));
const LATEST = src.services.map(s => s.capturedAt).sort().pop();
const STAMP = fmtStamp(LATEST);
const CHECKED = src.checkedAt || LATEST;
const CHECKED_STAMP = fmtStamp(CHECKED);
const CHECKED_COUNT = src.services.filter(s => s.market === 'khamsat').length;
// The page promised "daily" unconditionally: a hard-coded claim with nothing behind it,
// since this repo has no schedule workflow and every update is a person pushing. The claim
// is now conditional on the one fact that can be checked, the last observation: within 48
// hours the page says it updates daily, older than that it says only when it was last
// observed. Build time decides the static text; a small inline check corrects it at view
// time, because a page that stops being rebuilt would otherwise keep claiming daily.
const FRESH_MS = 48 * 60 * 60 * 1000;
const OBSERVED_MS = new Date(LATEST).getTime();
const IS_FRESH = Number.isFinite(OBSERVED_MS) && (Date.now() - OBSERVED_MS) <= FRESH_MS;
const CHIP_TEXT = IS_FRESH ? 'رادار الفرص — تحديث يومي' : 'رادار الفرص';
const SUB_TEXT = 'كل دفعة بتتسجل بتاريخها وعدد المرشحين اللي اترصدوا. ' + (IS_FRESH
  ? 'الصفحة بتتحدث يوميًا، والخدمات القديمة بتفضل ظاهرة بتاريخ رصدها.'
  : `آخر رصد ${STAMP}، والخدمات القديمة بتفضل ظاهرة بتاريخ رصدها.`);
const SUB_STALE = 'كل دفعة بتتسجل بتاريخها وعدد المرشحين اللي اترصدوا. آخر رصد ' + STAMP + '، والخدمات القديمة بتفضل ظاهرة بتاريخ رصدها.';
const LEDE_HEAD = IS_FRESH ? 'رادار يومي يمر' : 'رادار يمر';
const LEDE_TAIL = ' على خمسات وفيفرر ويختار الخدمات اللي تصلح فعلًا كدروب سيرفس: طلب حقيقي، مقدم موثوق، وسعر يترك لك هامشًا بعد كل التكاليف. كل رقم هنا من صفحة الخدمة نفسها، وكل سعر بيع مقترح مبني على أساس مكتوب.';
const LEDE_TEXT = LEDE_HEAD + LEDE_TAIL;
const LEDE_STALE = 'رادار يمر' + LEDE_TAIL;
const DESC_HEAD = IS_FRESH ? 'رادار يومي يقتنص' : 'رادار يقتنص';
const DESC_TAIL = ' أفضل الخدمات القابلة لإعادة البيع كدروب سيرفس من خمسات وفيفرر: السعر، المقدم، درجة الطلب، الهامش المتوقع، وأساس التسعير — مع فلاتر ومحرك بحث عربي.';
const DESC_TEXT = DESC_HEAD + DESC_TAIL;
const DESC_STALE = 'رادار يقتنص' + DESC_TAIL;

const SKIPPED_NOTE = src.services.some(s => s.market !== 'khamsat') ? ' · فيفرر مستثنى من التحقق الآلي (حماية بوت على صفحاته)' : '';

const num = n => Number(n || 0).toLocaleString('en-US');
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = s => String(s || '').toLowerCase()
  .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
  .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ئ/g, 'ي').replace(/ؤ/g, 'و').replace(/ة/g, 'ه')
  .replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
  .replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();

const AR_DAYS = { 'يوم واحد': 1, 'يومين': 2, 'ثلاثة أيام': 3, 'أربعة أيام': 4, 'خمسة أيام': 5, 'ستة أيام': 6, 'أسبوع': 7, 'أسبوعين': 14 };
function daysOf(d) {
  if (AR_DAYS[d]) return AR_DAYS[d];
  const m = String(d).match(/(\d+)/);
  if (m) return Number(m[1]);
  if (/أسبوع/.test(d)) return 7;
  if (/شهر/.test(d)) return 30;
  return 5;
}

function demandOf(s) {
  const reviews = Math.min(1, Math.log10(1 + s.reviews) / Math.log10(1000)) * 40;
  const rating = Math.max(0, Math.min(1, (s.rating - 4.2) / 0.8)) * 20;
  const queue = s.inProgress != null ? Math.min(1, s.inProgress / 3) * 10 : (s.ordersDone ? Math.min(1, s.ordersDone / 500) * 10 : 5);
  const level = (s.levelNum / 3) * 15;
  const d = daysOf(s.delivery);
  const speed = (d <= 1 ? 1 : d <= 2 ? .8 : d <= 3 ? .6 : d <= 5 ? .4 : .2) * 15;
  return Math.round(reviews + rating + queue + level + speed);
}

const services = [];
for (const s of src.services) {
  const c = cur[s.id];
  if (!c) { console.error('no curation for', s.id); continue; }
  const cost = s.priceFrom * USD_SAR * (1 + FEE / 100);
  const marginSAR = c.resaleSAR - cost;
  const whyShort = c.why.split(/[.،]/)[0].slice(0, 150);
  services.push({
    id: s.id,
    market: s.market,
    cat: mapCat(s.cat),
    catLabel: catLabel(mapCat(s.cat)),
    type: c.type,
    titleAr: c.titleAr,
    titleSrc: s.titleSrc,
    seller: s.seller,
    level: s.level,
    country: s.country || '',
    rating: s.rating,
    reviews: s.reviews,
    ordersDone: s.ordersDone,
    inProgress: s.inProgress,
    response: s.response,
    priceUSD: s.priceFrom,
    priceHighUSD: s.priceHigh,
    delivery: s.delivery,
    days: daysOf(s.delivery),
    extras: s.extras || [],
    url: s.url,
    img: s.imgLocal,
    imgNote: s.imgNote || '',
    imgW: s.imgW || 800,
    imgH: s.imgH || 500,
    desc: (s.desc || '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).slice(0, 700),
    why: c.why,
    whyShort,
    priceBasis: c.priceBasis,
    resaleSAR: c.resaleSAR,
    videoIdea: c.videoIdea,
    risks: c.risks || [],
    tags: c.tags || [],
    capturedAt: s.capturedAt,
    recent30: s.recent30 ?? null,
    recentSeen: s.recentSeen ?? null,
    priceChangedAt: s.priceChangedAt || null,
    pricePrev: s.pricePrev || null,
    lastCheck: s.lastCheck || null,
    priceIsNew: s.priceChangedAt ? (Date.now() - new Date(s.priceChangedAt).getTime()) < 7 * 864e5 : false,
    capturedLabel: fmtStamp(s.capturedAt),
    lastCheckLabel: s.lastCheck ? fmtStamp(s.lastCheck) : '',
    priceChangedLabel: s.priceChangedAt ? fmtStamp(s.priceChangedAt) : '',
    feePct: FEE,
    costSAR: Math.round(cost),
    marginSAR: Math.round(marginSAR),
    marginPct: Math.round((marginSAR / c.resaleSAR) * 1000) / 10,
    demand: demandOf(s),
    tokens: norm([c.titleAr, s.titleSrc, s.seller, catLabel(mapCat(s.cat)), (c.tags || []).join(' '), c.why, s.delivery].join(' ')).split(' ').filter(Boolean),
  });
}

const avg = k => services.reduce((a, s) => a + s[k], 0) / services.length;
const kpi = {
  count: services.length,
  avgMargin: Math.round(avg('marginPct')),
  topMargin: Math.max(...services.map(s => s.marginPct)),
  topDemand: Math.max(...services.map(s => s.demand)),
  providers: services.filter(s => s.levelNum >= 3 || /Top Rated/.test(s.level) || s.reviews >= 100).length,
  cats: new Set(services.map(s => s.cat)).size,
  markets: new Set(services.map(s => s.market)).size,
};


const money = n => num(Math.round(n)) + ' ريال';
const pct = n => Math.round(n) + '%';
function demandRing(score) {
  const r = 22, c = 2 * Math.PI * r, off = c * (1 - score / 100);
  const col = score >= 75 ? '#2FE3A4' : score >= 55 ? '#FFB53D' : '#7E93A7';
  return `<div class="demand" title="درجة الطلب ${score}/100"><svg viewBox="0 0 52 52"><circle cx="26" cy="26" r="${r}" fill="none" stroke="#22303f" stroke-width="3.5"/><circle cx="26" cy="26" r="${r}" fill="none" stroke="${col}" stroke-width="3.5" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${off}"/></svg><b>${score}</b><i>طلب</i></div>`;
}
const TYPE_LABEL = { viral: 'فيروسي', value: 'قيمة', innovative: 'مبتكر' };
function cardHTML(s, i) {
  const eager = i < 6;
  return `<article class="card" data-id="${s.id}">
      <div class="thumb">
        <img src="${esc(s.img)}" alt="${esc(s.titleAr)}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async" width="${s.imgW || 800}" height="${s.imgH || 500}">
        <div class="veil"></div>
        <div class="badges">
          <span class="badge mk ${s.market}">${s.market === 'fiverr' ? 'فيفرر' : 'خمسات'}</span>
          <span class="badge t-${s.type}">${TYPE_LABEL[s.type]}</span>
          <span class="badge">${esc(s.catLabel)}</span>
          ${s.priceIsNew ? '<span class="badge price">سعر محدّث</span>' : ''}
          ${s.imgNote ? '<span class="badge">صورة بديلة</span>' : ''}
        </div>
        ${demandRing(s.demand)}
      </div>
      <div class="body">
        <h3><a href="offer/${esc(s.id)}/">${esc(s.titleAr)}</a></h3>
        <div class="provider">
          <span class="avatar">${esc(String(s.seller).trim().charAt(0))}</span>
          <b>${esc(s.seller)}</b>
          <span class="sep"></span>
          <span>${esc(s.level)}</span>
          <span class="sep"></span>
          <span dir="ltr" style="unicode-bidi:isolate"><span class="star">★</span> ${num(s.rating.toFixed(1))} (${num(s.reviews)})</span>
        </div>
        <p class="whyline">${esc(s.whyShort)}</p>
        ${s.recent30 != null ? `<div class="demandline"><span class="flame">▲</span> الطلب الحقيقي: <b dir="ltr">${num(s.recent30)}</b> تقييمًا في آخر 30 يومًا <span class="muted">(من أحدث ${num(s.recentSeen)} تقييمًا معروضًا)</span></div>` : ''}
        <div class="money">
          <div><span class="k">التكلفة</span><span class="v cost">${money(s.costSAR)}</span></div>
          <div><span class="k">سعر البيع</span><span class="v">${money(s.resaleSAR)}</span></div>
          <div><span class="k">الهامش</span><span class="v good">${pct(s.marginPct)}</span></div>
        </div>
      </div>
      <div class="foot">
        <button class="btn primary" data-open="${s.id}">التفاصيل والحاسبة</button>
        <a class="iconbtn" href="${esc(s.url)}" target="_blank" rel="noopener nofollow" title="افتح صفحة الخدمة" aria-label="افتح صفحة الخدمة على ${s.market === 'fiverr' ? 'فيفرر' : 'خمسات'}"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 4h6v6M20 4l-9 9M10 5H5a1 1 0 0 0-1 1v13a1 1 0 0 0 1 1h13a1 1 0 0 0 1-1v-5"/></svg></a>
        <button class="iconbtn" data-fav="${s.id}" aria-pressed="false" title="أضف للمفضلة" aria-label="أضف للمفضلة"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3.6l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 17l-5.2 2.7 1-5.8L3.5 9.8l5.9-.9z"/></svg></button>
      </div>
    </article>`;
}

const data = { day: DAY, usdSar: USD_SAR, feePct: FEE, cats: CATS, services };
// صفحات الفئات الثابتة: روابط حقيقية تُكشف، مش حالات فلترة في المتصفح
const catLinks = [...new Set(services.map(s => s.cat))]
  .map(k => ({ key: k, label: catLabel(k), n: services.filter(s => s.cat === k).length }))
  .sort((a, b) => b.n - a.n || a.label.localeCompare(b.label, 'ar'));
const crypto = await import('node:crypto');
const ver = {};
for (const f of ['assets/style.css', 'assets/app.js']) {
  const buf = await fs.readFile(f);
  ver[f] = crypto.createHash('sha1').update(buf).digest('hex').slice(0, 8);
}

const html = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>قناص الدروب سيرفيس — رادار فرص الخدمات المصغرة على فيفرر وخمسات</title>
<meta name="description" content="${esc(DESC_TEXT)}" data-stale="${esc(DESC_STALE)}">
<meta name="theme-color" content="#070A0F">
<link rel="canonical" href="https://nxeg.github.io/qannas-dropservice/">
<meta property="og:type" content="website">
<meta property="og:locale" content="ar_AR">
<meta property="og:title" content="قناص الدروب سيرفيس — رادار فرص الخدمات المصغرة">
<meta property="og:description" content="${kpi.count} فرصة مرصودة من خمسات وفيفرر بدرجة طلب وهامش متوقع وأساس تسعير واضح.">
<meta property="og:image" content="https://nxeg.github.io/qannas-dropservice/${services[0].img}">
<link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'><circle cx='16' cy='16' r='13' fill='none' stroke='%232FE3A4' stroke-width='2'/><circle cx='16' cy='16' r='4' fill='%232FE3A4'/><path d='M16 0v7M16 25v7M0 16h7M25 16h7' stroke='%232FE3A4' stroke-width='2'/></svg>">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@300;400;500;600;700&family=IBM+Plex+Mono:wght@400;500;600&display=swap" rel="stylesheet">
<link rel="stylesheet" href="assets/style.css?v=${ver['assets/style.css']}">
<script type="application/ld+json">
{"@context":"https://schema.org","@type":"WebSite","name":"قناص الدروب سيرفيس","url":"https://nxeg.github.io/qannas-dropservice/","inLanguage":"ar","description":"رادار يومي لفرص الخدمات المصغرة القابلة لإعادة البيع كدروب سيرفس"}
</script>
</head>
<body>

<header class="topbar"><div class="wrap">
  <a class="brand" href="./">
    <svg viewBox="0 0 32 32" aria-hidden="true">
      <circle cx="16" cy="16" r="12.5" fill="none" stroke="#2FE3A4" stroke-width="1.6" opacity=".55"/>
      <circle cx="16" cy="16" r="6.5" fill="none" stroke="#2FE3A4" stroke-width="1.2" opacity=".35"/>
      <circle cx="16" cy="16" r="2.6" fill="#2FE3A4"/>
      <path d="M16 0v8M16 24v8M0 16h8M24 16h8" stroke="#2FE3A4" stroke-width="1.6"/>
    </svg>
    <span>قناص الدروب سيرفيس<small data-stale="رادار الفرص">${esc(CHIP_TEXT)}</small></span>
  </a>
  <span class="spacer"></span>
  <span class="stamp" data-observed="${esc(LATEST)}" data-observed-label="${esc(STAMP)}"><span class="pulse"></span>آخر رصد ${STAMP}</span>
  <a class="navlink" href="#filters">الفلاتر</a>
  <a class="navlink" href="#method">المنهجية</a>
  <a class="navlink" href="#rules">القواعد</a>
</header>

<main class="wrap">
  <section class="hero">
    <div>
      <span class="eyebrow">${kpi.count} فرصة مرصودة من خمسات وفيفرر، في ${kpi.cats} فئة</span>
      <h1>اقتنص الخدمة قبل غيرك، <em>وبِعها باسمك</em></h1>
      <p class="lede" data-stale="${esc(LEDE_STALE)}">${esc(LEDE_TEXT)}</p>
      <div class="hero-notes">
        <span class="chipnote">المعيار الأساسي: <b>هامش بعد التكلفة</b></span>
        <span class="chipnote">لا سكرابينج ولا إعادة بيع بدون اتفاق</span>
        <span class="chipnote">أرقام المنصة موثقة بتاريخ الرصد</span>
      </div>
    </div>
    <div class="radar" aria-hidden="true">
      <svg viewBox="0 0 300 300">
        <defs>
          <linearGradient id="sw" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stop-color="#2FE3A4" stop-opacity=".45"/>
            <stop offset="100%" stop-color="#2FE3A4" stop-opacity="0"/>
          </linearGradient>
          <radialGradient id="glow"><stop offset="0%" stop-color="#2FE3A4" stop-opacity=".22"/><stop offset="100%" stop-color="#2FE3A4" stop-opacity="0"/></radialGradient>
        </defs>
        <circle cx="150" cy="150" r="130" fill="url(#glow)"/>
        <circle cx="150" cy="150" r="130" fill="none" stroke="#1D2A39"/>
        <circle cx="150" cy="150" r="97" fill="none" stroke="#1D2A39"/>
        <circle cx="150" cy="150" r="64" fill="none" stroke="#1D2A39"/>
        <circle cx="150" cy="150" r="31" fill="none" stroke="#1D2A39"/>
        <path d="M150 20v260M20 150h260" stroke="#16222F"/>
        <g class="sweep"><path d="M150 150 L150 20 A130 130 0 0 1 242 58 Z" fill="url(#sw)"/></g>
        <circle cx="196" cy="96" r="3.4" fill="#2FE3A4"><animate attributeName="opacity" values="1;.25;1" dur="2.6s" repeatCount="indefinite"/></circle>
        <circle cx="98" cy="182" r="3" fill="#FFB53D"><animate attributeName="opacity" values=".3;1;.3" dur="3.4s" repeatCount="indefinite"/></circle>
        <circle cx="212" cy="196" r="2.6" fill="#5AA9FF"><animate attributeName="opacity" values="1;.3;1" dur="4.1s" repeatCount="indefinite"/></circle>
        <circle cx="120" cy="86" r="2.4" fill="#FF6B57"><animate attributeName="opacity" values=".4;1;.4" dur="3s" repeatCount="indefinite"/></circle>
        <circle cx="150" cy="150" r="2.8" fill="#E8EFF7"/>
      </svg>
    </div>
  </section>

  <section class="kpis" aria-label="مؤشرات الدفعة">
    <div class="kpi"><div class="k">فرص معتمدة في الدفعة</div><div class="v">${kpi.count} <small>خدمة</small></div></div>
    <div class="kpi"><div class="k">متوسط الهامش</div><div class="v">${kpi.avgMargin}%</div></div>
    <div class="kpi"><div class="k">أعلى هامش في الدفعة</div><div class="v">${kpi.topMargin}%</div></div>
    <div class="kpi"><div class="k">أعلى درجة طلب</div><div class="v" dir="ltr">${kpi.topDemand}<small>/100</small></div></div>
  </section>

  <section class="filters" id="filters" aria-label="فلاتر البحث">
    <div class="searchrow">
      <div class="searchbox">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>
        <input id="q" type="search" placeholder="ابحث: شعار، ريلز، سلة، أتمتة، صوت… (اضغط / للتركيز)" autocomplete="off" aria-label="بحث في الفرص">
      </div>
      <button class="btn" id="advToggle" aria-pressed="false">فلاتر متقدمة</button>
      <button class="btn" id="favOnly" aria-pressed="false">المفضلة</button>
    </div>

    <div class="chiprow">
      <span class="lbl">السوق</span>
      <button class="chip" data-market="all" aria-pressed="true">الكل</button>
      <button class="chip" data-market="khamsat" aria-pressed="false">خمسات</button>
      <button class="chip" data-market="fiverr" aria-pressed="false">فيفرر</button>
      <span class="lbl" style="margin-inline-start:10px">النوع</span>
      <button class="chip" data-type="all" aria-pressed="true">كل الأنواع</button>
      <button class="chip" data-type="viral" aria-pressed="false">فيروسي</button>
      <button class="chip" data-type="value" aria-pressed="false">قيمة</button>
      <button class="chip" data-type="innovative" aria-pressed="false">مبتكر</button>
    </div>
    <div class="chiprow" id="catChips"></div>

    <div class="adv" id="adv">
      <div class="field">
        <label for="priceMax">أقصى سعر على المنصة</label>
        <div class="range"><input id="priceMax" type="range" min="5" max="400" step="5" value="400"><span class="val" id="priceVal">$400</span></div>
      </div>
      <div class="field">
        <label for="minDemand">أقل درجة طلب</label>
        <select id="minDemand"><option value="0">أي درجة</option><option value="50">50+</option><option value="65">65+</option><option value="75">75+</option><option value="85">85+</option></select>
      </div>
      <div class="field">
        <label for="minMargin">أقل هامش</label>
        <select id="minMargin"><option value="0">أي هامش</option><option value="50">50%+</option><option value="65">65%+</option><option value="75">75%+</option><option value="85">85%+</option></select>
      </div>
      <div class="field">
        <label for="maxDelivery">أقصى مدة تسليم</label>
        <select id="maxDelivery"><option value="99">أي مدة</option><option value="1">يوم واحد</option><option value="2">يومان</option><option value="3">3 أيام</option><option value="7">أسبوع</option></select>
      </div>
    </div>
  </section>

  <div class="toolbar">
    <span class="count" id="count"><b>${num(kpi.count)}</b> فرصة من ${num(kpi.count)}</span>
    <span class="count" style="color:var(--muted)">· متوسط هامش النتائج: <b id="stat-avg-margin">—</b></span>
    <span class="spacer"></span>
    <div class="seg" id="viewSeg" role="group" aria-label="طريقة العرض">
      <button data-view="grid" aria-pressed="true">شبكة</button>
      <button data-view="list" aria-pressed="false">قائمة</button>
    </div>
    <div class="selectwrap">
      <select id="sort" aria-label="ترتيب النتائج">
        <option value="score">الترتيب: درجة الطلب</option>
        <option value="margin">الترتيب: أعلى ربح بالريال</option>
        <option value="marginpct">الترتيب: أعلى نسبة هامش</option>
        <option value="price">الترتيب: أرخص تكلفة</option>
        <option value="reviews">الترتيب: أكثر تقييمات</option>
        <option value="newest">الترتيب: الأحدث رصدًا</option>
        <option value="demand30">الترتيب: أعلى طلب حقيقي (30 يومًا)</option>
      </select>
    </div>
    <button class="btn" id="export">تصدير CSV</button>
    <button class="btn ghost" id="reset">مسح الفلاتر</button>
  </div>

  <div class="grid" id="grid" aria-live="polite">${services.slice().sort((a, b) => b.demand - a.demand).map(cardHTML).join('')}</div>

  <div class="more" id="more" style="display:flex;flex-wrap:wrap;gap:10px;justify-content:center;margin:22px 0 8px">
    <button class="btn" id="loadMore" hidden>حمّل المزيد</button>
    <button class="btn ghost" id="showAll" hidden>عرض الكل</button>
  </div>

  <section class="block" id="method">
    <h2>كيف بنختار الفرصة</h2>
    <p class="sub">الاختيار مش ذوق شخصي. كل خدمة بتعدي على بوابات أولًا، وبعدين بتاخد درجة طلب محسوبة من أرقام المنصة نفسها، وسعر بيع مبني على أساس مكتوب. اللي مش بيعدّي البوابات مبيظهرش.</p>
    <div class="cols">
      <div class="panel">
        <h5>بوابات القبول</h5>
        <ul>
          <li>تقييم 4.5 أو أعلى، و5 تقييمات على الأقل (إلا لو فيه طلبات جارية تدل على طلب حقيقي).</li>
          <li>الخدمة قابلة للتسليم لعميل نهائي باسمك: تصميم، فيديو، متجر، أتمتة، صوت، محتوى، دراسة.</li>
          <li>مفيش مخالفة شرعية أو قانونية: لا محتوى محرّم، لا أدوات اختراق، لا زيادة متابعين، لا خدمات مالية مشبوهة.</li>
          <li>سعر المنصة يترك هامشًا معقولًا بعد الرسوم وتكلفة وقتك في التنسيق.</li>
        </ul>
      </div>
      <div class="panel">
        <h5>درجة الطلب (0–100)</h5>
        <ul>
          <li><b>40</b> عدد التقييمات (لوغاريتمي حتى 1000)</li>
          <li><b>20</b> التقييم نفسه فوق 4.2</li>
          <li><b>10</b> طلبات جارية وقت الرصد (أو طلبات منجزة على فيفرر)</li>
          <li><b>15</b> مستوى المقدم</li>
          <li><b>15</b> سرعة التسليم</li>
        </ul>
        <p style="margin-top:8px;font-size:12px;color:var(--muted)">الدرجة تقديرية ومحسوبة من بيانات المنصة، مش رقم تصنيف رسمي.</p>
      </div>
      <div class="panel">
        <h5>أساس سعر البيع</h5>
        <p>السعر المقترح = تكلفة الخدمة بالريال + رسوم تقديرية 6% + قيمة وقتك في التنسيق والمراجعة، ثم مقارنة بسعر السوق الخليجي لنفس الخدمة عند الوكالات والأفراد.</p>
        <p style="margin-top:8px;color:var(--amber)">السعر المقترح تقدير اجتهادي، مش رقم موثق من مصدر سوقي. الحاسبة في كل بطاقة تخليك تغيّره وتشوف هامشك فورًا.</p>
      </div>
      <div class="panel">
        <h5>الصور: من أين جاءت</h5>
        <p>كل صورة في الصفحة هي <b>صورة الخدمة نفسها</b> من صفحة مقدمها على خمسات أو فيفرر، منزّلة عند الرصد ومحفوظة محليًا حتى لا تختفي لو غيّرها صاحبها. الصورة مرتبطة دائمًا برابط الخدمة الأصلي، والعلامات التجارية والتصاميم ملك أصحابها.</p>
        <p style="margin-top:8px">لا نستخدم صور البائعين الشخصية، ولا نعيد نشر التصميم كأنه عملنا. الصورة وظيفتها التعريف بالخدمة وربطها بصفحتها.</p>
        <p style="margin-top:8px"><b>صور بديلة:</b> لو صورة الخدمة الأصلية مش مناسبة للعرض (لبس غير محتشم أو صورة فيها عُرى أو جسم مكشوف — راجل كان أو ست)، بنستبدلها بصورة من تصميمنا عليها شارة «صورة بديلة» — الخدمة تفضل موجودة بمعلوماتها ورابطها، والصورة الأصلية مش بتتنشر. الاستثناء الوحيد: لو الصورة نفسها هى الخدمة ومينفعش تتشرح من غيرها.</p>
      </div>
    </div>
  </section>

  <section class="block" id="rules">
    <h2>القواعد: إزاي تبيع بدون ما تخالف شروط المنصات</h2>
    <p class="sub">القراءة دي من شروط استخدام المنصتين نفسها (آخر تحديث: ديسمبر 2026 لفيفرر). الملخص هنا للاسترشاد، والنص الرسمي هو المرجع.</p>
    <div class="cols">
      <div class="panel">
        <h5>فيفرر</h5>
        <ul>
          <li>المشتري يحصل على كل حقوق الملكية الفكرية للعمل المسلَّم بعد الدفع، إلا لو البائع حدد غير ذلك في صفحته (بند Ownership).</li>
          <li>بعض الخدمات تطلب شراء «Commercial Use License» كإضافة مدفوعة — راجعها قبل ما تسلّم لعميل تجاري.</li>
          <li>الوصول الآلي للموقع مسموح فقط عبر تكاملات معتمدة من فيفرر، وغير ذلك يخضع لقيود بند Proprietary Restrictions.</li>
          <li>ممنوع طلب التواصل أو تبادل بيانات الاتصال خارج المنصة للالتفاف على نظامها.</li>
        </ul>
        <p style="margin-top:8px;font-size:12px;color:var(--muted)">المصدر: fiverr.com/terms_of_service</p>
      </div>
      <div class="panel">
        <h5>خمسات</h5>
        <ul>
          <li>عمولة الموقع 20% من أرباح البائع، والخدمة والوصف ونماذج الأعمال لازم تكون من إبداع البائع.</li>
          <li>طلب التواصل الخارجي أو الموافقة عليه مخالف للشروط ويؤدي لتقييد الحساب.</li>
          <li>ممنوع الخدمات اللي تنتهك حقوق الملكية أو شروط المواقع الأخرى أو تعاليم الإسلام.</li>
          <li>الدفع لازم يكون داخل المنصة، والضمان 14 يومًا بعد الاستلام.</li>
        </ul>
        <p style="margin-top:8px;font-size:12px;color:var(--muted)">المصدر: khamsat.com/terms</p>
      </div>
      <div class="panel">
        <h5>النموذج اللي بنشتغل بيه</h5>
        <ol style="padding-inline-start:18px;margin:0;color:var(--ink2);font-size:13.5px">
          <li>تشتري الخدمة على المنصة بحسابك لكل عميل — مفيش إعادة بيع قيج بدون علم صاحبه.</li>
          <li>تشتري إضافات الحقوق وعدم النشر لما تكون متاحة.</li>
          <li>تسلّم للعميل باسمك وأنت المسؤول عن الجودة والتعديلات.</li>
          <li>مفيش سكرابينج: الرصد بيتم بقراءة صفحات محدودة يدويًا وبتسجيل رابط كل خدمة وتاريخ الرصد.</li>
        </ol>
      </div>
    </div>
    <div class="note" style="margin-top:16px">لو حسّيت إن خدمة معينة على المنصة بتبيع عمل غيرها أو بتخالف الشروط، بلّغ عنها ولا تبني عليها. السمعة أهم من صفقة واحدة.</div>
    <p class="sub" style="margin:14px 0 0;font-size:13px">الملكية والإسناد: كل صورة هنا هي صورة الخدمة نفسها من صفحة مقدمها على خمسات أو فيفرر، محفوظة بتاريخ الرصد ومرتبطة برابطها الأصلي. الصور والعلامات التجارية ملك أصحابها، وتُعرض للتعريف بالخدمة فقط. أي طلب لصاحب الحق في إزالة صورة أو بيانات يُنفَّذ فورًا.</p>
  </section>

  <section class="block" id="excluded">
    <h2>استبعدناها وليه</h2>
    <p class="sub">الفئات اللي فوق مش كل السوق. رصدنا خدمات وقررنا مننشرش منها، وكل قرار مسجّل بسببه وبالأساس اللي بنى عليه: فلتر الحلال، الغش الأكاديمي، شروط المنصات، وإرشادات جوجل.</p>
    <p class="sub" style="font-size:14px"><b>${num(EXCLUSIONS.filter(e => e.status !== 'deferred').length)}</b> مستبعدة · <b>${num(EXCLUSIONS.filter(e => e.status === 'deferred').length)}</b> مؤجّلة (تحت المراجعة، مش حكم نهائي) · <a href="excluded/"><b>السجل الكامل بأسبابه وأساس كل قرار</b></a></p>
    <ul style="margin:6px 0 0;padding-inline-start:18px">
      ${EXCLUSIONS.slice(-3).reverse().map(e => `<li>${esc(e.scope)} — <span class="muted">${esc((e.reason || '').split('.').slice(0, 1).join('.'))}</span></li>`).join('\n      ')}
    </ul>
  </section>

  <section class="block" id="prices">
    <h2>تحقق الأسعار اليومي</h2>
    <p class="sub">كل دورة بتمر على صفحات الخدمات القديمة وتقارن سعرها الحالي بسعر الرصد. اللي يتغيّر بياخد شارة «سعر محدّث» وتاريخ التغيير، والوصف والتحليل بيفضلوا زي ما هما.</p>
    <div class="cols">
      <div class="panel">
        <h5>حالة آخر تحقق</h5>
        <p>آخر تحقق: <b>${CHECKED_STAMP}</b><br>خدمات خُدت أسعارها: <b>${CHECKED_COUNT}</b> · تغيّرات: <b>${PRICE_HISTORY.length}</b>${SKIPPED_NOTE}</p>
      </div>
      <div class="panel">
        <h5>سجل التغيّرات</h5>
        ${PRICE_HISTORY.length ? `<table class="tb"><tr><th>الخدمة</th><th>من</th><th>إلى</th><th>التاريخ</th></tr>${PRICE_HISTORY.slice(-8).reverse().map(h => `<tr><td>${esc(h.id)}</td><td class="num">$${num(h.from)}</td><td class="num">$${num(h.to)}</td><td>${esc(fmtStamp(h.at))}</td></tr>`).join('')}</table>` : '<p>مفيش أي تغيّر في الأسعار المرصودة حتى آخر تحقق. لو ظهر تغيّر، هيتسجل هنا بتاريخه.</p>'}
      </div>
      <div class="panel">
        <h5>ليه الخطوة دي موجودة</h5>
        <p>سعر الخدمة على المنصة بيتغيّر من غير إعلان، والاعتماد على رقم قديم بيخلي الهامش اللي حسبته غلط. التحقق اليومي بيحافظ على دقة الأرقام من غير ما نعيد كتابة المحتوى كل مرة.</p>
      </div>
    </div>
  </section>

  <section class="block" id="log">
    <h2>سجل الرصد</h2>
    <p class="sub" data-stale="${esc(SUB_STALE)}">${esc(SUB_TEXT)}</p>
    <table class="log">
      <thead><tr><th>التاريخ</th><th>المنصات</th><th>مرشحون مرصودون</th><th>فرص معتمدة</th><th>ملاحظة</th></tr></thead>
      <tbody>
        ${LOG.slice().reverse().map(r => `<tr><td>${r.date} · ${r.time}</td><td>${r.platforms}</td><td>${r.candidates}</td><td>${r.approved}</td><td>${r.note}</td></tr>`).join('\n        ')}
      </tbody>
    </table>
  </section>
</main>

<nav class="wrap" id="pages" aria-label="صفحات الفئات">
  <h2 style="margin-top:38px">صفحات الفئات</h2>
  <p class="muted" style="margin:0 0 14px">كل فئة لها صفحة ثابتة بفرصها الشغالة وأسعارها وهامشها — تقدر تفتحها وتشاركها، وكل فرصة لها صفحة بتفاصيلها ومصدرها. <a href="offer/"><b>الفهرس الكامل لكل الفرص (${services.length})</b></a></p>
  <ul style="columns:2;column-gap:26px;margin:0 0 34px;padding-inline-start:18px">
    ${catLinks.map(c => `<li style="margin:0 0 7px"><a href="cat/${c.key}/">${c.label}</a> <span class="muted">(${c.n})</span></li>`).join('')}
  </ul>
</nav>

<footer><div class="wrap">
  <span>قناص الدروب سيرفيس — رادار فرص الخدمات المصغرة. البيانات والأسعار من صفحات المنصات وقت الرصد وتتغير.<br>
  الصور والمعلومات مأخوذة من صفحات مقدمي الخدمة على خمسات وفيفرر بتاريخ الرصد (17 ديسمبر 2026)، والعلامات التجارية والصور ملك أصحابها وتُعرض هنا للتعريف بالخدمة وربطها بصفحتها الأصلية فقط.</span>
  <span>آخر تحديث: ${STAMP} · <a href="#method" style="color:var(--radar)">المنهجية</a></span>
</div></footer>

<div class="scrim" id="scrim"></div>
<aside class="drawer" id="drawer" role="dialog" aria-modal="true" aria-label="تفاصيل الفرصة" inert aria-hidden="true">
  <div class="dhead"><span class="t" id="dtitle">تفاصيل الفرصة</span><button class="dclose" id="dclose" aria-label="إغلاق">✕</button></div>
  <div class="dbody" id="dbody"></div>
</aside>

<script id="data" type="application/json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>
<script>
// Keeps the "daily" claim honest without a cron: when the last observation is more than 48
// hours old at the moment a reader opens the page, the daily wording goes and the date
// stays. The static text is the build's answer; this is the one that can age.
(function () {
  var stamp = document.querySelector('.stamp[data-observed]');
  if (!stamp) return;
  var seen = Date.parse(stamp.getAttribute('data-observed'));
  if (!isFinite(seen) || Date.now() - seen <= 48 * 60 * 60 * 1000) return;
  var nodes = document.querySelectorAll('[data-stale]');
  for (var i = 0; i < nodes.length; i++) {
    var el = nodes[i], text = el.getAttribute('data-stale');
    if (el.tagName === 'META') el.setAttribute('content', text);
    else el.textContent = text;
  }
})();
</script>
<script src="assets/app.js?v=${ver['assets/app.js']}" defer></script>
</body>
</html>`;

await fs.writeFile('index.html', html);
console.log('built index.html', kpi, 'services', services.length);

// Every build ends by asking whether the site on disk agrees with the day it was built
// for. A guard that only runs when someone remembers is not a guard.
const guard = spawnSync(process.execPath, ['scripts/check-observed.mjs', DAY], { stdio: 'inherit' });
if (guard.status !== 0) process.exit(guard.status || 1);
// sitemap.xml + robots.txt from the pages that actually exist, every build
await buildPages();
await buildSeo({ today: process.env.BUILD_DAY || undefined });
