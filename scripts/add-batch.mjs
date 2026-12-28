// إضافة دفعة جديدة إلى الكتالوج التراكمي (data/catalog.json)
import fs from 'node:fs/promises';

const DAY = process.argv[2];
if (!DAY) {
  console.error('اكتب اليوم: node scripts/add-batch.mjs YYYY-MM-DD   (مفيش يوم افتراضى — التاريخ المكتوب فى السكربت بيتقادم ويسكت)');
  process.exit(1);
}
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

// قائمة الدفعة: data/batch-<DAY>.json  [{id, file?, index?, num?, cat?}]
const BATCH = JSON.parse(await fs.readFile(`data/batch-${DAY}.json`, 'utf8'));
const POOLS = {};
async function pool(file) {
  if (!POOLS[file]) POOLS[file] = JSON.parse(await fs.readFile(`data/raw/${file}`, 'utf8')).services;
  return POOLS[file];
}

const CATMAP = {
  'social-design': 'design', 'logo': 'brand', 'brand': 'brand', 'profile': 'print',
  'landing': 'web', 'short-video': 'video', 'ugc': 'ugc', 'ai-video': 'ugc',
  'motion': 'motion', 'agents': 'auto', 'shopify': 'store', 'salla': 'store',
  'ecom': 'store', 'webdev': 'web', 'ads': 'ads', 'voice': 'voice',
  'content': 'content', 'feasibility': 'biz',
};

async function loadCatalog() {
  try { return JSON.parse(await fs.readFile('data/catalog.json', 'utf8')); }
  catch { return JSON.parse(await fs.readFile('data/sources-2026-12-17.json', 'utf8')); }
}

const catalog = await loadCatalog();
const have = new Set(catalog.services.map(s => s.id));
await fs.mkdir('assets/img', { recursive: true });

let added = 0;
for (const pick of BATCH) {
  const newId = pick.id;
  if (have.has(newId)) { console.log('skip existing', newId); continue; }
  const list = await pool(pick.file || `${DAY}.json`);
  const s = pick.index != null ? list[pick.index] : list.find(x => String(x.id) === String(pick.num));
  if (!s) { console.log('missing source', newId, pick.index ?? pick.num); continue; }

  let imgLocal = '';
  try {
    const res = await fetch(s.img, { headers: { 'user-agent': UA, referer: 'https://khamsat.com/' } });
    const type = res.headers.get('content-type') || '';
    const buf = Buffer.from(await res.arrayBuffer());
    const ext = type.includes('png') ? 'png' : type.includes('webp') ? 'webp' : 'jpg';
    if (res.status !== 200 || !type.startsWith('image/') || buf.length < 3000) throw new Error(`${res.status} ${type} ${buf.length}`);
    imgLocal = `assets/img/${newId}.${ext}`;
    await fs.writeFile(imgLocal, buf);
  } catch (e) {
    console.log('image failed', newId, e.message);
    continue;
  }

  catalog.services.push({
    id: newId,
    market: 'khamsat',
    cat: pick.cat || CATMAP[s.cat] || s.cat,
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
    imgLocal,
    desc: s.description,
    capturedAt: s.capturedAt,
  });
  added++;
  console.log('added', newId, s.price + '$', s.reviews, s.title.slice(0, 40));
}

catalog.count = catalog.services.length;
catalog.updatedAt = new Date().toISOString();
await fs.writeFile('data/catalog.json', JSON.stringify(catalog, null, 1));
console.log(`catalog: ${catalog.services.length} (+${added})`);
