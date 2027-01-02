// صفحات ثابتة للفئات والفرص، مبنية من نفس الداتا اللي الصفحة الرئيسية بتستخدمها.
// القاعدة الحاكمة: الصفحات تزيد ومتقصّش. أي فرصة اختفت من البايبلاين بتفضل صفحتها
// موجودة بحالة «اتقفلت» مع تاريخ آخر رصد ولينكات لفرص شغالة في نفس الفئة.
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://nxeg.github.io/qannas-dropservice/';
const REGISTRY = path.join(ROOT, 'data', 'pages-registry.json');

const esc = s => String(s == null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const num = n => Number(n || 0).toLocaleString('en-US');
const money = n => `${num(Math.round(Number(n) || 0))} ريال`;
const pct = n => `${(Number(n) || 0).toFixed(1)}%`;
const PLAT = { khamsat: 'خمسات', fiverr: 'فيفرر' };
const plat = s => PLAT[s] || s;
const arDate = d => {
  const m = String(d || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return String(d || '');
  const months = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  return `${Number(m[3])} ${months[Number(m[2]) - 1]} ${m[1]}`;
};

const clause = (t, n = 80) => {
  const c = String(t || '').split(/[.،؛:|]/)[0].replace(/\s+/g, ' ').trim();
  return c.length > n ? c.slice(0, n).replace(/\s+\S*$/, '') : c;
};
const clip = (t, min = 90, max = 165) => {
  let x = String(t).replace(/\s+/g, ' ').trim();
  if (x.length > max) x = x.slice(0, max).replace(/\s+\S*$/, '');
  return x;
};
// عنوان الفرصة: النص المكتوب للإيد هو الأساس. اللاحقة (الفئة أو المنصة) تُضاف
// فقط لو فيه مساحة تحت ٧٠ حرف، ولو النص مش بيذكرها أصلاً — عشان مفيش «ترجمة … — ترجمة».
const offerTitle = (s) => {
  const t = String(s.titleAr || '').trim();
  const platName = plat(s.market);
  const labelWords = s.catLabel.split(' ').filter(w => w.length > 3);
  const mentionsLabel = t.includes(s.catLabel) || labelWords.some(w => t.includes(w));
  const mentionsPlat = t.includes(platName);
  // العنوان المكتوب للإيد هو العنوان. اللاحقة تُستخدم فقط لو العنوان قصير جداً
  // (< ٣٠ حرفاً) فمحتاج سياق، ووقتها لازم تكون الفئة أو المنصة مش مذكورة فيه.
  if (t.length >= 30) return t;
  const cands = [];
  if (!mentionsLabel && `${t} — ${s.catLabel}`.length <= 70) cands.push(`${t} — ${s.catLabel}`);
  if (!mentionsPlat && `${t} على ${platName}`.length <= 70) cands.push(`${t} على ${platName}`);
  if (!mentionsLabel && `${s.catLabel}: ${t}`.length <= 70) cands.push(`${s.catLabel}: ${t}`);
  if (!cands.length) return t;
  return pick(cands, s.id);
};
const OFFER_DESC_SHAPES = [
  (s) => clause(s.whyShort || s.why, 150),
  (s) => clause(s.why, 150),
  (s) => clause(s.priceBasis, 150),
  (s) => `${s.titleAr} — ${clause(s.whyShort || s.why, 90)}`,
  (s) => `${clause(s.videoIdea, 110)} (${s.titleAr})`,
  (s) => `${clause(s.whyShort || s.why, 95)} · تسليم ${s.delivery || 'حسب الصفحة'} · ${s.rating} من ${s.reviews} تقييماً`,
  (s) => `${s.titleAr}: ${clause(s.priceBasis, 95)}`,
  (s) => `${clause(s.priceBasis, 60)} · ${clause(s.whyShort || s.why, 60)}`,
];
const CAT_TITLE_SHAPES = [
  (l, c) => `${l}: ${clause(c, 46)}`,
  (l, c) => `${clause(c, 50)} — ${l}`,
  (l, c) => `${l} — ${clause(c, 48)}`,
  (l, c) => `${clause(c, 44)} في ${l}`,
];
const CAT_DESC_SHAPES = [
  (l, c, n, avg) => `${clause(c, 105)} — ${n} فرصة شغالة الآن بمتوسط هامش ${avg}.`,
  (l, c, n, avg) => `${n} فرصة في ${l}، متوسط الهامش المتوقع ${avg}. ${clause(c, 80)}`,
  (l, c, n, avg) => `${clause(c, 100)} الفرص المعروضة الآن: ${n}، بمتوسط هامش ${avg}.`,
  (l, c, n, avg) => `أسعار وهامش ${n} فرصة في ${l} (متوسط ${avg}). ${clause(c, 78)}`,
];
const pick = (arr, key) => arr[[...String(key)].reduce((a, ch) => a + ch.charCodeAt(0), 0) % arr.length];


function head({ title, desc, canonical, rel, ogImage, jsonld }) {
  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta name="theme-color" content="#070A0F">
<link rel="canonical" href="${canonical}">
<meta property="og:type" content="article">
<meta property="og:locale" content="ar_AR">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
${ogImage ? `<meta property="og:image" content="${esc(ogImage)}">` : ''}
<link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'><circle cx='16' cy='16' r='13' fill='none' stroke='%232FE3A4' stroke-width='2'/><circle cx='16' cy='16' r='4' fill='%232FE3A4'/></svg>">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@300;400;500;600;700&family=IBM+Plex+Mono:wght@400;500;600&display=swap" rel="stylesheet">
<link rel="stylesheet" href="${rel}assets/style.css?v=${CSSVER}">
<script type="application/ld+json">
${JSON.stringify(jsonld)}
</script>
</head>
<body>
<header class="topbar"><div class="wrap">
  <a class="brand" href="${rel}">
    <svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="12.5" fill="none" stroke="#2FE3A4" stroke-width="1.6" opacity=".55"/><circle cx="16" cy="16" r="6.5" fill="none" stroke="#2FE3A4" stroke-width="1.2" opacity=".35"/><circle cx="16" cy="16" r="2.6" fill="#2FE3A4"/><path d="M16 0v8M16 24v8M0 16h8M24 16h8" stroke="#2FE3A4" stroke-width="1.6"/></svg>
    <span>قناص الدروب سيرفيس<small>رادار الفرص — تحديث يومي</small></span>
  </a>
  <span class="spacer"></span>
  <a class="navlink" href="${rel}">الرئيسية</a>
  <a class="navlink" href="${rel}#pages">كل الفئات</a>
</div></header>
<main class="wrap">`;
}

const footer = rel => `
</main>
<footer><div class="wrap">
  <span>قناص الدروب سيرفيس — رادار فرص الخدمات المصغرة. البيانات والأسعار من صفحات المنصات وقت الرصد وتتغير.<br>
  الصور والمعلومات مأخوذة من صفحات مقدمي الخدمة على خمسات وفيفرر، والعلامات التجارية والصور ملك أصحابها وتُعرض هنا للتعريف بالخدمة وربطها بصفحتها الأصلية فقط.</span>
  <span>آخر تحديث: ${STAMP} · <a href="${rel}" style="color:var(--radar)">الرئيسية</a> · <a href="${rel}offer/" style="color:var(--radar)">كل الفرص</a> · <a href="${rel}#pages">كل الفئات</a> · <a href="${rel}excluded/" style="color:var(--radar)">المستبعدات وأسبابها</a></span>
</div></footer>
</body>
</html>
`;

let CSSVER = '';
let STAMP = '';

function offerCard(s, rel) {
  return `<article class="card">
  <div class="thumb">
    <img src="${rel}${esc(s.img)}" alt="${esc(s.titleAr)}" loading="lazy" decoding="async" width="${s.imgW || 800}" height="${s.imgH || 500}">
    <div class="veil"></div>
    <div class="badges">
      <span class="badge mk ${esc(s.market)}">${esc(plat(s.market))}</span>
      <span class="badge">${esc(s.catLabel)}</span>
    </div>
  </div>
  <div class="body">
    <h3><a href="${rel}offer/${esc(s.id)}/">${esc(s.titleAr)}</a></h3>
    <p class="whyline">${esc(s.whyShort || s.why)}</p>
    <div class="money">
      <div><span class="k">التكلفة</span><span class="v cost">${money(s.costSAR)}</span></div>
      <div><span class="k">سعر البيع</span><span class="v">${money(s.resaleSAR)}</span></div>
      <div><span class="k">الهامش</span><span class="v good">${pct(s.marginPct)}</span></div>
    </div>
  </div>
  <div class="foot"><a class="btn primary" href="${rel}offer/${esc(s.id)}/">تفاصيل الفرصة</a></div>
</article>`;
}

const seenDesc = new Set();
function offerPage(s, rec, live, related) {
  const rel = '../../';
  const url = `${SITE}offer/${s.id}/`;
  const title = offerTitle(s);
  let desc = clip(pick(OFFER_DESC_SHAPES, s.id + s.cat)(s), 90, 165);
  // الحشو بحقائق مش موجودة في النص أصلاً، وإلا الوصف بيقول نفس الجملة مرتين
  const extras = [
    `${s.catLabel} على ${plat(s.market)}`,
    `التكلفة ${money(s.costSAR)}`,
    `سعر البيع المقترح ${money(s.resaleSAR)}`,
    `تسليم ${s.delivery || 'حسب الصفحة'}`,
    `${s.rating} من ${s.reviews} تقييماً`,
  ];
  if (desc.length < 90) {
    // حشو واحد مختار بالهاش؛ ولو لسه قصير جداً نضيف تاني مختلف عنه
    const seed = [...String(s.id)].reduce((a, ch) => a + ch.charCodeAt(0), 0);
    for (const k of [0, 1]) {
      if (desc.length >= (k === 0 ? 90 : 70)) break;
      const e = extras[(seed + k) % extras.length];
      if (!desc.includes(e)) desc = clip(`${desc} · ${e}`, 70, 165);
    }
  }
  if (!/[.!؟]$/.test(desc)) desc = `${desc}.`;
  if (seenDesc.has(desc)) desc = `${desc} (${s.seller || s.id})`;
  seenDesc.add(desc);
  const risks = Array.isArray(s.risks) ? s.risks : [];
  const jsonld = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Service',
        name: s.titleAr,
        description: String(s.desc || s.why).slice(0, 400),
        serviceType: s.catLabel,
        url,
        offers: {
          '@type': 'Offer',
          price: Number(s.resaleSAR) || 0,
          priceCurrency: 'SAR',
          availability: live ? 'https://schema.org/InStock' : 'https://schema.org/Discontinued',
          url,
        },
        provider: { '@type': 'Organization', name: `مقدّم الخدمة على ${plat(s.market)}` },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'الرئيسية', item: SITE },
          { '@type': 'ListItem', position: 2, name: s.catLabel, item: `${SITE}cat/${s.cat}/` },
          { '@type': 'ListItem', position: 3, name: s.titleAr, item: url },
        ],
      },
    ],
  };
  const banner = live ? '' : `<div class="hero-notes"><span class="chipnote" style="border-color:#b4751f;color:#f0b45e"><b>الفرصة اتقفلت</b> — آخر رصد ${esc(arDate(rec.lastSeen))}. الصفحة باقية كسجل، والأرقام دي وقت ما كانت الفرصة شغالة.</span></div>`;
  const relatedHTML = (related || []).map(r => `<li><a href="${rel}offer/${esc(r.id)}/">${esc(r.titleAr)}</a> <span class="muted">(${esc(plat(r.market))} · ${money(r.resaleSAR)} · هامش ${pct(r.marginPct)})</span></li>`).join('');
  return head({ title, desc, canonical: url, rel, ogImage: `${SITE}${s.img}`, jsonld }) + `
  <p class="muted" style="margin:18px 0 6px"><a href="${rel}">الرئيسية</a> › <a href="${rel}cat/${esc(s.cat)}/">${esc(s.catLabel)}</a> › ${esc(s.titleAr)}</p>
  ${banner}
  <h1>${esc(s.titleAr)}</h1>
  <div class="hero-notes">
    <span class="chipnote">المنصة: <b>${esc(plat(s.market))}</b></span>
    <span class="chipnote">السعر على المنصة: <b dir="ltr">${esc(String(s.priceUSD))}$</b></span>
    <span class="chipnote">التسليم: <b>${esc(s.delivery || '—')}</b></span>
    <span class="chipnote">التقييم: <b dir="ltr">${esc(String(s.rating))} (${esc(String(s.reviews))})</b></span>
    <span class="chipnote">آخر رصد: <b>${esc(arDate(rec.lastSeen))}</b></span>
  </div>
  <p><img src="${rel}${esc(s.img)}" alt="${esc(s.titleAr)}" width="${s.imgW || 800}" height="${s.imgH || 500}" style="max-width:100%;height:auto;border-radius:14px"></p>${s.imgNote ? `
  <p style="margin:-4px 0 14px;font-size:12.5px;color:#8fa6bd">صورة بديلة: الصورة الأصلية للإعلان استُبدلت بصورة من تصميمنا لاعتبارات المحتوى، والخدمة ومعلوماتها كما هي.</p>` : ''}
  <h2>وصف الخدمة كما كتبه المقدّم</h2>
  <p>${esc(String(s.desc || '').slice(0, 700))}</p>
  <h2>ليه الفرصة دي</h2>
  <p>${esc(s.why)}</p>
  <h2>الأرقام</h2>
  <div class="money">
    <div><span class="k">تكلفة الشراء</span><span class="v cost">${money(s.costSAR)}</span></div>
    <div><span class="k">سعر البيع المقترح</span><span class="v">${money(s.resaleSAR)}</span></div>
    <div><span class="k">الهامش</span><span class="v good">${money(s.marginSAR)} (${pct(s.marginPct)})</span></div>
  </div>
  <h2>أساس التسعير</h2>
  <p>${esc(s.priceBasis)}</p>
  <h2>فكرة فيديو للعرض</h2>
  <p>${esc(s.videoIdea)}</p>
  <h2>المخاطر</h2>
  <ul>${risks.map(r => `<li>${esc(r)}</li>`).join('')}</ul>
  <h2>المصدر</h2>
  <p>صفحة الخدمة على ${esc(plat(s.market))}: <a href="${esc(s.url)}" target="_blank" rel="noopener nofollow">افتح الصفحة الأصلية</a><br>
  <span class="muted">تاريخ الرصد: ${esc(arDate(rec.firstSeen))} · آخر رصد (شفناها في السوق): ${esc(arDate(rec.lastSeen))} · آخر تحقق من السعر: ${esc(arDate((s.lastCheck || '').slice(0, 10) || rec.lastSeen))} · مقدم الخدمة: ${esc(s.seller || '—')}</span></p>
  <h2>فرص قريبة في نفس الفئة</h2>
  <ul>${relatedHTML || `<li><a href="${rel}cat/${esc(s.cat)}/">كل فرص ${esc(s.catLabel)}</a></li>`}</ul>
  <p><a href="${rel}cat/${esc(s.cat)}/">كل فرص ${esc(s.catLabel)}</a></p>
` + footer(rel);
}

function catPage(cat, copyObj, liveList, closedList) {
  const copy = copyObj.desc;
  if (!copyObj.title || !copyObj.meta) throw new Error(`build-pages: category ${cat.key} needs a hand-written title and meta`);
  const rel = '../../';
  const url = `${SITE}cat/${cat.key}/`;
  const avgPct = liveList.length ? liveList.reduce((a, s2) => a + Number(s2.marginPct || 0), 0) / liveList.length : 0;
  const title = copyObj.title;
  const desc = copyObj.meta;
  const jsonld = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        name: title,
        description: copy.slice(0, 300),
        url,
        inLanguage: 'ar',
        mainEntity: {
          '@type': 'ItemList',
          numberOfItems: liveList.length,
          itemListElement: liveList.map((s, i) => ({ '@type': 'ListItem', position: i + 1, name: s.titleAr, url: `${SITE}offer/${s.id}/` })),
        },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'الرئيسية', item: SITE },
          { '@type': 'ListItem', position: 2, name: cat.label, item: url },
        ],
      },
    ],
  };
  const avg = liveList.length ? liveList.reduce((a, s) => a + Number(s.marginPct || 0), 0) / liveList.length : 0;
  return head({ title, desc, canonical: url, rel, ogImage: liveList[0] ? `${SITE}${liveList[0].img}` : '', jsonld }) + `
  <p class="muted" style="margin:18px 0 6px"><a href="${rel}">الرئيسية</a> › ${esc(cat.label)}</p>
  <h1>${esc(cat.label)}</h1>
  <p class="lede">${esc(copy)}</p>
  <div class="hero-notes">
    <span class="chipnote">فرص شغالة الآن: <b>${liveList.length}</b></span>
    <span class="chipnote">متوسط الهامش المتوقع: <b>${pct(avg)}</b></span>
    <span class="chipnote">آخر رصد: <b>${esc(arDate(STAMP))}</b></span>
  </div>
  <h2>الفرص الشغالة في ${esc(cat.label)}</h2>
  <section class="grid">${liveList.map(s => offerCard(s, rel)).join('\n')}</section>
  ${closedList.length ? `<h2>فرص كانت في الفئة واتقفلت</h2>
  <p class="muted">الصفحات دي باقية كسجل، ومش بنشيلها لما الفرصة تختفي من البايبلاين.</p>
  <ul>${closedList.map(r => `<li><a href="${rel}offer/${esc(r.id)}/">${esc(r.titleAr)}</a> <span class="muted">(آخر رصد ${esc(arDate(r.lastSeen))})</span></li>`).join('')}</ul>` : ''}
  <p><a href="${rel}offer/">كل الفرص (${liveList.length ? '' : ''}بالفهرس الكامل)</a> · <a href="${rel}#pages">كل الفئات</a> · <a href="${rel}">الرئيسية</a></p>
` + footer(rel);
}


function offerIndexPage(services, cats) {
  const rel = '../';
  const url = `${SITE}offer/`;
  const title = 'كل فرص الدروب سيرفيس في صفحة واحدة — أسعار البيع والهامش';
  const desc = `فهرس كامل لكل الفرص المرصودة (${services.length} فرصة) مرتبة بالفئات: التكلفة، سعر البيع المقترح، والهامش المتوقع لكل فرصة، مع رابط صفحتها.`;
  const byCat = new Map();
  for (const s of services) {
    if (!byCat.has(s.cat)) byCat.set(s.cat, []);
    byCat.get(s.cat).push(s);
  }
  const groups = [...byCat.entries()]
    .map(([key, list]) => ({ key, label: list[0].catLabel || key, list }))
    .sort((a, b) => b.list.length - a.list.length || a.label.localeCompare(b.label, 'ar'));
  const jsonld = {
    '@context': 'https://schema.org',
    '@graph': [{
      '@type': 'CollectionPage',
      name: title,
      description: desc,
      url,
      inLanguage: 'ar',
      mainEntity: {
        '@type': 'ItemList',
        numberOfItems: services.length,
        itemListElement: services.map((s, i) => ({ '@type': 'ListItem', position: i + 1, name: s.titleAr, url: `${SITE}offer/${s.id}/` })),
      },
    }, {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'الرئيسية', item: SITE },
        { '@type': 'ListItem', position: 2, name: 'كل الفرص', item: url },
      ],
    }],
  };
  return head({ title, desc, canonical: url, rel, ogImage: services[0] ? `${SITE}${services[0].img}` : '', jsonld }) + `
  <p class="muted" style="margin:18px 0 6px"><a href="${rel}">الرئيسية</a> › كل الفرص</p>
  <h1>كل الفرص (${services.length})</h1>
  <p class="lede">الفهرس الكامل لكل الفرص المرصودة، مرتبة بالفئة. كل فرصة لها صفحة فيها التسعير وأساسه والمخاطر والمصدر الأصلي. الأرقام المرصودة بتاريخ ${esc(arDate(STAMP))}.</p>
  <p class="muted">انتقل مباشرة: ${groups.map(g => `<a href="#c-${esc(g.key)}">${esc(g.label)}</a> <span class="muted">(${g.list.length})</span>`).join(' · ')}</p>
  ${groups.map(g => `
  <h2 id="c-${esc(g.key)}">${esc(g.label)} <span class="muted">(${g.list.length})</span></h2>
  <ul>
    ${g.list.sort((a, b) => b.marginPct - a.marginPct).map(s => `<li><a href="${esc(s.id)}/">${esc(s.titleAr)}</a> <span class="muted">— تكلفة ${money(s.costSAR)} · بيع ${money(s.resaleSAR)} · هامش ${pct(s.marginPct)}</span></li>`).join('\n    ')}
  </ul>`).join('\n')}
  <p><a href="${rel}#pages">كل الفئات</a> · <a href="${rel}">الرئيسية</a></p>
` + footer(rel);
}


function excludedPage(rows, dups = [], services = []) {
  const rel = '../';
  const url = `${SITE}excluded/`;
  const exc = rows.filter(r => r.status !== 'deferred');
  const def = rows.filter(r => r.status === 'deferred');
  const title = 'إيه اللي استبعدناه وليه — سجل قرارات قناص الدروب سيرفيس';
  const desc = `سجل كامل للخدمات والفئات اللي رصدناها واستبعدناها (${exc.length}) أو أجّلناها (${def.length})، وسبب كل قرار والأساس اللي بنى عليه: فلتر الحلال، الغش الأكاديمي، شروط المنصات، وإرشادات جوجل.`;
  const jsonld = {
    '@context': 'https://schema.org',
    '@graph': [{
      '@type': 'WebPage',
      name: title,
      description: desc,
      url,
      inLanguage: 'ar',
    }, {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'الرئيسية', item: SITE },
        { '@type': 'ListItem', position: 2, name: 'المستبعدات وأسبابها', item: url },
      ],
    }],
  };
  const byId = new Map(services.map(s => [s.id, s]));
  const cover = id => {
    const s = byId.get(id);
    const p = s ? (s.priceUSD ?? s.priceFrom) : null;
    return s ? `<b dir="ltr">${esc(id)}</b> · ${num(p)}$ · ${s.rating}★ (${num(s.reviews)})` : `<b dir="ltr">${esc(id)}</b>`;
  };
  const dupTable = list => `
    <input class="inp" id="dupq" placeholder="فلتر المكرر…" style="max-width:340px;margin:6px 0 12px">
    <table class="log" id="duptb">
      <thead><tr><th>التاريخ</th><th>اللي رصدناه</th><th>اللي عندنا بدالها</th><th>ليه اتعدّت مكررة</th></tr></thead>
      <tbody>
        ${list.slice().reverse().map(r => `<tr><td>${esc(r.date)}</td><td>${esc(r.scope)}<br><span class="muted">${esc(r.market || '')} · ${num(r.priceUSD)}$ · ${r.rating}★ (${num(r.reviews)})</span></td><td>${(r.covered || []).map(cover).join('<br>')}</td><td>${esc(r.why || '')}</td></tr>`).join('\n        ')}
      </tbody>
    </table>
    <script>(function(){var q=document.getElementById('dupq');if(!q)return;q.addEventListener('input',function(){var v=q.value.trim();document.querySelectorAll('#duptb tbody tr').forEach(function(tr){tr.hidden=!!v&&tr.textContent.indexOf(v)<0;});});})();</script>`;
  const table = list => `
    <table class="log">
      <thead><tr><th>التاريخ</th><th>النطاق</th><th>السبب</th><th>الأساس اللي بنى عليه القرار</th></tr></thead>
      <tbody>
        ${list.slice().reverse().map(r => `<tr><td>${esc(r.date)}</td><td>${esc(r.scope)}</td><td>${esc(r.reason)}</td><td>${esc(r.source || '')}</td></tr>`).join('\n        ')}
      </tbody>
    </table>`;
  return head({ title, desc, canonical: url, rel, ogImage: '', jsonld }) + `
  <p class="muted" style="margin:18px 0 6px"><a href="${rel}">الرئيسية</a> › المستبعدات وأسبابها</p>
  <h1>إيه اللي استبعدناه وليه</h1>
  <p class="lede">الفئات اللي فوق في الصفحة مش كل السوق. دي كل الخدمات والفئات اللي رصدناها وقررنا مننشرش منها، ومعاها السبب والأساس اللي بنى عليه القرار — عشان أي حد يقرا يعرف إن القرار واعي مش سهو. الخدمات دي مش متلينكة هنا عن قصد: بنشرح السبب من غير ما نبعت لها زيارة.</p>
  <div class="hero-notes">
    <span class="chipnote">مرفوضة نهائيًا: <b>${num(exc.length)}</b></span>
    <span class="chipnote">مكررة (عندنا أحسن منها): <b>${num(dups.length)}</b></span>
    <span class="chipnote">مؤجّلة (تحت المراجعة): <b>${num(def.length)}</b></span>
    <span class="chipnote">آخر تحديث للسجل: <b>${esc(rows.length ? rows[rows.length - 1].date : '')}</b></span>
  </div>

  <h2>مرفوضة</h2>
  <p class="sub">خدمات شوفناها وقررنا منبيعةهاش — السبب في العمود الأخير. دي اللي مجموعها ${num(exc.length)} (حلال + تجاري + جودة).</p>
  ${table(exc)}

  <h2>مكررة — عندنا أحسن منها</h2>
  <p class="sub">دي مش مرفوضة ودي مغطّاة: عندنا نفس الخدمة بالفعل في الصفحة. العمود التالت بيقول مين بيغطيها بكوده وسعره وتقييمه.</p>
  ${dups.length ? dupTable(dups) : '<p class="muted">مفيش مكرر مسجل لحد الآن.</p>'}

  <h2>مؤجّلة — مش حكم نهائي</h2>
  <p class="sub">خدمات الخدمة نفسها مش محل شك، لكن ظروف استخدامها مش واضحة كفاية. بنسيبها برة لحد ما يبان دليل واضح على إن الاستخدام التجاري هو الأغلب.</p>
  ${def.length ? table(def) : '<p class="muted">مفيش حاليًا.</p>'}

  <h2>الأساس اللي بنحكم بيه</h2>
  <ul>
    <li><b>فلتر الحلال</b> — مفيش وسطاء في ربا أو غرر أو غناء، حتى لو الهامش عالي.</li>
    <li><b>لا غش أكاديمي</b> — مفيش خدمة بتؤدي عن طالب عملًا يُقيَّم باسمه.</li>
    <li><b>شروط المنصات</b> — مفيش سكرابينج مخالف ولا إعادة بيع جيج من غير علم صاحبه؛ التعامل وايت ليبل بالاتفاق مع المقدم.</li>
    <li><b>إرشادات جوجل</b> — مفيش بيع روابط أو مخططات باكلينكات تضر موقع العميل.</li>
    <li><b>مسؤولية الرعاية</b> — مفيش وساطة في خدمة نفسية أو إكلينيكية.</li>
  </ul>
  <p><a href="${rel}offer/">كل الفرص</a> · <a href="${rel}#pages">كل الفئات</a> · <a href="${rel}">الرئيسية</a></p>
` + footer(rel);
}

export async function buildPages() {
  const html = await fs.readFile(path.join(ROOT, 'index.html'), 'utf8');
  const m = html.match(/<script id="data" type="application\/json">([\s\S]*?)<\/script>/);
  if (!m) throw new Error('build-pages: no data block in index.html');
  const data = JSON.parse(m[1]);
  const css = await fs.readFile(path.join(ROOT, 'assets/style.css'));
  CSSVER = crypto.createHash('sha1').update(css).digest('hex').slice(0, 8);
  STAMP = data.day;
  const copyAll = JSON.parse(await fs.readFile(path.join(ROOT, 'data/cat-copy.json'), 'utf8'));
  const today = new Date().toISOString().slice(0, 10);

  let reg = { offers: {}, cats: {} };
  try { reg = JSON.parse(await fs.readFile(REGISTRY, 'utf8')); } catch { /* first run */ }
  reg.offers = reg.offers || {};
  reg.cats = reg.cats || {};

  // اللي اتشاف فعلًا في رصد النهاردة: من ملفات الحصاد الخام بتاعة نفس اليوم
  // (بطاقات الفئات + أحدث الخدمات). اللي مش موجود فيها مايتكتبش عليه «آخر رصد: النهاردة».
  const seenToday = new Set();
  try {
    const raws = (await fs.readdir('data/raw')).filter(n => n.startsWith(today) && n.endsWith('.json'));
    for (const f of raws) {
      const j = JSON.parse(await fs.readFile(`data/raw/${f}`, 'utf8'));
      for (const x of (j.cards || j.services || [])) {
        if (x && x.url) seenToday.add(String(x.url).split('?')[0]);
      }
    }
  } catch { /* مفيش حصاد لليوم */ }

  const liveIds = new Set(data.services.map(s => s.id));
  for (const s of data.services) {
    const prev = reg.offers[s.id] || {};
    reg.offers[s.id] = {
      id: s.id,
      firstSeen: prev.firstSeen || today,
      lastSeen: seenToday.has(String(s.url).split('?')[0]) ? today : (prev.lastSeen || (s.lastCheck || s.capturedAt || today).slice(0, 10)),
      status: 'live',
      snapshot: s,
    };
  }
  for (const [id, rec] of Object.entries(reg.offers)) {
    if (!liveIds.has(id)) {
      rec.status = 'closed';
      // keep the last day it was actually live, and the snapshot we published
    }
  }
  reg.updatedAt = new Date().toISOString();
  reg.day = data.day;

  const byCat = new Map();
  for (const s of data.services) {
    if (!byCat.has(s.cat)) byCat.set(s.cat, []);
    byCat.get(s.cat).push(s);
  }
  const closedByCat = new Map();
  for (const rec of Object.values(reg.offers)) {
    if (rec.status !== 'closed') continue;
    const c = (rec.snapshot || {}).cat;
    if (!c) continue;
    if (!closedByCat.has(c)) closedByCat.set(c, []);
    closedByCat.get(c).push(rec);
  }

  // offer pages
  let written = 0, closedWritten = 0;
  for (const rec of Object.values(reg.offers)) {
    const s = rec.snapshot;
    if (!s) continue;
    const live = rec.status === 'live';
    const sameCat = (byCat.get(s.cat) || []).filter(x => x.id !== s.id);
    const others = data.services.filter(x => x.id !== s.id && x.cat !== s.cat)
      .sort((a, b) => (b.marginPct - a.marginPct));
    const pool = [...sameCat, ...others].slice(0, 2);
    const related = pool.map(x => ({ id: x.id, titleAr: x.titleAr, market: x.market, resaleSAR: x.resaleSAR, marginPct: x.marginPct }));
    delete s._related;
    const dir = path.join(ROOT, 'offer', s.id);
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(path.join(dir, 'index.html'), offerPage(s, rec, live, related));
    written++;
    if (!live) closedWritten++;
  }

  // category pages
  const cats = data.cats.filter(c => byCat.has(c.key) || closedByCat.has(c.key));
  let catWritten = 0;
  for (let i = 0; i < cats.length; i++) {
    const cat = cats[i];
    const copy = copyAll[cat.key];
    if (!copy) { console.error('build-pages: no category copy for', cat.key); continue; }
    const dir = path.join(ROOT, 'cat', cat.key);
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(path.join(dir, 'index.html'),
      catPage(cat, copy, byCat.get(cat.key) || [], closedByCat.get(cat.key) || []));
    catWritten++;
  }

  // فهرس كل العروض: يجعل أي فرصة على عمق نقرتين من الجذر
  // سجل الاستبعاد كصفحة مستقلة
  let EXCLUSIONS = [];
  try { EXCLUSIONS = JSON.parse(await fs.readFile(path.join(ROOT, 'data', 'exclusions.json'), 'utf8')); } catch { /* لا يوجد سجل */ }
  let DUPS = { rows: [] };
  try { DUPS = JSON.parse(await fs.readFile(path.join(ROOT, 'data', 'duplicates.json'), 'utf8')); } catch { /* مفيش سجل مكرر */ }
  const exDir = path.join(ROOT, 'excluded');
  await fs.mkdir(exDir, { recursive: true });
  await fs.writeFile(path.join(exDir, 'index.html'), excludedPage(EXCLUSIONS, DUPS.rows || [], data.services));

  const idxDir = path.join(ROOT, 'offer');
  await fs.mkdir(idxDir, { recursive: true });
  await fs.writeFile(path.join(idxDir, 'index.html'), offerIndexPage(data.services, cats));

  await fs.writeFile(REGISTRY, JSON.stringify(reg, null, 1));
  console.log(`pages: ${written} offer (${closedWritten} closed) + ${catWritten} category + 1 index`);
  return { offers: written, closed: closedWritten, cats: catWritten, index: 1 };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await buildPages();
}
