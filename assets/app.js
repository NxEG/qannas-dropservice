/* قناص الدروب سيرفيس — منطق الواجهة */
(function () {
  const DATA = JSON.parse(document.getElementById('data').textContent);
  const S = DATA.services;
  const CATS = DATA.cats;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const FAV_KEY = 'qds-favs-v1';

  const state = {
    q: '', market: 'all', cat: 'all', type: 'all',
    priceMax: 400, minDemand: 0, minMargin: 0, maxDelivery: 99,
    favOnly: false, sort: 'score', view: 'grid', visible: 20,
  };

  const favs = new Set(JSON.parse(localStorage.getItem(FAV_KEY) || '[]'));
  const saveFavs = () => localStorage.setItem(FAV_KEY, JSON.stringify([...favs]));

  /* ---------- أدوات ---------- */
  const AR_MAP = { 'أ': 'ا', 'إ': 'ا', 'آ': 'ا', 'ٱ': 'ا', 'ى': 'ي', 'ئ': 'ي', 'ؤ': 'و', 'ة': 'ه', 'ﻻ': 'لا' };
  const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
  function norm(s) {
    return String(s || '')
      .toLowerCase()
      .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
      .replace(/[أإآٱىئؤة]/g, c => AR_MAP[c] || c)
      .replace(/[٠-٩]/g, d => String(AR_DIGITS.indexOf(d)))
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }
  /* جذر عربي مبسّط: لاحقات شائعة + جمع تكسير للكلمات المتكررة في المجال */
  const SUFFIXES = ['يات', 'ات', 'ون', 'ين', 'ان', 'ها', 'هم', 'كم', 'ية', 'ه', 'ي', 'و'];
  const PREFIXES = ['وال', 'بال', 'كال', 'فال', 'لل', 'ال'];
  const PLURAL = {
    'عقود': 'عقد', 'اسعار': 'سعر', 'سعر': 'سعر', 'صور': 'صوره', 'منتجات': 'منتج', 'متاجر': 'متجر',
    'تصاميم': 'تصميم', 'مواقع': 'موقع', 'شركات': 'شركه', 'فواتير': 'فاتوره', 'هويات': 'هويه',
    'مقاطع': 'مقطع', 'اعلانات': 'اعلان', 'نماذج': 'نموذج', 'خطط': 'خطه', 'ابحاث': 'بحث',
    'مشاريع': 'مشروع', 'برامج': 'برنامج', 'حسابات': 'حساب', 'ملفات': 'ملف', 'طلبات': 'طلب',
    'اعمال': 'عمل', 'سير': 'سيره', 'مذكرات': 'مذكره', 'عقارات': 'عقار', 'مخططات': 'مخطط',
    'هوياتهن': 'هويه', 'دراسات': 'دراسه', 'استشارات': 'استشاره', 'قوائم': 'قائمه', 'متاجرهن': 'متجر',
  };
  function stem(tok) {
    if (!tok || tok.length < 3) return tok;
    let t = tok;
    if (PLURAL[t]) return PLURAL[t];
    for (const p of PREFIXES) if (t.startsWith(p) && t.length - p.length >= 3) { t = t.slice(p.length); break; }
    if (PLURAL[t]) return PLURAL[t];
    for (const suf of SUFFIXES) {
      if (t.endsWith(suf) && t.length - suf.length >= 3) { t = t.slice(0, -suf.length); break; }
    }
    return PLURAL[t] || t;
  }
  const relOf = (s, words) => { if (!words.length) return 0; let n = 0; for (const w of words) if (s.titleTokens.has(w) || s.titleTokens.has(stem(w))) n++; return n; };
  const nf = n => Number(n || 0).toLocaleString('en-US');

  /* فهرسة الجذور لكل خدمة مرة واحدة عند التحميل */
  S.forEach(s => {
    const set = new Set(s.tokens || []);
    [...set].forEach(t => set.add(stem(t)));
    s.tokens = set;
    const tt = new Set(norm(s.titleAr).split(' ').filter(Boolean));
    [...tt].forEach(t => tt.add(stem(t)));
    s.titleTokens = tt;
  });
  const money = n => nf(Math.round(n)) + ' ريال';
  const pct = n => Math.round(n) + '%';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = n => `<span dir="ltr" class="num">${esc(n)}</span>`;

  function toast(msg) {
    let t = $('#toast');
    if (!t) { t = document.createElement('div'); t.id = 'toast'; t.style.cssText = 'position:fixed;bottom:22px;inset-inline-start:50%;transform:translateX(-50%);background:#12202c;border:1px solid #2a3f52;color:#e8eff7;padding:10px 16px;border-radius:10px;z-index:99;font-size:13px;box-shadow:0 10px 30px -10px #000'; document.body.appendChild(t); }
    t.textContent = msg; t.style.opacity = '1';
    clearTimeout(t._h); t._h = setTimeout(() => { t.style.opacity = '0'; t.style.transition = 'opacity .3s'; }, 1800);
  }

  /* ---------- فلاتر ---------- */
  function filtered() {
    const q = norm(state.q);
    const words = q ? q.split(' ').filter(Boolean) : [];
    return S.filter(s => {
      if (state.market !== 'all' && s.market !== state.market) return false;
      if (state.cat !== 'all' && s.cat !== state.cat) return false;
      if (state.type !== 'all' && s.type !== state.type) return false;
      if (s.priceUSD > state.priceMax) return false;
      if (s.demand < state.minDemand) return false;
      if (s.marginPct < state.minMargin) return false;
      if (s.days > state.maxDelivery) return false;
      if (state.favOnly && !favs.has(s.id)) return false;
      if (words.length) {
        const toks = s.tokens;
        if (!words.every(w => toks.has(w) || toks.has(stem(w)))) return false;
      }
      return true;
    });
  }
  const SORTS = {
    score: (a, b) => b.demand - a.demand,
    margin: (a, b) => b.marginSAR - a.marginSAR,
    marginpct: (a, b) => b.marginPct - a.marginPct,
    price: (a, b) => a.priceUSD - b.priceUSD,
    reviews: (a, b) => b.reviews - a.reviews,
    newest: (a, b) => b.capturedAt.localeCompare(a.capturedAt),
    demand30: (a, b) => (b.recent30 ?? -1) - (a.recent30 ?? -1),
  };

  /* ---------- كارت ---------- */
  function demandRing(score) {
    const r = 22, c = 2 * Math.PI * r, off = c * (1 - score / 100);
    const col = score >= 75 ? '#2FE3A4' : score >= 55 ? '#FFB53D' : '#7E93A7';
    return `<div class="demand" title="درجة الطلب ${score}/100">
      <svg viewBox="0 0 52 52"><circle cx="26" cy="26" r="${r}" fill="none" stroke="#22303f" stroke-width="3.5"/>
      <circle cx="26" cy="26" r="${r}" fill="none" stroke="${col}" stroke-width="3.5" stroke-linecap="round"
        stroke-dasharray="${c}" stroke-dashoffset="${off}"/></svg>
      <b>${score}</b><i>طلب</i></div>`;
  }

  function cardHTML(s, i) {
    const fav = favs.has(s.id);
    const typeLabel = { viral: 'فيروسي', value: 'قيمة', innovative: 'مبتكر' }[s.type];
    const eager = i < 6;
    return `<article class="card" data-id="${s.id}">
      <div class="thumb">
        <img src="${esc(s.img)}" alt="${esc(s.titleAr)}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async" width="${s.imgW || 800}" height="${s.imgH || 500}">
        <div class="veil"></div>
        <div class="badges">
          <span class="badge mk ${s.market}">${s.market === 'fiverr' ? 'فيفرر' : 'خمسات'}</span>
          <span class="badge t-${s.type}">${typeLabel}</span>
          <span class="badge">${esc(s.catLabel)}</span>
          ${s.priceIsNew ? '<span class="badge price">سعر محدّث</span>' : ''}
          ${s.imgNote ? '<span class="badge">صورة بديلة</span>' : ''}
        </div>
        ${demandRing(s.demand)}
      </div>
      <div class="body">
        <h3><a href="offer/${esc(s.id)}/">${esc(s.titleAr)}</a></h3>
        <div class="provider">
          <span class="avatar">${esc(s.seller.trim().charAt(0))}</span>
          <b>${esc(s.seller)}</b>
          <span class="sep"></span>
          <span>${esc(s.level)}</span>
          <span class="sep"></span>
          <span dir="ltr" style="unicode-bidi:isolate"><span class="star">★</span> ${num(s.rating.toFixed(1))} (${num(s.reviews)})</span>
        </div>
        <p class="whyline">${esc(s.whyShort)}</p>
        ${s.recent30 != null ? `<div class="demandline"><span class="flame">▲</span> الطلب الحقيقي: <b dir="ltr">${num(s.recent30)}</b> تقييمًا في آخر 30 يومًا <span class="muted">(من أحدث ${num(s.recentSeen)} تقييمًا معروضًا)</span></div>` : ''}
        <div class="money">
          <div><span class="k">التكلفة</span><span class="v cost">${money(s.costSAR)}</span></div>
          <div><span class="k">سعر البيع</span><span class="v">${money(s.resaleSAR)}</span></div>
          <div><span class="k">الهامش</span><span class="v good">${pct(s.marginPct)}</span></div>
        </div>
      </div>
      <div class="foot">
        <button class="btn primary" data-open="${s.id}">التفاصيل والحاسبة</button>
        <a class="iconbtn" href="${esc(s.url)}" target="_blank" rel="noopener nofollow" title="افتح صفحة الخدمة" aria-label="افتح صفحة الخدمة على ${s.market === 'fiverr' ? 'فيفرر' : 'خمسات'}">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 4h6v6M20 4l-9 9M10 5H5a1 1 0 0 0-1 1v13a1 1 0 0 0 1 1h13a1 1 0 0 0 1-1v-5"/></svg>
        </a>
        <button class="iconbtn" data-fav="${s.id}" aria-pressed="${fav}" title="أضف للمفضلة" aria-label="أضف للمفضلة">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="${fav ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2"><path d="M12 3.6l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 17l-5.2 2.7 1-5.8L3.5 9.8l5.9-.9z"/></svg>
        </button>
      </div>
    </article>`;
  }

  let lastList = [];
  const PAGE = 20;

  function applyPaging() {
    const grid = $('#grid');
    const cards = [...grid.children];
    cards.forEach((c, i) => { c.hidden = i >= state.visible; });
    const more = $('#loadMore'), all = $('#showAll');
    const rest = cards.length - state.visible;
    if (more) {
      more.hidden = rest <= 0;
      more.innerHTML = `حمّل المزيد (${num(Math.min(PAGE, Math.max(0, rest)))} من ${num(rest)})`;
    }
    if (all) {
      all.hidden = rest <= 0;
      all.innerHTML = `عرض الكل (${num(cards.length)})`;
    }
  }

  function render() {
    const words = norm(state.q).split(' ').filter(Boolean);
    const base = SORTS[state.sort] || SORTS.score;
    const list = filtered().sort((a, b) => { if (words.length) { const d = relOf(b, words) - relOf(a, words); if (d) return d; } return base(a, b); });
    const grid = $('#grid');
    grid.className = 'grid' + (state.view === 'list' ? ' list' : '');
    grid.innerHTML = list.length
      ? list.map(cardHTML).join('')
      : `<div class="empty">مفيش فرصة مطابقة للفلاتر دي. جرّب توسيع نطاق السعر أو إلغاء بعض الشروط.</div>`;
    lastList = list;
    state.visible = PAGE;
    applyPaging();
    $('#count').innerHTML = `<b>${num(list.length)}</b> فرصة من ${num(S.length)}`;
    const avgEl = $('#stat-avg-margin');
    if (avgEl) avgEl.textContent = pct(list.length ? list.reduce((a, s) => a + s.marginPct, 0) / list.length : 0);
    renderChips();
  }

  /* ---------- شرائح الفئات ---------- */
  function renderChips() {
    const base = S.filter(s => state.market === 'all' || s.market === state.market);
    const counts = {};
    base.forEach(s => counts[s.cat] = (counts[s.cat] || 0) + 1);
    const catWrap = $('#catChips');
    catWrap.innerHTML = [`<button class="chip" data-cat="all" aria-pressed="${state.cat === 'all'}">كل الفئات<span class="n">${num(base.length)}</span></button>`]
      .concat(CATS.filter(c => counts[c.key]).map(c =>
        `<button class="chip" data-cat="${c.key}" aria-pressed="${state.cat === c.key}">${esc(c.label)}<span class="n">${num(counts[c.key])}</span></button>`))
      .join('');
    $$('#catChips .chip').forEach(b => b.onclick = () => { state.cat = b.dataset.cat; render(); });
  }

  /* ---------- الدرج ---------- */
  function openDrawer(id, push = true, trigger = null) {
    const s = S.find(x => x.id === id);
    if (!s) return;
    const alts = S.filter(x => x.cat === s.cat && x.id !== s.id).sort((a, b) => b.marginSAR - a.marginSAR).slice(0, 4);
    const body = $('#dbody');
    body.innerHTML = `
      <div class="dmeta">
        <span class="badge mk ${s.market}">${s.market === 'fiverr' ? 'فيفرر' : 'خمسات'}</span>
        <span class="badge t-${s.type}">${{ viral: 'فيروسي', value: 'قيمة', innovative: 'مبتكر' }[s.type]}</span>
        <span class="badge">${esc(s.catLabel)}</span>
        <span class="badge">رصد ${esc(s.capturedLabel)}</span>
      </div>
      <h2>${esc(s.titleAr)}</h2>
      <div class="dgallery"><img src="${esc(s.img)}" alt="${esc(s.titleAr)}" width="${s.imgW || 800}" height="${s.imgH || 500}"></div>
      <div class="facts">
        <div class="fact"><div class="k">المقدم</div><div class="v">${esc(s.seller)}</div></div>
        <div class="fact"><div class="k">المستوى</div><div class="v">${esc(s.level)}</div></div>
        <div class="fact"><div class="k">التقييم</div><div class="v" dir="ltr">${num(s.rating.toFixed(1))} (${num(s.reviews)})</div></div>
        <div class="fact"><div class="k">سعر المنصة</div><div class="v">$${num(s.priceUSD)}</div></div>
        <div class="fact"><div class="k">التسليم</div><div class="v">${esc(s.delivery)}</div></div>
        <div class="fact"><div class="k">درجة الطلب</div><div class="v" dir="ltr">${num(s.demand)}/100</div></div>
        ${s.recent30 != null ? `<div class="fact"><div class="k">الطلب الحقيقي (30 يومًا)</div><div class="v" dir="ltr">${num(s.recent30)} / ${num(s.recentSeen)}</div></div>` : ''}
        ${s.lastCheck ? `<div class="fact"><div class="k">آخر تحقق سعر</div><div class="v" style="font-size:12px">${esc(s.lastCheckLabel)}</div></div>` : ''}
      </div>

      <div class="sect"><h4>ليه اخترتها</h4><p>${esc(s.why)}</p></div>

      <div class="sect"><h4>أساس التسعير</h4>
        <p>${esc(s.priceBasis)}</p>
        <table class="tb" style="margin-top:10px">
          <tr><th>سعر المنصة</th><th>رسوم تقديرية</th><th>التكلفة بالريال</th><th>سعر البيع</th><th>الهامش</th></tr>
          <tr><td class="num">$${num(s.priceUSD)}</td><td class="num">${pct(s.feePct)}</td><td class="num">${money(s.costSAR)}</td><td class="num">${money(s.resaleSAR)}</td><td class="num" style="color:var(--radar)">${pct(s.marginPct)}</td></tr>
        </table>
        ${s.priceChangedAt ? `<p style="margin-top:8px;font-size:12.5px;color:var(--amber)">تغيّر السعر من $${num(s.pricePrev)} إلى $${num(s.priceUSD)} بتاريخ ${esc(s.priceChangedLabel)} — الوصف والتحليل لم يُعاد كتابتهما.</p>` : ''}
        <p style="margin-top:8px;font-size:12px;color:var(--muted)">سعر الصرف المستخدم ١ دولار = ${num(DATA.usdSar)} ريال. الرسوم تقديرية (${pct(DATA.feePct)}): رسوم المشتري ودفع، وتتأكد عند الشراء.</p>
      </div>

      <div class="sect"><h4>حاسبة الهامش</h4>
        <div class="calc">
          <div class="row">
            <label style="font-size:12px;color:var(--muted)">سعر بيعك (ريال)
              <input type="number" id="calc-price" value="${s.resaleSAR}" min="0" step="10" dir="ltr">
            </label>
            <label style="font-size:12px;color:var(--muted)">رسوم المنصة %
              <input type="number" id="calc-fee" value="${DATA.feePct}" min="0" max="30" step="0.5" dir="ltr">
            </label>
          </div>
          <div class="out">
            <div><span class="k">التكلفة</span><span class="v" id="calc-cost">${money(s.costSAR)}</span></div>
            <div><span class="k">ربحك</span><span class="v good" id="calc-profit">${money(s.resaleSAR - s.costSAR)}</span></div>
            <div><span class="k">نسبة الهامش</span><span class="v" id="calc-pct">${pct(s.marginPct)}</span></div>
          </div>
        </div>
      </div>

      <div class="sect"><h4>فكرة فيديو للترويج</h4><p>${esc(s.videoIdea)}</p></div>

      <div class="sect"><h4>المخاطر</h4><ul class="risklist">${s.risks.map(r => `<li>${esc(r)}</li>`).join('')}</ul></div>

      <div class="sect"><h4>خطة الوايت ليبل</h4>
        <ol class="steps">
          <li>اطلب الخدمة على ${s.market === 'fiverr' ? 'فيفرر' : 'خمسات'} باسم حسابك، مع كل الإضافات اللي تحتاجها (حقوق الملكية، عدم النشر، الملف المفتوح).</li>
          <li>اكتب متطلباتك للعميل النهائي بنفسك: الهوية، النبرة، المقاسات، والمراجع — المقدم ينفذ ما تكتبه، لا ما يفهمه.</li>
          <li>استلم العمل وراجعه قبل التسليم: الألوان، الخطوط، الحقوق، ودقة النص العربي.</li>
          <li>سلّمه لعميلك باسمك ضمن عرضك، واحتفظ بملف الشراء والترخيص عندك كإثبات.</li>
          <li>اتفق مع العميل على التعديلات قبل الطلب، لأن جولات التعديل الإضافية تُحسب عليك.</li>
        </ol>
        <div class="note" style="margin-top:10px">لا تتواصل مع المقدم خارج المنصة ولا تطلب منه تسليم عمل عبر قناة أخرى — هذا مخالف لشروط المنصتين ويُعرّض الحساب للتقييد.</div>
      </div>

      <div class="sect"><h4>مقارنة مقدمين في نفس الفئة</h4>
        ${alts.length ? `<table class="tb">
          <tr><th>المقدم</th><th>السعر</th><th>التقييم</th><th>التسليم</th><th>الهامش</th><th></th></tr>
          ${alts.map(a => `<tr>
            <td>${esc(a.seller)}<br><span style="font-size:11px;color:var(--muted)">${a.market === 'fiverr' ? 'فيفرر' : 'خمسات'} · ${esc(a.level)}</span></td>
            <td class="num">$${num(a.priceUSD)}</td>
            <td class="num">${num(a.rating.toFixed(1))} (${num(a.reviews)})</td>
            <td>${esc(a.delivery)}</td>
            <td class="num" style="color:var(--radar)">${pct(a.marginPct)}</td>
            <td><button class="btn ghost" data-open="${a.id}" style="padding:4px 9px;font-size:11.5px">اعرض</button></td>
          </tr>`).join('')}
        </table>` : '<p>مفيش مقدم آخر في نفس الفئة في دفعة اليوم.</p>'}
      </div>

      <div class="sect"><h4>الوصف من صفحة الخدمة</h4><p style="font-size:13px;color:var(--muted)">${esc(s.desc)}</p>
        ${s.extras.length ? `<div class="tagrow">${s.extras.map(e => `<span class="tag">${esc(e)}</span>`).join('')}</div>` : ''}
        <div class="tagrow" style="margin-top:12px">
          <a class="btn" href="${esc(s.url)}" target="_blank" rel="noopener nofollow">افتح صفحة الخدمة على ${s.market === 'fiverr' ? 'فيفرر' : 'خمسات'}</a>
          <button class="btn ghost" data-fav="${s.id}" aria-pressed="${favs.has(s.id)}">${favs.has(s.id) ? 'في المفضلة' : 'أضف للمفضلة'}</button>
        </div>
      </div>`;

    const calcPrice = $('#calc-price'), calcFee = $('#calc-fee');
    const recalc = () => {
      const price = Number(calcPrice.value || 0), fee = Number(calcFee.value || 0);
      const cost = s.priceUSD * DATA.usdSar * (1 + fee / 100);
      const profit = price - cost;
      $('#calc-cost').textContent = money(cost);
      $('#calc-profit').textContent = money(profit);
      $('#calc-pct').textContent = price > 0 ? pct((profit / price) * 100) : '0%';
    };
    calcPrice.oninput = recalc; calcFee.oninput = recalc;

    $$('#dbody [data-open]').forEach(b => b.onclick = () => openDrawer(b.dataset.open, true, b));
    $$('#dbody [data-fav]').forEach(b => b.onclick = () => { toggleFav(b.dataset.fav); b.textContent = favs.has(b.dataset.fav) ? 'في المفضلة' : 'أضف للمفضلة'; b.setAttribute('aria-pressed', favs.has(b.dataset.fav)); });
    $('#drawer').classList.add('open'); $('#scrim').classList.add('open');
    $('#drawer').inert = false; $('#drawer').removeAttribute('aria-hidden');
    // نرجّع الفوكس للزرار اللي فتح الدرج (مش للعنصر اللي كان متفوکس قبله)
    lastTrigger = trigger || (document.activeElement && document.activeElement !== document.body ? document.activeElement : null);
    const dc = $('#dclose'); if (dc) dc.focus({ preventScroll: true });
    document.body.style.overflow = 'hidden';
    if (push && location.hash !== '#/s/' + id) history.pushState({ id }, '', '#/s/' + id);
    $('#drawer').scrollTop = 0;
  }
  let lastTrigger = null;
  function closeDrawer() {
    $('#drawer').classList.remove('open'); $('#scrim').classList.remove('open');
    $('#drawer').inert = true; $('#drawer').setAttribute('aria-hidden', 'true');
    if (lastTrigger && document.contains(lastTrigger)) lastTrigger.focus({ preventScroll: true });
    document.body.style.overflow = '';
    if (location.hash.startsWith('#/s/')) history.pushState({}, '', location.pathname + location.search);
  }

  function toggleFav(id) {
    if (favs.has(id)) favs.delete(id); else favs.add(id);
    saveFavs(); render();
    if ($('#drawer').classList.contains('open')) openDrawer(id, false);
  }

  /* ---------- CSV ---------- */
  function exportCSV() {
    const rows = filtered().sort(SORTS[state.sort] || SORTS.score);
    const head = ['المعرّف', 'المنصة', 'الفئة', 'العنوان', 'المقدم', 'المستوى', 'التقييم', 'عدد التقييمات', 'سعر المنصة USD', 'التكلفة ريال', 'سعر البيع ريال', 'الهامش %', 'درجة الطلب', 'التسليم', 'الرابط'];
    const body = rows.map(s => [s.id, s.market, s.catLabel, s.titleAr, s.seller, s.level, s.rating, s.reviews, s.priceUSD, Math.round(s.costSAR), s.resaleSAR, Math.round(s.marginPct), s.demand, s.delivery, s.url]);
    const csv = '\ufeff' + [head, ...body].map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = `qannas-drop-${DATA.day}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 3000);
    toast('تم تنزيل ' + rows.length + ' فرصة');
  }

  /* ---------- ربط الأحداث ---------- */
  function bind() {
    $('#q').addEventListener('input', e => { state.q = e.target.value; render(); });
    $$('[data-market]').forEach(b => b.onclick = () => { state.market = b.dataset.market; state.cat = 'all'; render(); });
    $$('[data-type]').forEach(b => b.onclick = () => { state.type = b.dataset.type; render(); });
    $('#priceMax').oninput = e => { state.priceMax = Number(e.target.value); $('#priceVal').textContent = '$' + state.priceMax; render(); };
    $('#minDemand').onchange = e => { state.minDemand = Number(e.target.value); render(); };
    $('#minMargin').onchange = e => { state.minMargin = Number(e.target.value); render(); };
    $('#maxDelivery').onchange = e => { state.maxDelivery = Number(e.target.value); render(); };
    $('#sort').onchange = e => { state.sort = e.target.value; render(); };
    const moreBtn = $('#loadMore'), allBtn = $('#showAll');
    if (moreBtn) moreBtn.onclick = () => { state.visible += PAGE; applyPaging(); };
    if (allBtn) allBtn.onclick = () => { state.visible = lastList.length; applyPaging(); };
    $('#favOnly').onclick = () => { state.favOnly = !state.favOnly; $('#favOnly').setAttribute('aria-pressed', state.favOnly); render(); };
    $('#export').onclick = exportCSV;
    $$('#viewSeg button').forEach(b => b.onclick = () => { state.view = b.dataset.view; $$('#viewSeg button').forEach(x => x.setAttribute('aria-pressed', x.dataset.view === state.view)); render(); });
    $('#advToggle').onclick = () => { $('#adv').classList.toggle('open'); $('#advToggle').setAttribute('aria-pressed', $('#adv').classList.contains('open')); };
    $('#reset').onclick = () => { Object.assign(state, { q: '', market: 'all', cat: 'all', type: 'all', priceMax: 400, minDemand: 0, minMargin: 0, maxDelivery: 99, favOnly: false }); $('#q').value = ''; $('#priceMax').value = 400; $('#priceVal').textContent = '$400'; $('#minDemand').value = 0; $('#minMargin').value = 0; $('#maxDelivery').value = 99; $$('[data-market]').forEach(b => b.setAttribute('aria-pressed', b.dataset.market === 'all')); $$('[data-type]').forEach(b => b.setAttribute('aria-pressed', b.dataset.type === 'all')); $('#favOnly').setAttribute('aria-pressed', false); render(); };
    $('#grid').addEventListener('click', e => {
      const open = e.target.closest('[data-open]'); if (open) { openDrawer(open.dataset.open, true, open); return; }
      const fav = e.target.closest('[data-fav]'); if (fav) { toggleFav(fav.dataset.fav); return; }
      const card = e.target.closest('.card'); if (card && !e.target.closest('a')) openDrawer(card.dataset.id, true, e.target.closest('button, [tabindex]') || card.querySelector('a, button'));
    });
    $('#scrim').onclick = closeDrawer;
    $('#dclose').onclick = closeDrawer;
    // focus trap: Tab/Shift+Tab بيلفّوا جوه الدرج وهو مفتوح، ومش بيطلعوا برّه
    const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
    document.addEventListener('keydown', e => {
      const d = $('#drawer');
      if (d.classList.contains('open') && e.key === 'Tab') {
        const items = [...d.querySelectorAll(FOCUSABLE)].filter(el => el.offsetParent !== null);
        if (items.length) {
          const first = items[0], last = items[items.length - 1];
          const inside = d.contains(document.activeElement);
          if (e.shiftKey && (!inside || document.activeElement === first)) { e.preventDefault(); last.focus(); }
          else if (!e.shiftKey && (!inside || document.activeElement === last)) { e.preventDefault(); first.focus(); }
        }
      }
      if (e.key === 'Escape') closeDrawer();
      if (e.key === '/' && document.activeElement.tagName !== 'INPUT') { e.preventDefault(); $('#q').focus(); }
    });
    window.addEventListener('popstate', () => {
      if (location.hash.startsWith('#/s/')) openDrawer(location.hash.slice(4), false); else closeDrawer();
    });
  }

  try { render(); bind(); } catch (e) { console.error('init failed', e); }
  if (location.hash.startsWith('#/s/')) openDrawer(location.hash.slice(4), false);
})();
