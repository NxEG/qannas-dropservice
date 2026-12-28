// Fails when the site on disk disagrees with the day it was built for.
//
// The trap this exists for: build.mjs used to default to a day written into the script, so
// `node scripts/build.mjs` with no argument republished 183 pages with 17 December dates
// while the data held 27 December observations, and printed no error. Two questions here:
// does any page claim an observation newer than the day we built for, and is the build day
// behind the data we have?
import fs from 'node:fs/promises';
import path from 'node:path';

const DAY = process.argv[2];
if (!DAY || !/^\d{4}-\d{2}-\d{2}/.test(DAY)) {
  console.error('اكتب اليوم: node scripts/check-observed.mjs YYYY-MM-DD');
  process.exit(1);
}
const day = DAY.slice(0, 10);

const walk = async dir => {
  const out = [];
  for (const e of await fs.readdir(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name.startsWith('.')) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...await walk(p));
    else if (e.name === 'index.html') out.push(p);
  }
  return out;
};

const files = await walk('.');
const errors = [];
const observed = [];
for (const f of files) {
  const html = await fs.readFile(f, 'utf8');
  for (const m of html.matchAll(/data-observed="(\d{4}-\d{2}-\d{2})/g)) {
    observed.push({ f, date: m[1] });
    if (m[1] > day) errors.push(`${f}: يقول آخر رصد ${m[1]} والبنا اتعمل ليوم ${day} (ملاحظة بعد يوم البناء)`);
  }
}

// the data itself must not be from the future relative to the day we built for
let newest = '';
try {
  const cat = JSON.parse(await fs.readFile('data/catalog.json', 'utf8'));
  for (const s of cat.services || []) {
    const d = String(s.capturedAt || '').slice(0, 10);
    if (d && d > newest) newest = d;
  }
} catch {}
if (newest && newest > day) {
  errors.push(`البيانات فيها رصد بتاريخ ${newest} والبنا اتعمل ليوم ${day} — اليوم اللى مكتوب ورا البيانات`);
}

const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date());
if (day !== today) {
  console.log(`تنبيه: البنا ليوم ${day} والنهارده ${today} — لو ده مش مقصود، اليوم غلط.`);
}

if (errors.length) {
  for (const e of errors) console.error('✗ ' + e);
  console.error(`حارس تاريخ الرصد فشل — ${errors.length} خطأ`);
  process.exit(1);
}
const oldest = observed.map(o => o.date).sort()[0] || '—';
console.log(`حارس تاريخ الرصد: ${observed.length} صفحة بتاريخ رصد، الأحدث ${newest || '—'}، الأقدم ${oldest}، يوم البناء ${day}`);
