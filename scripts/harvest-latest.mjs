// رصد أحدث الخدمات المنشورة على خمسات (/services/latest) — مصدر للفرص الجديدة
import fs from 'node:fs/promises';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const DAY = process.argv[2] || new Date().toISOString().slice(0, 10);
const DELAY = Number(process.env.DELAY || 900);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const clean = s => String(s || '').replace(/\s+/g, ' ').trim();
const unesc = s => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');

const res = await fetch('https://khamsat.com/services/latest', { headers: { 'user-agent': UA, 'accept-language': 'ar' } });
const html = await res.text();
console.log('latest', res.status, html.length);
if (res.status === 202 && !html.trim()) {
  console.error('⛔ أحدث الخدمات: تحدي WAF (202 وجسم فاضي) — مانحاولش نتجاوزه. نوقف.');
  process.exit(2);
}
const cards = [];
for (const b of html.split('<li class="service-card"').slice(1)) {
  const href = (b.match(/class="service-card-media" href="([^"]+)"/) || [])[1];
  const title = clean(unesc((b.match(/class="service-card-title"><a[^>]*>([^<]+)</) || [])[1] || ''));
  const img = (b.match(/<img src="(https:\/\/khamsat\.hsoubcdn\.com\/images\/services\/[^"?]+)/) || [])[1];
  const seller = clean(unesc((b.match(/class="service-card-seller"[^>]*><span><bdi>([^<]+)</) || [])[1] || ''));
  const level = Number((b.match(/--level: (\d)/) || [])[1] || 0);
  const price = Number(((b.match(/class="price"><small>[^<]*<\/small><b>\$([\d.,]+)</) || [])[1] || '0').replace(/,/g, ''));
  const rating = Number((b.match(/class="rating">[\s\S]*?<b>([\d.]+)<\/b>/) || [])[1] || 0);
  const reviews = Number(((b.match(/rating-count">\((\d+)\)/) || [])[1] || '0'));
  const id = (href || '').match(/\/(\d+)-/)?.[1] || '';
  const cat = (href || '').split('/')[1] || '';
  const sub = (href || '').split('/')[2] || '';
  if (!id || !title) continue;
  cards.push({ id, cat, sub, title, seller, level, price, rating, reviews, img, url: 'https://khamsat.com' + href });
}
console.log('cards', cards.length);
const good = cards.filter(c => c.reviews >= 10 && c.rating >= 4.5).sort((a, b) => b.reviews * b.rating - a.reviews * a.rating);
console.log('good', good.length);
const services = [];
for (const c of good.slice(0, 14)) {
  try {
    const r = await fetch(c.url, { headers: { 'user-agent': UA, 'accept-language': 'ar' } });
    const t = await r.text();
    if (r.status !== 200) { console.log('detail', r.status, c.id); continue; }
    const ld = (() => { try { return JSON.parse((t.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/) || [])[1] || '{}'); } catch { return {}; } })();
    const folder = (c.img || '').match(/images\/services\/(\d+)\//)?.[1];
    const gallery = [...new Set((t.match(/https:\/\/khamsat\.hsoubcdn\.com\/images\/services\/[^"\s?]+/g) || []))].filter(u => folder && u.includes('/services/' + folder + '/'));
    services.push({
      ...c,
      description: clean(ld.description || '').slice(0, 1600),
      delivery: clean((t.match(/التسليم خلال ([^<]+)</) || [])[1] || ''),
      response: clean((t.match(/متوسط سرعة الرد:\s*([^<]+)</) || [])[1] || ''),
      inProgress: (() => { const v = clean((t.match(/طلبات جاري تنفيذها<\/dt><dd><span class="num">(\d+)</) || [])[1] || ''); return v === '' ? null : Number(v); })(),
      extras: [],
      gallery: gallery.slice(0, 6),
      capturedAt: new Date().toISOString(),
    });
  } catch (e) { console.log('ERR', c.id, e.message); }
  await sleep(DELAY);
}
await fs.mkdir('data/raw', { recursive: true });
await fs.writeFile(`data/raw/${DAY}-latest.json`, JSON.stringify({ day: DAY, source: 'khamsat/latest', capturedAt: new Date().toISOString(), services }, null, 1));
console.log('saved', services.length, '->', `data/raw/${DAY}-latest.json`);
