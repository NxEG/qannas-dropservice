// تعريف «المرشح»: خدمة **مش موجودة في الكتالوج**. اللي موجود بالفعل بيتحسب «مكرر» مش مرشح.
// الاستخدام: node scripts/candidates.mjs <day> [rawFile]
import fs from 'node:fs/promises';

const DAY = process.argv[2] || new Date().toISOString().slice(0, 10);
const RAW = process.argv[3];
const cat = JSON.parse(await fs.readFile('data/catalog.json', 'utf8'));
const have = new Set(cat.services.map(s => String(s.url || '').split('?')[0]));
const key = s => String(s.url || '').split('?')[0];

const files = RAW ? [RAW] : (await fs.readdir('data/raw')).filter(n => n.startsWith(DAY) && n.endsWith('.json') && !n.endsWith('-cards.json'));
const byCat = {};
const newOnes = [];
let picks = 0, dup = 0;
for (const f of files) {
  let j;
  try { j = JSON.parse(await fs.readFile(`data/raw/${f}`, 'utf8')); } catch { continue; }
  for (const s of (j.services || [])) {
    const c = s.cat || '?';
    byCat[c] = byCat[c] || { picks: 0, newToUs: 0, already: 0 };
    byCat[c].picks++;
    picks++;
    if (have.has(key(s))) { byCat[c].already++; dup++; }
    else { byCat[c].newToUs++; newOnes.push({ cat: c, title: s.title, price: s.price, reviews: s.reviews, rating: s.rating, delivery: s.delivery, url: s.url, id: s.id }); }
  }
}
const out = { day: DAY, files, picks, newToUs: newOnes.length, already: dup, byCat, newOnes };
await fs.writeFile(`data/candidates-${DAY}.json`, JSON.stringify(out, null, 1));
console.log(`مرشحين (جديد علينا): ${newOnes.length} · مكرر: ${dup} · إجمالي المقروء: ${picks}`);
for (const [c, v] of Object.entries(byCat)) console.log(`  ${c.padEnd(13)} مقروء ${String(v.picks).padStart(3)} · جديد ${String(v.newToUs).padStart(2)} · مكرر ${String(v.already).padStart(2)}`);
for (const n of newOnes) console.log(`  + ${n.cat} | ${n.price}$ | ${n.rating} (${n.reviews}) | ${String(n.title).slice(0, 55)}`);
