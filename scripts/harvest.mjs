// قناص الدروب سيرفيس — رصد الخدمات من خمسات (صفحات عامة، بمعدل بطيء وبعدد محدود)
import fs from 'node:fs/promises';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const DAY = process.argv[2] || new Date().toISOString().slice(0, 10);
const DELAY = Number(process.env.DELAY || 1200);

const CATS = [
  { key: 'social-design', label: 'تصميم سوشيال ميديا', url: '/designing/social-media-design' },
  { key: 'logo', label: 'شعارات وهوية', url: '/designing/logo-design' },
  { key: 'brand', label: 'هوية بصرية كاملة', url: '/designing/brand-identity-design' },
  { key: 'profile', label: 'بروفايل شركات', url: '/designing/company-profile-design' },
  { key: 'landing', label: 'صفحات هبوط', url: '/designing/landing-page-design' },
  { key: 'short-video', label: 'فيديوهات قصيرة', url: '/video-design/short-videos' },
  { key: 'ugc', label: 'فيديو UGC', url: '/video-design/ugc-videos' },
  { key: 'ai-video', label: 'فيديو AI', url: '/video-design/ai-video-animation' },
  { key: 'motion', label: 'موشن جرافيك', url: '/video-design/motion-graphics' },
  { key: 'agents', label: 'أتمتة ووكلاء AI', url: '/ai-machine-learning/ai-agent-automation' },
  { key: 'shopify', label: 'متاجر شوبيفاي', url: '/programming/shopify-development' },
  { key: 'salla', label: 'متاجر سلة', url: '/programming/salla-development' },
  { key: 'ecom', label: 'متاجر إلكترونية', url: '/programming/ecommerce-development' },
  { key: 'webdev', label: 'تطوير مواقع', url: '/programming/website-development' },
  { key: 'ads', label: 'إعلانات سوشيال', url: '/marketing/social-media-ads' },
  { key: 'voice', label: 'تعليق صوتي', url: '/audio/voice-over' },
  { key: 'content', label: 'محتوى مواقع', url: '/writing/website-content' },
  { key: 'feasibility', label: 'دراسات جدوى', url: '/business/feasibility-study' },
];


const EXTRA_CATS = [
  { key: 'interior', label: 'تصميم داخلي', url: '/engineering/interior-design' },
  { key: 'arch', label: 'مخططات معمارية', url: '/engineering/architectural-plans' },
  { key: 'resume', label: 'سيرة ذاتية', url: '/designing/resume-design' },
  { key: 'product-design', label: 'تصاميم منتجات', url: '/designing/product-designs' },
  { key: 'influencer', label: 'تسويق مؤثرين', url: '/marketing/influencer-marketing' },
  { key: 'ecom-mgmt', label: 'إدارة متاجر', url: '/business/ecommerce-services' },
  { key: 'finance', label: 'خدمات مالية', url: '/business/finance-services' },
  { key: 'audio-mix', label: 'هندسة صوتية', url: '/audio/mixing' },
  { key: 'youtube', label: 'فيديوهات يوتيوب', url: '/video-design/youtube-videos' },
  { key: 'translation', label: 'ترجمة وكتابة إبداعية', url: '/writing/creative-writing' },
  { key: 'webapp', label: 'تطبيقات ويب', url: '/programming/web-application-development' },
  { key: 'guest-posts', label: 'جيست بوست', url: '/marketing/guest-posts' },
];


const EXTRA2_CATS = [
  { key: 'ai-design', label: 'تصميم جرافيك AI', url: '/designing/ai-design' },
  { key: 'product-designs', label: 'تصاميم منتجات', url: '/designing/product-designs' },
  { key: 'video-editing', label: 'مونتاج فيديو', url: '/video-design/video-editing' },
  { key: 'video-production', label: 'إنتاج فيديو', url: '/video-design/video-production' },
  { key: 'smm', label: 'إدارة حسابات التواصل', url: '/marketing/social-media-management' },
  { key: 'google-ads', label: 'إعلانات جوجل', url: '/marketing/google-ads' },
  { key: 'biz-plan', label: 'خطط أعمال', url: '/business/business-planning' },
  { key: 'web-maint', label: 'صيانة مواقع', url: '/programming/website-maintenance' },
  { key: 'ai-dev', label: 'تطوير الذكاء الاصطناعي', url: '/programming/ai-development' },
  { key: 'ai-audio', label: 'تعليق صوتي AI', url: '/audio/ai-audio' },
  { key: 'ai-content', label: 'تدقيق محتوى AI', url: '/writing/ai-content' },
  { key: 'exterior', label: 'تصميم خارجي', url: '/engineering/exterior-design' },
];

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function get(path) {
  const url = path.startsWith('http') ? path : 'https://khamsat.com' + path;
  const res = await fetch(url, { headers: { 'user-agent': UA, 'accept-language': 'ar,en;q=0.8' } });
  const text = await res.text();
  return { status: res.status, text, url };
}

const clean = s => String(s || '').replace(/\s+/g, ' ').trim();
const unesc = s => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');

function parseCards(html, cat) {
  const out = [];
  const blocks = html.split('<li class="service-card"').slice(1);
  for (const b of blocks) {
    const href = (b.match(/class="service-card-media" href="([^"]+)"/) || [])[1];
    const title = clean(unesc((b.match(/class="service-card-title"><a[^>]*>([^<]+)</) || [])[1] || ''));
    const img = (b.match(/<img src="(https:\/\/khamsat\.hsoubcdn\.com\/images\/services\/[^"?]+)/) || [])[1];
    const seller = clean(unesc((b.match(/class="service-card-seller"[^>]*><span><bdi>([^<]+)</) || [])[1] || ''));
    const sellerUrl = (b.match(/class="service-card-seller" href="([^"]+)"/) || [])[1];
    const level = Number((b.match(/--level: (\d)/) || [])[1] || 0);
    const price = Number(((b.match(/class="price"><small>[^<]*<\/small><b>\$([\d.,]+)</) || [])[1] || '0').replace(/,/g, ''));
    const rating = Number((b.match(/class="rating">[\s\S]*?<b>([\d.]+)<\/b>/) || [])[1] || 0);
    const reviews = Number(((b.match(/rating-count">\((\d+)\)/) || [])[1] || '0'));
    const id = (href || '').match(/\/(\d+)-/)?.[1] || '';
    if (!id || !title) continue;
    out.push({ id, cat: cat.key, catLabel: cat.label, url: 'https://khamsat.com' + href, title, seller, sellerUrl: sellerUrl ? 'https://khamsat.com' + sellerUrl : '', level, price, rating, reviews, img });
  }
  return out;
}

function parseService(html, card) {
  const ld = (() => { try { return JSON.parse((html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/) || [])[1] || '{}'); } catch { return {}; } })();
  const desc = clean(ld.description || '');
  const gallery = [...new Set((html.match(/https:\/\/khamsat\.hsoubcdn\.com\/images\/services\/[^"\s?]+/g) || []))]
    .filter(u => u.includes('/' + (card.id ? '' : '')) || true);
  // keep only images belonging to this service folder
  const folder = (card.img || '').match(/images\/services\/(\d+)\//)?.[1];
  const mine = gallery.filter(u => folder && u.includes('/services/' + folder + '/'));
  const delivery = clean((html.match(/التسليم خلال ([^<]+)</) || [])[1] || '');
  const response = clean((html.match(/متوسط سرعة الرد:\s*([^<]+)</) || [])[1] || '');
  const inProgress = clean((html.match(/طلبات جاري تنفيذها<\/dt><dd><span class="num">(\d+)</) || [])[1] || '');
  const verified = /aria-label="هوية موثقة"/.test(html);
  const extras = [];
  const re = /<label class="upgrade">[\s\S]*?<span>([^<]+)<\/span><b>\+\$([\d.,]+)<\/b>/g;
  let m;
  while ((m = re.exec(html))) extras.push({ label: clean(unesc(m[1])), price: Number(m[2].replace(/,/g, '')) });
  return {
    ...card,
    verified,
    delivery,
    response,
    inProgress: inProgress === '' ? null : Number(inProgress),
    description: desc.slice(0, 1600),
    gallery: mine.slice(0, 6),
    extras: extras.slice(0, 8),
    category: ld.category || card.catLabel,
    capturedAt: new Date().toISOString(),
  };
}

const score = c => c.reviews * Math.min(c.rating, 5) ** 2 / 25;

async function main() {
  await fs.mkdir('data/raw', { recursive: true });
  let LIST = process.env.EXTRA2 ? EXTRA2_CATS : process.env.EXTRA ? EXTRA_CATS : CATS;
  let suffix = process.env.EXTRA2 ? '-extra2' : process.env.EXTRA ? '-extra' : '';
  if (process.env.CATS_FILE) {
    LIST = JSON.parse(await fs.readFile(process.env.CATS_FILE, 'utf8'));
    suffix = process.env.SUFFIX || '-x';
  }
  const pool = [];
  for (const cat of LIST) {
    try {
      const { status, text } = await get(cat.url);
      const cards = status === 200 ? parseCards(text, cat) : [];
      console.log(`${cat.key}: ${status} ${cards.length} cards`);
      pool.push(...cards);
    } catch (e) { console.log(`${cat.key}: ERR ${e.message}`); }
    await sleep(DELAY);
  }
  const byCat = new Map();
  for (const c of pool) {
    if (!byCat.has(c.cat)) byCat.set(c.cat, []);
    byCat.get(c.cat).push(c);
  }
  const picks = [];
  for (const [cat, list] of byCat) {
    const good = list.filter(c => c.reviews >= 5 && c.rating >= 4.5).sort((a, b) => score(b) - score(a));
    picks.push(...good.slice(0, 3));
  }
  // حماية: لو المنصة بترد بتحدي WAF (202 وجسم فاضي) أو مفيش ولا كارت، البناء ما يكملش
  if (pool.length === 0) {
    console.error('⛔ الرصد فشل: المنصة ما رجّعتش ولا كارت. لو الرد 202 وx-amzn-waf-action: challenge ⇒ ده تحدي حماية من AWS WAF، ومانحاولش نتجاوزه — نوقف ونبلّغ.');
    process.exit(2);
  }
  console.log('pool', pool.length, 'picks', picks.length);
  const services = [];
  for (const p of picks) {
    try {
      const { status, text } = await get(p.url.replace('https://khamsat.com', ''));
      if (status === 200) services.push(parseService(text, p));
      else console.log('detail', status, p.id);
    } catch (e) { console.log('detail ERR', p.id, e.message); }
    await sleep(DELAY);
  }
  await fs.writeFile(`data/raw/${DAY}${suffix}-cards.json`, JSON.stringify({ day: DAY, count: pool.length, cards: pool }, null, 1));
  await fs.writeFile(`data/raw/${DAY}${suffix}.json`, JSON.stringify({ day: DAY, source: 'khamsat', capturedAt: new Date().toISOString(), services }, null, 1));
  console.log('saved', services.length, 'service details ->', `data/raw/${DAY}${suffix}.json`);
}

main();
