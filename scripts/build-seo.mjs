// بناء sitemap.xml و robots.txt من الصفحات الموجودة فعلاً على القرص.
// القاعدة: العدد في السايتماب هو عدد الصفحات الحقيقية المقروءة من الملفات،
// لا رقم مكتوب باليد. أي صفحة عليها <meta name="robots" content="noindex">
// تُستثنى تلقائياً وتُطبع في السجل مع سببها.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SITE = 'https://nxeg.github.io/qannas-dropservice/';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SKIP_DIRS = new Set(['.git', 'node_modules', 'assets', 'scripts', 'data']);

async function walk(dir, out = [], depth = 0) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  for (const e of entries) {
    if (e.isDirectory()) {
      // skip build/tooling directories only at the repo root: a category page can
      // legitimately live at cat/data/, and that is not the data/ folder
      if (depth === 0 && SKIP_DIRS.has(e.name)) continue;
      await walk(path.join(dir, e.name), out, depth + 1);
    } else if (e.name === 'index.html') {
      out.push(path.join(dir, e.name));
    }
  }
  return out;
}

export async function buildSeo({ today } = {}) {
  const day = today || new Date().toISOString().slice(0, 10);
  const files = await walk(ROOT);
  const pages = [];
  const skipped = [];
  for (const file of files.sort()) {
    const rel = path.relative(ROOT, file).split(path.sep).join('/');
    const html = await fs.readFile(file, 'utf8');
    const robots = (html.match(/<meta[^>]+name=["']robots["'][^>]*>/i) || [''])[0];
    if (/noindex/i.test(robots)) {
      skipped.push(`${rel} (noindex)`);
      continue;
    }
    const dir = rel.replace(/index\.html$/, '');
    pages.push({ loc: SITE + dir, lastmod: day });
  }
  if (!pages.length) throw new Error('sitemap: no real pages found, refusing to write an empty map');
  const sitemap = '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    pages.map(p => `  <url><loc>${p.loc}</loc><lastmod>${p.lastmod}</lastmod></url>`).join('\n') +
    '\n</urlset>\n';
  await fs.writeFile(path.join(ROOT, 'sitemap.xml'), sitemap);
  await fs.writeFile(path.join(ROOT, 'robots.txt'),
    `User-agent: *\nAllow: /\n\nSitemap: ${SITE}sitemap.xml\n`);
  console.log(`sitemap.xml: ${pages.length} real page(s) + robots.txt`);
  for (const p of pages) console.log('  loc', p.loc);
  for (const s of skipped) console.log('  skipped', s);
  return { pages, skipped };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await buildSeo();
}
