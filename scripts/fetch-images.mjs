// تنزيل صور الخدمات محليًا والتحقق من أنها صور فعلية (200 + content-type)
import fs from 'node:fs/promises';
import path from 'node:path';

const DAY = process.argv[2];
if (!DAY) {
  console.error('اكتب اليوم: node scripts/fetch-images.mjs YYYY-MM-DD   (مفيش يوم افتراضى — التاريخ المكتوب فى السكربت بيتقادم ويسكت)');
  process.exit(1);
}
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const src = JSON.parse(await fs.readFile(`data/sources-${DAY}.json`, 'utf8'));
await fs.mkdir('assets/img', { recursive: true });

const report = [];
for (const s of src.services) {
  const url = s.img;
  if (!url) { report.push({ id: s.id, ok: false, why: 'no url' }); continue; }
  try {
    const res = await fetch(url, { headers: { 'user-agent': UA, referer: s.market === 'fiverr' ? 'https://www.fiverr.com/' : 'https://khamsat.com/' } });
    const type = res.headers.get('content-type') || '';
    const buf = Buffer.from(await res.arrayBuffer());
    const ext = type.includes('png') ? 'png' : type.includes('webp') ? 'webp' : type.includes('jpeg') || type.includes('jpg') ? 'jpg' : 'bin';
    if (res.status !== 200 || !type.startsWith('image/') || buf.length < 2000) {
      report.push({ id: s.id, ok: false, status: res.status, type, size: buf.length });
      continue;
    }
    const file = `assets/img/${s.id}.${ext}`;
    await fs.writeFile(file, buf);
    s.imgLocal = file;
    s.imgType = type;
    s.imgBytes = buf.length;
    report.push({ id: s.id, ok: true, file, type, size: buf.length });
  } catch (e) {
    report.push({ id: s.id, ok: false, why: e.message });
  }
}
await fs.writeFile(`data/sources-${DAY}.json`, JSON.stringify(src, null, 1));
console.log(report.map(r => `${r.ok ? 'OK ' : 'BAD'} ${r.id} ${r.file || ''} ${r.type || r.why || ''} ${r.size || ''}`).join('\n'));
console.log('bad:', report.filter(r => !r.ok).length, '/', report.length);
