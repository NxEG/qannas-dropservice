// عمق الصفحات من الجذر: BFS على اللينكات الداخلية الحقيقية (<a href>) ومقارنتها بالسايتماب
const SITE = process.env.SITE || 'https://nxeg.github.io/qannas-dropservice/';
const MAX = Number(process.env.MAX_DEPTH || 2);
const UA = { 'user-agent': 'Mozilla/5.0 qannas-depth-check' };

const sm = await (await fetch(SITE + 'sitemap.xml', { headers: UA })).text();
const locs = [...sm.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1].trim());
const norm = u => u.replace(/[?#].*$/, '').replace(/\/index\.html$/, '/').replace(/^http:/, 'https:');
const targets = new Set(locs.map(norm));

const depth = new Map();
const queue = [[norm(SITE), 0]];
depth.set(norm(SITE), 0);
while (queue.length) {
  const [url, d] = queue.shift();
  if (d >= MAX + 1) continue;
  let html;
  try { html = await (await fetch(url, { headers: UA })).text(); } catch { continue; }
  for (const m of html.matchAll(/<a\s[^>]*href="([^"]+)"/g)) {
    let href = m[1];
    if (/^(mailto:|tel:|javascript:|#)/.test(href)) continue;
    let abs;
    try { abs = new URL(href, url).toString(); } catch { continue; }
    if (!abs.startsWith(SITE)) continue;
    const key = norm(abs);
    if (depth.has(key)) continue;
    depth.set(key, d + 1);
    if (d + 1 <= MAX + 1) queue.push([key, d + 1]);
  }
}

const dist = {};
const deeper = [];
const unreached = [];
for (const t of targets) {
  const d = depth.get(t);
  if (d === undefined) { unreached.push(t); continue; }
  dist[d] = (dist[d] || 0) + 1;
  if (d > MAX) deeper.push([t, d]);
}
console.log('صفحات السايتماب:', targets.size, '· المسافات:', JSON.stringify(dist));
console.log('أعمق من', MAX, ':', deeper.length, '· غير موصولة:', unreached.length);
for (const [u, d] of deeper.slice(0, 10)) console.log('   ↳', d, u.replace(SITE, '/'));
for (const u of unreached.slice(0, 10)) console.log('   ✗ غير موصولة:', u.replace(SITE, '/'));
process.exit(deeper.length || unreached.length ? 1 : 0);
