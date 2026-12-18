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

for (const s of catalog.services) {
  if (s.market !== 'khamsat') { skipped++; continue; }
  try {
    const res = await fetch(s.url, { headers: { 'user-agent': UA, 'accept-language': 'ar' } });
    if (res.status !== 200) { failed++; s.lastCheck = now; s.lastCheckStatus = res.status; await sleep(DELAY); continue; }
    const html = await res.text();
    const price = Number((html.match(/property="product:price:amount" content="([\d.]+)"/) || [])[1] || 0);
    const reviews = Number(((html.match(/rating-count">\((\d+)\)/) || [])[1] || 0));
    const rating = Number(((html.match(/class="service-rating"[\s\S]{0,300}?<b class="num">([\d.]+)</) || [])[1] || 0));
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
    s.lastCheck = now;
    s.lastCheckStatus = 'ERR';
  }
  await sleep(DELAY);
}

catalog.checkedAt = now;
await fs.writeFile('data/catalog.json', JSON.stringify(catalog, null, 1));
await fs.writeFile('data/price-history.json', JSON.stringify(history, null, 1));
console.log(JSON.stringify({ checked, skipped, failed, changes: changes.length, detail: changes }));
