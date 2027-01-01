// بناء sitemap.xml و robots.txt من الصفحات الموجودة فعلاً على القرص.
// القاعدة: العدد في السايتماب هو عدد الصفحات الحقيقية المقروءة من الملفات،
// لا رقم مكتوب باليد. أي صفحة عليها <meta name="robots" content="noindex">
// تُستثنى تلقائياً وتُطبع في السجل مع سببها.
import crypto from 'node:crypto';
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
  const STATE_PATH = path.join(ROOT, 'data', 'sitemap-state.json');
  let state = { pages: {} };
  try { state = JSON.parse(await fs.readFile(STATE_PATH, 'utf8')); } catch { /* أول بناء */ }
  state.pages = state.pages || {};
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
    // بصمة المحتوى مع تجاهل الطوابع المتغيرة كل بناء (تاريخ آخر تحديث في الفوتر)
    const stable = html
      .replace(/آخر تحديث:\s*[^<·|]*/g, 'آخر تحديث: ')
      .replace(/\b\d{4}-\d{2}-\d{2}\b/g, 'DATE')
      // التواريخ العربية (27 ديسمبر 2026) بتتغيّر كل يوم في الفوتر و«آخر رصد» — مش محتوى الصفحة
      .replace(/\d{1,2}\s+(يناير|فبراير|مارس|أبريل|مايو|يونيو|يوليو|أغسطس|سبتمبر|أكتوبر|نوفمبر|ديسمبر)\s+\d{4}/g, 'DATE')
      // بصمة نسخة ملفات الستايل (?v=) بتتغيّر مع أي تعديل CSS — مش محتوى الصفحة، فما تحسبش تغيير
      .replace(/\?v=[0-9a-f]{6,}/g, '?v=')
      // شارة «سعر محدّث» محسوبة من الساعة (سعر عمره أقل من ٧ أيام)، فتظهر وتختفي من غير أي
      // تعديل. القارئ محتاجها، لكن ما تحرّكش بصمة الصفحة — وإلا الصفحة تاخد lastmod جديد
      // لمجرد إن يوم عدّى (نفس عيب YES999 اللى اتصلّح في scripts/content.py).
      .replace(/<span class="badge price">[^<]*<\/span>/g, '');
    // صفحتا التجميع (الرئيسية وفهرس العروض): البصمة = قائمة العروض نفسها،
    // مش الأسعار ولا النصوص — عشان ما ياخدوش lastmod كل بناء.
    const isHome = dir === '';
    const isIndex = dir === 'offer/';
    let sig = stable;
    if (isHome) {
      const m2 = html.match(/<script id="data" type="application\/json">([\s\S]*?)<\/script>/);
      let ids = [];
      try { ids = JSON.parse(m2[1]).services.map(x => x.id); } catch { /* ignore */ }
      sig = 'HOME:' + ids.join(',');
    } else if (isIndex) {
      const ids = [...html.matchAll(/href="([a-z0-9-]+)\//g)].map(m3 => m3[1]).sort();
      sig = 'IDX:' + [...new Set(ids)].join(',');
    }
    const hash = crypto.createHash('sha1').update(sig).digest('hex');
    pages.push({ loc: SITE + dir, hash });
  }
  if (!pages.length) throw new Error('sitemap: no real pages found, refusing to write an empty map');

  // lastmod يتكتب بس لو الصفحة اتغيّرت فعلًا (بصمة مختلفة عن آخر بناء)
  const next = {};
  let changedToday = 0, withLastmod = 0;
  const REHASH = process.env.REHASH === '1'; // ترحيل: يعيد حساب البصمات ويحفظ تواريخ lastmod زي ما هي
  for (const p of pages) {
    const prev = state.pages[p.loc];
    if (REHASH) {
      next[p.loc] = prev && prev.lastmod ? { hash: p.hash, lastmod: prev.lastmod } : { hash: p.hash };
      if (next[p.loc].lastmod) { p.lastmod = next[p.loc].lastmod; withLastmod++; }
      continue;
    }
    if (!prev) { next[p.loc] = { hash: p.hash }; continue; }          // أول مرة نشوفها: مفيش تاريخ ندّعيه
    if (prev.hash !== p.hash) { next[p.loc] = { hash: p.hash, lastmod: day }; changedToday++; }
    else next[p.loc] = prev;
    if (next[p.loc].lastmod) { p.lastmod = next[p.loc].lastmod; withLastmod++; }
  }
  state.pages = next;
  state.updatedAt = new Date().toISOString();
  await fs.writeFile(STATE_PATH, JSON.stringify(state, null, 1));
  console.log(`lastmod: ${withLastmod} صفحة بتاريخ حقيقي · ${changedToday} اتغيّرت في البناء ده · ${pages.length - withLastmod} بدون تاريخ`);
  const sitemap = '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    pages.map(p => p.lastmod
      ? `  <url><loc>${p.loc}</loc><lastmod>${p.lastmod}</lastmod></url>`
      : `  <url><loc>${p.loc}</loc></url>`).join('\n') +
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
