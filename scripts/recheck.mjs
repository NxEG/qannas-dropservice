// تحقق أسعار يومي: يقارن سعر كل خدمة قديمة بسعرها الحالي ويعلّم المتغيّر (بدون لمس الوصف)
import fs from 'node:fs/promises';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const DELAY = Number(process.env.DELAY || 900);
const sleep = ms => new Promise(r => setTimeout(r, ms));

const catalog = JSON.parse(await fs.readFile('data/catalog.json', 'utf8'));
let history = [];
try { history = JSON.parse(await fs.readFile('data/price-history.json', 'utf8')); } catch {}

const now = new Date().toISOString();
const changes = [];
let checked = 0, skipped = 0, failed = 0, unavailable = 0;

// شريحة اختيارية: SLICE=0:70 عشان الدورة تخلص في وقت معقول بمعدل طلبات بطيء
// مؤشر داير: كل دورة 24 خدمة بس (بعد حجب 29 ديسمبر) — بدل 135 طلب ورا بعض
const CURSOR_FILE = 'data/recheck-cursor.json';
const SIZE = Number(process.env.SIZE || 24); // 24 في الدورة ⇒ لفّة كاملة كل ~6 دورات (12 يوم)
let slFrom, slTo;
if (process.env.SLICE) {
  [slFrom, slTo] = process.env.SLICE.split(':').map(x => Number(x));
} else {
  let start = 0;
  try { start = JSON.parse(await fs.readFile(CURSOR_FILE, 'utf8')).start || 0; } catch { /* أول مرة */ }
  const total = catalog.services.length;
  start = total ? start % total : 0;
  slFrom = start; slTo = start + SIZE;
  await fs.writeFile(CURSOR_FILE, JSON.stringify({ start: slTo % (total || 1), size: SIZE, total, at: new Date().toISOString() }, null, 1));
  console.log(`cursor: ${slFrom}..${slTo} من ${total}`);
}
const slice = Number.isFinite(slFrom) ? catalog.services.slice(slFrom, slTo || undefined) : catalog.services;
console.log('slice', slice.length, 'of', catalog.services.length);
for (const s of slice) {
  if (s.market !== 'khamsat') { skipped++; continue; }
  try {
    const res = await fetch(s.url, { headers: { 'user-agent': UA, 'accept-language': 'ar' } });
    if (res.status !== 200) { failed++; s.lastCheck = now; s.lastCheckStatus = res.status; await sleep(DELAY); continue; }
    const html = await res.text();
    const price = Number((html.match(/property="product:price:amount" content="([\d.]+)"/) || [])[1] || 0);
    const reviews = Number(((html.match(/rating-count">\((\d+)\)/) || [])[1] || 0));
    const rating = Number(((html.match(/class="service-rating"[\s\S]{0,300}?<b class="num">([\d.]+)</) || [])[1] || 0));
    // الطلب الحقيقي: كم تقييمًا خلال آخر 30 يومًا في التقييمات المعروضة
    const rvIdx = html.indexOf('reviews-body');
    if (rvIdx > 0) {
      const seg = html.slice(rvIdx, rvIdx + 9000);
      const dates = [...seg.matchAll(/منذ\s*([^<]{1,25})/g)].map(m => m[1].trim());
      const toDays = t => {
        if (/يومين/.test(t)) return 2;
        if (/أسبوعين/.test(t)) return 14;
        if (/شهرين/.test(t)) return 60;
        const n = Number((t.match(/(\d+)/) || [])[1] || 0);
        if (/يوم/.test(t)) return n || 1;
        if (/أسبوع/.test(t)) return (n || 1) * 7;
        if (/أشهر/.test(t)) return (n || 1) * 30;
        if (/شهر/.test(t)) return 30;
        if (/سنة|سنوات/.test(t)) return 365;
        return 999;
      };
      s.recentSeen = dates.length;
      s.recent30 = dates.filter(d => toDays(d) <= 30).length;
      s.recentAt = now;
    }
    s.lastCheck = now;
    s.lastCheckStatus = 200;
    checked++;
    if (price > 0 && Math.round(price) !== Math.round(s.priceFrom)) {
      history.push({ at: now, id: s.id, from: s.priceFrom, to: price });
      changes.push({ id: s.id, from: s.priceFrom, to: price });
      s.pricePrev = s.priceFrom;
      s.priceFrom = price;
      s.priceChangedAt = now;
    }
    if (reviews && reviews !== s.reviews) { s.reviewsPrev = s.reviews; s.reviews = reviews; s.reviewsChangedAt = now; }
    if (rating && Math.abs(rating - s.rating) > 0.05) { s.rating = rating; s.ratingChangedAt = now; }
  } catch (e) {
    failed++;
    // الطلب الحقيقي: كم تقييمًا خلال آخر 30 يومًا في التقييمات المعروضة
    const rvIdx = html.indexOf('reviews-body');
    if (rvIdx > 0) {
      const seg = html.slice(rvIdx, rvIdx + 9000);
      const dates = [...seg.matchAll(/منذ\s*([^<]{1,25})/g)].map(m => m[1].trim());
      const toDays = t => {
        if (/يومين/.test(t)) return 2;
        if (/أسبوعين/.test(t)) return 14;
        if (/شهرين/.test(t)) return 60;
        const n = Number((t.match(/(\d+)/) || [])[1] || 0);
        if (/يوم/.test(t)) return n || 1;
        if (/أسبوع/.test(t)) return (n || 1) * 7;
        if (/أشهر/.test(t)) return (n || 1) * 30;
        if (/شهر/.test(t)) return 30;
        if (/سنة|سنوات/.test(t)) return 365;
        return 999;
      };
      s.recentSeen = dates.length;
      s.recent30 = dates.filter(d => toDays(d) <= 30).length;
      s.recentAt = now;
    }
    s.lastCheck = now;
    s.lastCheckStatus = 'ERR';
  }
  await sleep(DELAY);
}

catalog.checkedAt = now;
await fs.writeFile('data/catalog.json', JSON.stringify(catalog, null, 1));
await fs.writeFile('data/price-history.json', JSON.stringify(history, null, 1));
console.log(JSON.stringify({ checked, skipped, failed, changes: changes.length, detail: changes }));
