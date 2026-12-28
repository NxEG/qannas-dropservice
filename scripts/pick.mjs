// اختيار الخدمات المرشحة من حصاد خمسات + دمج فيفرر في ملف مصادر واحد
import fs from 'node:fs/promises';

const DAY = process.argv[2];
if (!DAY) {
  console.error('اكتب اليوم: node scripts/pick.mjs YYYY-MM-DD   (مفيش يوم افتراضى — التاريخ المكتوب فى السكربت بيتقادم ويسكت)');
  process.exit(1);
}

const PICKS = [
  ['k-soc1', 0], ['k-soc2', 2], ['k-logo1', 3], ['k-brand1', 6], ['k-brand2', 7],
  ['k-prof1', 9], ['k-prof2', 10], ['k-land1', 12], ['k-short1', 15], ['k-ugc1', 19],
  ['k-aivid1', 21], ['k-motion1', 24], ['k-motion2', 26], ['k-agent1', 27], ['k-shop1', 29],
  ['k-salla1', 32], ['k-salla2', 33], ['k-web1', 38], ['k-ads1', 41], ['k-voice1', 44],
  ['k-voice2', 45], ['k-content1', 47], ['k-biz1', 50],
];

const raw = JSON.parse(await fs.readFile(`data/raw/${DAY}.json`, 'utf8'));
const fv = JSON.parse(await fs.readFile(`data/fiverr-${DAY}.json`, 'utf8'));

const out = [];
for (const [id, idx] of PICKS) {
  const s = raw.services[idx];
  if (!s) { console.error('missing', id, idx); continue; }
  out.push({
    id,
    market: 'khamsat',
    cat: s.cat,
    titleSrc: s.title,
    seller: s.seller.replace(/^\./, ''),
    level: s.level === 3 ? 'المستوى 3' : `المستوى ${s.level}`,
    levelNum: s.level,
    country: '',
    rating: s.rating,
    reviews: s.reviews,
    ordersDone: null,
    inProgress: s.inProgress,
    response: s.response,
    priceFrom: s.price,
    priceHigh: null,
    delivery: s.delivery,
    extras: (s.extras || []).map(e => `${e.label} (+$${e.price})`),
    url: s.url,
    img: s.img,
    desc: s.description,
    capturedAt: s.capturedAt,
  });
}

for (const f of fv.services) {
  out.push({
    ...f,
    market: 'fiverr',
    levelNum: f.level === 'Top Rated' ? 3 : f.level === 'Silver' || f.level === 'Level 2' ? 2 : 1,
    inProgress: null,
    response: '',
    capturedAt: fv.capturedAt,
  });
}

await fs.writeFile(`data/sources-${DAY}.json`, JSON.stringify({ day: DAY, count: out.length, services: out }, null, 1));
console.log('sources', out.length);
