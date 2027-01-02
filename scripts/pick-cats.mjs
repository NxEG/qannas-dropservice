// يختار فئات الدورة بالدور: الأقل استخدامًا الأول، ويستثني أي فئة طلعت صفر 3 دورات ورا بعض.
// الاستخدام: node scripts/pick-cats.mjs [N] [outFile] [--record key=candidates:added ...]
import fs from 'node:fs/promises';
const FILE = 'data/categories.json';
const data = JSON.parse(await fs.readFile(FILE, 'utf8'));
const args = process.argv.slice(2);
const N = Number(args[0] || 4);
const OUT = args[1] || '/tmp/cats-next.json';
// لازم نجمع اللي بعد --record كله — args مفصولة بالمسافات، فالفلتر القديم كان بيلقط كلمة --record بس
// ويسجّل صفر فئات وهو بيطبع «نجحت». (عيب اتلقى ٢ يناير ٢٠٢٧.)
const recs = [];
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--record') {
    for (let k = i + 1; k < args.length && !args[k].startsWith('--'); k++) recs.push(args[k]);
  } else if (args[i].startsWith('--record=')) recs.push(args[i].slice('--record='.length));
}

const cats = data.cats;
// تسجيل نتائج دورة سابقة: --record key=candidates:added
for (const a of recs) {
  const spec = a.replace(/^--record=?/, '');
  const [key, rest] = spec.split('=');
  const [cand, added] = (rest || '0:0').split(':').map(Number);
  const c = cats.find(x => x.key === key);
  if (!c) { console.log('  ! مفيش فئة بالاسم ده:', key); continue; }
  c.runs = (c.runs || 0) + 1;
  c.lastCandidates = cand;
  c.lastAdded = added;
  c.zeroStreak = added > 0 ? 0 : (c.zeroStreak || 0) + 1;
  if (c.zeroStreak >= 3) c.retired = true;
  console.log(`  سجلت ${key}: مرشحين ${cand} · دخلوا ${added} · صفر ورا بعض ${c.zeroStreak}${c.retired ? ' · اتعلم عليها retired' : ''}`);
}
if (!recs.length) console.log('  (مفيش --record في الاستدعاء ده — مفيش نتيجة اتسجلت)');

const live = cats.filter(c => !c.retired);
live.sort((a, b) => {
  const ta = a.lastRun ? Date.parse(a.lastRun) : 0;
  const tb = b.lastRun ? Date.parse(b.lastRun) : 0;
  return ta - tb || (a.runs || 0) - (b.runs || 0);
});
const chosen = live.slice(0, N);
const now = new Date().toISOString();
for (const c of chosen) c.lastRun = now;
await fs.writeFile(FILE, JSON.stringify(data, null, 1));
await fs.writeFile(OUT, JSON.stringify(chosen.map(c => ({ key: c.key, label: c.label, url: c.url })), null, 1));
console.log('فئات الدورة:', chosen.map(c => `${c.key}(${c.label})`).join(' · '));
console.log('ملف الفئات:', OUT, '· مستثناة (صفر ٣ مرات):', cats.filter(c => c.retired).map(c => c.key).join(',') || 'مفيش');
