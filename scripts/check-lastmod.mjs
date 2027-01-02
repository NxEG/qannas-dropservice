// حارس: كل رابط في السايتماب لازم يكون معاه lastmod بتاريخ حقيقي (مش تاريخ البناء ولا تاريخ في المستقبل).
import fs from 'node:fs';
const xml = fs.readFileSync('sitemap.xml', 'utf8');
const urls = [...xml.matchAll(/<url>([\s\S]*?)<\/url>/g)].map(m => m[1]);
const locs = urls.map(u => (u.match(/<loc>([^<]+)<\/loc>/) || [])[1]);
const dates = urls.map(u => (u.match(/<lastmod>([^<]+)<\/lastmod>/) || [])[1]);
const today = new Date().toISOString().slice(0, 10);
const bad = [];
urls.forEach((u, i) => {
  const loc = locs[i], d = dates[i];
  if (!d) bad.push(`${loc} — بدون lastmod`);
  else if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) bad.push(`${loc} — صيغة تاريخ غلط: ${d}`);
  else if (d > today) bad.push(`${loc} — تاريخ في المستقبل: ${d}`);
  else if (d < '2026-12-01') bad.push(`${loc} — تاريخ قبل بداية المشروع: ${d}`);
});
console.log(`lastmod: ${urls.length} رابط · ${urls.length - bad.length} بتاريخ · ${bad.length} مشكلة`);
bad.slice(0, 10).forEach(b => console.log('  ✗', b));
if (bad.length) { console.log('بوابة lastmod فشلت'); process.exit(1); }
console.log('بوابة lastmod نجحت');
