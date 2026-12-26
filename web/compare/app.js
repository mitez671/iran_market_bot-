/* app.js — رابط کاربری «رصد بازار»: انتخاب دارایی، بازه، نمودارها، رتبه‌بندی‌ها و گزارش خودکار */
(function () {
  'use strict';
  const C = window.MC && window.MC.core;
  let D = window.MC_DATA;
  if (!C || !D) { document.body.insertAdjacentHTML('afterbegin', '<p style="padding:20px;color:#fb7185">داده‌ها بارگذاری نشد (data.js پیدا نشد).</p>'); return; }
  C.init(D);

  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const COLORS = ['#ffd166', '#22d3ee', '#f472b6', '#a3e635', '#fb923c', '#a78bfa', '#34d399', '#60a5fa', '#f87171', '#c084fc', '#2dd4bf', '#fde047'];
  let A = D.assets;
  const SHORT = { idx_1450: 'شاخص کل', idx_1488: 'هم‌وزن', idx_1464: 'فرابورس', mac_usd: 'دلار', mac_gold18: 'طلا ۱۸', mac_coin: 'سکه', glo_gold_oz: 'انس طلا', glo_sp500: 'S&P 500', glo_btc: 'بیت‌کوین', glo_brent: 'نفت برنت', glo_nasdaq: 'نزدک', mac_mesghal: 'مثقال', mac_eur: 'یورو', glo_copper: 'مس' };
  const nameOf = k => { const a = A[k]; if (!a) return k; return SHORT[k] || (a.t === 'sym' ? a.sym : a.name); };
  const fullNameOf = k => { const a = A[k]; if (!a) return k; return a.t === 'sym' ? `${a.sym} — ${a.name}` : a.name; };
  const TYPE = { sym: ['نماد', 'purple', '🧩'], grp: ['صنعت', 'cyan', '🏭'], idx: ['شاخص', 'gold', '📈'], mac: ['طلا و ارز', 'gold', '🪙'], glo: ['بازار جهانی', 'pink', '🌍'] };
  const groupOf = gid => (D.groups || []).find(g => g.id === gid);
  const GLOBAL_KEYS = ['glo_sp500', 'glo_nasdaq', 'glo_dow', 'glo_dax', 'glo_ftse', 'glo_nikkei', 'glo_hangseng', 'glo_shanghai', 'glo_kospi', 'glo_bovespa', 'glo_stoxx', 'glo_gold_oz', 'glo_silver', 'glo_copper', 'glo_brent', 'glo_wti', 'glo_natgas', 'glo_dxy', 'glo_btc', 'glo_eth', 'glo_eurusd'].filter(k => A[k]);
  const MARKET_KEYS = ['idx_1450', 'idx_1488', 'idx_1464', 'mac_usd', 'mac_eur', 'mac_gold18', 'mac_coin', 'mac_mesghal', 'mac_tether',
    'glo_sp500', 'glo_nasdaq', 'glo_dow', 'glo_dax', 'glo_ftse', 'glo_nikkei', 'glo_hangseng', 'glo_gold_oz', 'glo_silver', 'glo_brent', 'glo_copper', 'glo_btc', 'glo_eth', 'glo_dxy'].filter(k => A[k]);
  const QUICK = ['sym_فولاد', 'idx_1450', 'mac_usd', 'mac_gold18', 'mac_coin', 'glo_gold_oz', 'glo_sp500', 'glo_btc'].filter(k => A[k]);
  const TYPE_ORDER = ['idx', 'mac', 'glo', 'grp', 'sym'];
  const TYPE_TITLE = { idx: 'شاخص‌های اصلی', mac: 'طلا، سکه و ارز', glo: 'بازارهای جهانی', grp: 'صنایع بورسی', sym: 'نمادهای بورس و فرابورس' };

  const state = {
    sel: A['sym_فولاد'] ? 'sym_فولاد' : Object.keys(A)[0],
    range: '5y', unit: 'rial', log: true,
    peers: {}, gPeers: {}, showAllGroup: false, showAllInd: false,
    colorMap: {}, chartData: null, gChartData: null,
  };
  const logger = [];
  const DAY = C.DAY;

  // ---------------------------------------------------------------- انتخاب‌ها
  function candidatePeers(sel) {
    const a = A[sel] || {};
    const list = [];
    if (a.t === 'sym' && a.grp && A[a.grp]) list.push(a.grp);
    for (const k of ['idx_1450', 'idx_1488', 'idx_1464', 'mac_usd', 'mac_gold18', 'mac_coin', 'mac_mesghal', 'mac_eur', 'glo_gold_oz', 'glo_sp500', 'glo_nasdaq', 'glo_btc', 'glo_brent', 'glo_copper']) if (A[k]) list.push(k);
    return list.filter((k, i) => k !== sel && list.indexOf(k) === i);
  }
  function defaultPeers(sel) {
    const a = A[sel] || {}; const on = {};
    const base = a.t === 'sym' && a.grp && A[a.grp] ? [a.grp] : [];
    const wanted = base.concat(['idx_1450', 'mac_usd', 'mac_gold18', 'glo_sp500']);
    const cands = new Set(candidatePeers(sel));
    for (const k of wanted) if (k !== sel && cands.has(k) && !on[k]) on[k] = true;
    if (!Object.keys(on).length) for (const k of candidatePeers(sel).slice(0, 3)) on[k] = true;
    return on;
  }
  function defaultGlobalPeers() {
    const on = {};
    for (const k of ['glo_sp500', 'glo_gold_oz', 'glo_brent', 'glo_btc']) if (A[k]) on[k] = true;
    if (A[state.sel] && A[state.sel].t === 'glo') on[state.sel] = true;
    return on;
  }

  function selectAsset(key, keepPeers) {
    if (!A[key]) return;
    state.sel = key;
    state.showAllGroup = false; state.showAllInd = false;
    if (!keepPeers) { state.peers = defaultPeers(key); state.gPeers = defaultGlobalPeers(); }
    closePicker();
    renderAll();
    try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch (e) { window.scrollTo(0, 0); }
  }

  // ---------------------------------------------------------------- رندر اصلی
  function renderAll() {
    state.colorMap = {};
    renderShell();
    renderOverview();
    renderInsights();
    renderChartCard();
    renderGroupCard();
    renderIndustriesCard();
    renderMarketsCard();
    renderGlobalCard();
    renderYearsCard();
    window.MC_APP = { state, selectAsset, renderAll, applyData, chart: LineChart, COLORS, nameOf, fullNameOf, groupOf, refreshCompare: renderAll };
  }

  // جایگزینی داده‌ی برنامه با نسخه‌ی تازه (دکمه‌ی به‌روزرسانی)
  function applyData(newD) {
    if (!newD || !newD.assets) return;
    D = newD; A = D.assets; window.MC_DATA = D;
    if (!A[state.sel]) state.sel = A['sym_فولاد'] ? 'sym_فولاد' : Object.keys(A)[0];
    C.init(D);
    state.peers = defaultPeers(state.sel);
    state.gPeers = defaultGlobalPeers();
    state.showAllGroup = false; state.showAllInd = false;
    state.colorMap = {};
    renderAll();
    if (window.MC_TABS && window.MC_TABS.refresh) { try { window.MC_TABS.refresh(); } catch (e) { console.warn(e); } }
  }

  function renderShell() {
    $('asOf').textContent = 'داده تا ' + C.dateFa(C.asOf());
    const a = A[state.sel];
    $('pickTxt').textContent = (TYPE[a.t] ? TYPE[a.t][2] + ' ' : '') + fullNameOf(state.sel);
    // چیپ‌های سریع
    $('quick').innerHTML = QUICK.map(k => `<button type="button" data-key="${esc(k)}" class="${k === state.sel ? 'on' : ''}"><i style="background:${colorFor(k)};color:${colorFor(k)}"></i>${esc(nameOf(k))}</button>`).join('');
    // بازه‌ها
    $('ranges').innerHTML = C.RANGES.map(r => `<button type="button" data-range="${r.key}" class="${r.key === state.range ? 'on' : ''}">${esc(r.label)}</button>`).join('');
    // سوییچ‌ها
    for (const b of $('unitSeg').querySelectorAll('button')) b.classList.toggle('on', b.dataset.unit === state.unit);
    for (const b of $('logSeg').querySelectorAll('button')) b.classList.toggle('on', (b.dataset.log === '1') === !!state.log);
    $('footSrc').textContent = `منابع: ${C.meta().source || '—'} — داده‌ی این نسخه تا ${C.dateFa(C.asOf())} — ساخته‌شده در ${C.fa(String(C.meta().built || '').slice(0, 16))}`;
  }

  function colorFor(k) {
    if (k === state.sel) return COLORS[0];
    if (!state.colorMap[k]) {
      const used = new Set(Object.values(state.colorMap));
      const c = COLORS.find(x => !used.has(x)) || COLORS[Object.keys(state.colorMap).length % COLORS.length];
      state.colorMap[k] = c;
    }
    return state.colorMap[k];
  }
  const resetColors = () => { state.colorMap = {}; };

  // ---------------------------------------------------------------- خلاصه (هیرو)
  function statSafe(key, unit, startIso) { try { return C.stat(key, state.range, unit, startIso); } catch (e) { return { ret: null }; } }
  function bestWorst(key, unit) {
    const y = C.yearly(key, unit);
    let best = null, worst = null;
    for (const [yr, r] of Object.entries(y)) {
      if (r == null || !isFinite(r)) continue;
      if (!best || r > best.r) best = { y: +yr, r };
      if (!worst || r < worst.r) worst = { y: +yr, r };
    }
    return { best, worst };
  }
  function rankInfo(key) {
    const a = A[key]; if (!a) return null;
    if (a.t === 'sym' && a.grp) {
      const rows = C.groupRank(a.grp, state.range, state.unit);
      const i = rows.findIndex(r => r.key === key);
      if (i < 0) return null;
      return { rank: i + 1, n: rows.length, what: 'در گروه ' + (groupOf(a.grp) || {}).name, rows };
    }
    if (a.t === 'grp') {
      const rows = C.industryRank(state.range, state.unit);
      const i = rows.findIndex(r => r.key === key);
      if (i < 0) return null;
      return { rank: i + 1, n: rows.length, what: 'بین گروه‌های بورسی', rows };
    }
    const cs = statSafe(key, state.unit).startIso;
    const rows = MARKET_KEYS.map(k => ({ key: k, st: statSafe(k, state.unit, cs) })).filter(r => r.st.ret != null && !r.st.partial).sort((x, y) => y.st.ret - x.st.ret);
    const i = rows.findIndex(r => r.key === key);
    return i >= 0 ? { rank: i + 1, n: rows.length, what: 'بین بازارهای رقیب' } : null;
  }

  function priceInfo(key) {
    const a = A[key];
    const s = C.unitSeries(key, 'rial');
    const last = s.length ? s[s.length - 1] : null;
    if (!last) return { title: '—', sub: '' };
    if (a.t === 'sym') return { title: C.fmtToman(a.price != null ? a.price : last[1]), sub: 'آخرین قیمت پایانی' };
    if (a.t === 'mac') return { title: C.fmtToman(last[1]), sub: 'آخرین قیمت (' + C.dateFa(last[0]) + ')' };
    if (a.t === 'grp' || a.t === 'idx') return { title: C.fmtNum(last[1], 0) + ' واحد', sub: 'پایانی ' + C.dateFa(last[0]) };
    return { title: C.fmtValue(a, last[1]), sub: 'آخرین داده ' + C.dateFa(last[0]) };
  }

  function renderOverview() {
    const key = state.sel, a = A[key];
    const st = statSafe(key, state.unit), stR = statSafe(key, 'rial'), stU = statSafe(key, 'usd');
    const { best, worst } = bestWorst(key, state.unit);
    const rk = rankInfo(key);
    const pr = priceInfo(key);
    const t = TYPE[a.t] || ['دارایی', '', '📌'];
    const grpName = a.t === 'sym' && a.grp && groupOf(a.grp) ? groupOf(a.grp).name : '';
    const R = C.range(state.range);
    const unitLbl = state.unit === 'rial' ? 'ریال' : 'دلار';
    const subBits = [`<span class="tag ${t[1]}">${t[2]} ${t[0]}</span>`];
    if (grpName) subBits.push(`<span class="tag cyan">🏭 ${esc(grpName)}</span>`);
    if (a.t === 'sym') {
      if (a.market) subBits.push(`<span class="tag">${esc(a.market)}</span>`);
      if (a.mcap) subBits.push(`<span class="tag">ارزش بازار ${esc(C.fmtToman(a.mcap))}</span>`);
    }
    if (a.from && a.t === 'sym') subBits.push(`<span class="tag">سابقه از ${esc(C.dateFa(a.from))}</span>`);
    if (a.t === 'glo') subBits.push(`<span class="tag pink">به دلار آمریکا</span>`);
    const partial = st.partial ? `<div class="note">⚠️ سابقه‌ی این دارایی از ${esc(C.dateFa(st.startIso))} شروع می‌شود؛ محاسبه از همین تاریخ است.</div>` : '';
    const cagrSub = st.cagr == null ? 'بازه کوتاه‌تر از یک ماه' : `میانگین سالانه از ${C.dateFa(st.startIso)}`;
    const vsUsdSub = a.t === 'glo' ? 'ذاتی؛ دارایی دلاری است' : state.unit === 'rial' ? 'قدرت خرید دلاری' : 'بر حسب دلار';
    $('overview').innerHTML = `
      <div class="hero-top">
        <div>
          <h3 class="hero-name">${esc(a.t === 'sym' ? a.sym : a.name)}</h3>
          <div class="hero-sub">${subBits.join('')}</div>
          ${a.t === 'sym' ? `<div class="hero-sub" style="margin-top:4px">${esc(a.name)}</div>` : ''}
        </div>
        <div class="hero-price"><b>${esc(pr.title)}</b><small>${esc(pr.sub)}</small></div>
      </div>
      <div class="kpis">
        <div class="kpi hl ${st.ret > 0 ? 'up' : st.ret < 0 ? 'dn' : ''}">
          <div class="k">🚀 بازده ${esc(R.label)} (${unitLbl})</div>
          <div class="v">${C.fmtPct(st.ret)}</div>
          <div class="s">${C.fmtX(st.ret == null ? null : 1 + st.ret)} رشد · از ${C.dateFa(st.startIso || C.asOf())}</div>
        </div>
        <div class="kpi ${st.cagr > 0 ? 'up' : st.cagr < 0 ? 'dn' : ''}">
          <div class="k">📈 بازده سالانه</div>
          <div class="v">${st.cagr == null ? '—' : C.fmtPct(st.cagr)}</div>
          <div class="s">${esc(cagrSub)}</div>
        </div>
        <div class="kpi cyan ${stU.ret > 0 ? '' : stU.ret < 0 ? 'dn' : ''}">
          <div class="k">💵 بازده به دلار</div>
          <div class="v" style="${stU.ret > 0 ? 'color:var(--cyan)' : stU.ret < 0 ? 'color:var(--dn)' : ''}">${C.fmtPct(stU.ret)}</div>
          <div class="s">${esc(vsUsdSub)}</div>
        </div>
        <div class="kpi pink">
          <div class="k">📉 بیشترین افت از سقف</div>
          <div class="v" style="color:${st.mdd < -0.05 ? 'var(--dn)' : 'var(--txt)'}">${st.mdd == null ? '—' : C.fmtPct(st.mdd)}</div>
          <div class="s">${st.mdd ? `${C.dateShort(st.mddPeak)} ← ${C.dateShort(st.mddTrough)}` : '—'}</div>
        </div>
        <div class="kpi gold">
          <div class="k">🏆 بهترین سال (کل تاریخ)</div>
          <div class="v">${best ? C.fmtPct(best.r, 0) : '—'}</div>
          <div class="s">${best ? 'سال ' + C.fa(best.y) : '—'}</div>
        </div>
        <div class="kpi violet">
          <div class="k">🪨 بدترین سال (کل تاریخ)</div>
          <div class="v" style="color:${worst && worst.r < 0 ? 'var(--dn)' : 'var(--violet)'}">${worst ? C.fmtPct(worst.r, 0) : '—'}</div>
          <div class="s">${worst ? 'سال ' + C.fa(worst.y) : '—'}</div>
        </div>
        ${rk ? `<div class="kpi">
          <div class="k">🥇 رتبه (${esc(rk.what)})</div>
          <div class="v">${C.fa(rk.rank)} <small style="font-size:11px;color:var(--mut)">از ${C.fa(rk.n)}</small></div>
          <div class="s">${rk.rank <= 3 ? 'در صدر جدول 🎉' : rk.rank > rk.n - 3 ? 'انتهای جدول' : 'میانه‌ی جدول'} · بازده ${unitLbl}</div>
        </div>` : ''}
      </div>${partial}`;
  }

  // ---------------------------------------------------------------- نکته‌های مهم (خودکار)
  function verdict(rSel, rOther) {
    if (rSel == null || rOther == null) return '';
    if (Math.abs(rSel - rOther) < 0.01) return 'تقریباً برابر';
    return rSel > rOther ? `<b class="up">بهتر</b> عمل کرد` : `<b class="dn">عقب ماند</b>`;
  }
  function corrWord(c) {
    if (c == null) return null;
    const a = Math.abs(c);
    const w = a >= 0.7 ? 'بالا' : a >= 0.4 ? 'متوسط' : a >= 0.15 ? 'کم' : 'نزدیک صفر';
    return c > 0 ? `مثبت ${w}` : c < 0 ? `منفی ${w}` : 'صفر';
  }
  function renderInsights() {
    const key = state.sel, a = A[key], R = C.range(state.range);
    const st = statSafe(key, state.unit), stR = statSafe(key, 'rial'), stU = statSafe(key, 'usd');
    const nm = esc(a.t === 'sym' ? a.sym : a.name);
    const items = [];
    const add = (tone, icon, html) => items.push(`<div class="ins ${tone}"><span class="ii">${icon}</span><div>${html}</div></div>`);
    if (st.ret == null) { add('warn', '⚠️', 'برای این دارایی در این بازه داده‌ای نیست.'); $('insights').innerHTML = items.join(''); return; }
    const startF = esc(C.dateFa(st.startIso));
    const cs = st.startIso;   // شروع مشترک برای مقایسه‌ی منصفانه
    const cmp = (k, unit) => statSafe(k, unit, cs);
    // ۱) رشد کلی
    const dirTone = st.ret >= 0 ? 'good' : 'bad';
    add(dirTone, st.ret >= 0 ? '🚀' : '📉', `در ${esc(R.label)} اخیر (از ${startF})، <b>${nm}</b> بازده <b class="${st.ret >= 0 ? 'up' : 'dn'}">${C.fmtPct(st.ret)}</b> داشت؛ یعنی هر ۱ واحد ${a.t === 'sym' || a.t === 'grp' || a.t === 'idx' || a.t === 'mac' ? 'تومان' : 'دلار'} شده <b>${C.fmtX(1 + st.ret)}</b>.`);
    // ۲) دلار
    const usdSt = cmp('mac_usd', 'rial');
    if (key === 'mac_usd') add('info', '💵', `<b>دلار آمریکا</b> در این بازه ${C.fmtPct(usdSt.ret)} تغییر کرد (${C.fmtX(1 + (usdSt.ret || 0))}).`);
    else if (a.t === 'glo') add('info', '💵', `این بازار به دلار است؛ بازده دلاری آن ${C.fmtPct(stU.ret)} و معادل <b>ریالی</b> آن (با رشد دلار ${C.fmtPct(usdSt.ret)}) <b>${C.fmtPct(stR.ret)}</b> بود.`);
    else if (state.unit === 'usd') add('info', '💵', `این دارایی به دلار سنجیده شده؛ در همین بازه <b>دلار آزاد</b> ${C.fmtPct(usdSt.ret)} تغییر کرد و بازده دلاری ${nm} <b>${C.fmtPct(stU.ret)}</b> بود (${C.fmtX(1 + (stU.ret || 0))} به دلار).`);
    else add('info', '💵', `در همین بازه <b>دلار آزاد</b> ${C.fmtPct(usdSt.ret)} رشد کرد؛ پس ${nm} به دلار <b class="${stU.ret >= 0 ? 'up' : 'dn'}">${C.fmtPct(stU.ret)}</b> بازده داشت؛ یعنی هر ۱ دلار سرمایه‌گذاری شده <b>${C.fmtX(1 + (stU.ret || 0))}</b> به دلار.`);
    // ۳) مقایسه با شاخص کل و همگروه
    const ted = cmp('idx_1450', state.unit);
    const bits = [];
    if (key !== 'idx_1450' && ted.ret != null) bits.push(`<b>شاخص کل</b> ${C.fmtPct(ted.ret)}`);
    if (a.t === 'sym' && a.grp && key !== a.grp && A[a.grp]) {
      const g = cmp(a.grp, state.unit); const gn = groupOf(a.grp) ? groupOf(a.grp).name : 'گروه';
      if (g.ret != null) bits.push(`<b>شاخص هم‌گروه</b> (${esc(gn)}) ${C.fmtPct(g.ret)}`);
    }
    if (bits.length) {
      const other = key === 'idx_1450' ? cmp('idx_1488', state.unit) : ted;
      add(st.ret >= (other.ret || 0) ? 'good' : 'bad', '⚖️', `در مقایسه با ${bits.join(' و ')}، ${nm} ${verdict(st.ret, other.ret)}.`);
    }
    // ۴) طلا و سکه
    const gold = cmp('mac_gold18', state.unit), coin = cmp('mac_coin', state.unit);
    if (key !== 'mac_gold18' && key !== 'mac_coin' && gold.ret != null) {
      bits.length = 0;
      bits.push(`<b>طلای ۱۸ عیار</b> ${C.fmtPct(gold.ret)}`);
      if (coin.ret != null) bits.push(`<b>سکه‌ی امامی</b> ${C.fmtPct(coin.ret)}`);
      if (!gold.partial) add(st.ret >= (gold.ret || 0) ? 'good' : 'warn', '🪙', `در برابر طلا و سکه: ${bits.join('، ')}؛ ${nm} ${verdict(st.ret, gold.ret)}.`);
    }
    // ۵) بهترین و بدترین سال و افت
    const { best, worst } = bestWorst(key, state.unit);
    if (best && worst) add('info', '🗓️', `بهترین سال ${nm}: <b>${C.fa(best.y)}</b> با <b class="up">${C.fmtPct(best.r, 0)}</b> · بدترین سال: <b>${C.fa(worst.y)}</b> با <b class="dn">${C.fmtPct(worst.r, 0)}</b>.`);
    if (st.mdd != null && st.mdd < -0.03) add('bad', '🕳️', `سخت‌ترین افت ${nm} در این بازه <b class="dn">${C.fmtPct(st.mdd)}</b> بود: از ${esc(C.dateFa(st.mddPeak))} تا ${esc(C.dateFa(st.mddTrough))}.`);
    // ۶) همبستگی
    const ct = C.corr(key, 'idx_1450', state.range), cu = C.corr(key, 'mac_usd', state.range);
    const cb = [];
    if (key !== 'idx_1450' && ct != null) cb.push(`با شاخص کل <b>${C.fa(ct.toFixed(2))}</b> (${corrWord(ct)})`);
    if (key !== 'mac_usd' && cu != null) cb.push(`با دلار <b>${C.fa(cu.toFixed(2))}</b> (${corrWord(cu)})`);
    if (cb.length) add('info', '🔗', `همبستگی بازده ماهانه: ${cb.join('، ')}.`);
    // ۷) رتبه در گروه/بازار
    const rk = rankInfo(key);
    if (rk && rk.rank) {
      if (Array.isArray(rk.rows) && rk.rows.length > 2) {
        const top = rk.rows[0], bot = rk.rows[rk.rows.length - 1];
        const isGrp = A[key].t === 'grp';
        add('warn', '🏆', `رتبه‌ی ${nm} ${esc(rk.what)}: <b>${C.fa(rk.rank)}</b> از ${C.fa(rk.n)}. بیشترین رشد: <b>${esc(isGrp ? top.name : top.sym)}</b> (${C.fmtPct(top.ret, 0)}) · کمترین رشد: <b>${esc(isGrp ? bot.name : bot.sym)}</b> (${C.fmtPct(bot.ret, 0)}).`);
      } else add('warn', '🏆', `رتبه‌ی ${nm} ${esc(rk.what)}: <b>${C.fa(rk.rank)}</b> از ${C.fa(rk.n)} (بر اساس بازده ${state.unit === 'rial' ? 'ریالی' : 'دلاری'} این بازه).`);
    }
    $('insights').innerHTML = items.join('');
    logger.length = 0;
  }

  // ---------------------------------------------------------------- نمودار خطی (Canvas)
  function LineChart(canvas, tip) {
    const self = { cfg: null, hover: null, geo: null };
    const ctx = canvas.getContext('2d');
    const fmtTick = v => {
      if (v >= 1000) return C.fa((v / 1000).toLocaleString('en-US', { maximumFractionDigits: 1 })) + ' هزار';
      if (v >= 10) return C.fa(Math.round(v).toLocaleString('en-US')).replace(/,/g, '٬');
      return C.fa(v.toFixed(1));
    };
    function draw() {
      const cfg = self.cfg; if (!cfg) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const W = canvas.clientWidth || 320, H = canvas.clientHeight || 280;
      if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) { canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      const pad = { l: 8, r: W < 420 ? 46 : 54, t: 12, b: 26 };
      const pw = W - pad.l - pad.r, ph = H - pad.t - pad.b;
      const t0 = cfg.t0, t1 = cfg.t1, span = Math.max(1, t1 - t0);
      let lo = Infinity, hi = -Infinity;
      for (const s of cfg.series) for (const p of s.pts) { if (p[1] < lo) lo = p[1]; if (p[1] > hi) hi = p[1]; }
      if (!isFinite(lo) || !isFinite(hi)) { self.geo = null; return; }
      if (hi - lo < 1e-9) { hi *= 1.05; lo *= 0.95; if (lo === hi) { lo = 90; hi = 110; } }
      const log = cfg.log && lo > 0;
      const yLo = log ? lo / 1.06 : lo - (hi - lo) * 0.05, yHi = log ? hi * 1.06 : hi + (hi - lo) * 0.05;
      const xOf = ms => pad.l + ((ms - t0) / span) * pw;
      const yOf = v => log ? pad.t + (1 - (Math.log(v) - Math.log(yLo)) / (Math.log(yHi) - Math.log(yLo))) * ph
        : pad.t + (1 - (v - yLo) / (yHi - yLo)) * ph;
      // خطوط راهنما و محورها
      const ticks = [];
      if (log) {
        const p0 = Math.floor(Math.log10(yLo)), p1 = Math.ceil(Math.log10(yHi));
        for (let p = p0; p <= p1; p++) for (const m of [1, 1.5, 2, 3, 5, 7]) {
          const v = m * Math.pow(10, p); if (v >= yLo && v <= yHi) ticks.push(v);
        }
        if (ticks.length > 7) { const step = Math.ceil(ticks.length / 6); for (let i = ticks.length - 1; i >= 0; i--) if (i % step) ticks.splice(i, 1); }
      } else {
        const raw = (yHi - yLo) / 4, mag = Math.pow(10, Math.floor(Math.log10(raw || 1))), nrm = raw / mag;
        const step = (nrm < 1.5 ? 1 : nrm < 3 ? 2 : nrm < 7 ? 5 : 10) * mag;
        for (let v = Math.ceil(yLo / step) * step; v <= yHi; v += step) ticks.push(v);
      }
      ctx.font = '10.5px system-ui, Tahoma, sans-serif';
      ctx.textBaseline = 'middle';
      for (const v of ticks) {
        const y = yOf(v); if (y < pad.t - 2 || y > H - pad.b + 2) continue;
        ctx.strokeStyle = 'rgba(255,255,255,.075)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(W - pad.r, y); ctx.stroke();
        ctx.fillStyle = '#93a0c0'; ctx.textAlign = 'right'; ctx.fillText(fmtTick(v), W - 4, y);
      }
      // ۱۰۰ به‌عنوان خط پایه
      if (ticks.length === 0 || !ticks.some(v => Math.abs(v - 100) < 1)) {
        const y = yOf(100);
        if (y > pad.t && y < H - pad.b) {
          ctx.setLineDash([4, 4]); ctx.strokeStyle = 'rgba(255,255,255,.22)';
          ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(W - pad.r, y); ctx.stroke(); ctx.setLineDash([]);
          ctx.fillStyle = '#93a0c0'; ctx.textAlign = 'right'; ctx.fillText('۱۰۰', W - 4, y);
        }
      }
      // تاریخ‌ها
      const days = span / DAY;
      const nX = W < 420 ? 3 : 5;
      ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'center'; ctx.fillStyle = '#93a0c0';
      for (let i = 0; i < nX; i++) {
        const ms = t0 + span * i / (nX - 1);
        const iso = C.msIso(ms); const j = C.jOf(iso);
        const lbl = days <= 150 ? `${C.fa(j[2])} ${C.MONTHS[j[1] - 1]}` : days <= 500 ? `${C.MONTHS[j[1] - 1]} ${C.fa(String(j[0]).slice(2))}` : `${C.MONTHS[j[1] - 1]} ${C.fa(j[0])}`;
        const x = i === 0 ? pad.l + 14 : i === nX - 1 ? W - pad.r - 16 : xOf(ms);
        ctx.fillText(lbl, x, H - 8);
      }
      // خط‌ها (سری انتخاب‌شده آخر تا رو باشد)
      const ordered = cfg.series.slice().sort((a, b) => (a.key === cfg.selKey ? 1 : 0) - (b.key === cfg.selKey ? 1 : 0));
      for (const s of ordered) {
        if (!s.pts.length) continue;
        ctx.strokeStyle = s.color; ctx.lineWidth = s.key === cfg.selKey ? 3 : 1.9; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
        ctx.globalAlpha = s.key === cfg.selKey ? 1 : 0.92;
        if (s.key === cfg.selKey) { ctx.shadowColor = s.color; ctx.shadowBlur = 10; } else { ctx.shadowBlur = 0; }
        ctx.beginPath();
        let started = false, lastX = -1e9, lastY = 0;
        for (const p of s.pts) {
          if (p[0] < t0 || p[0] > t1) continue;
          const x = xOf(p[0]), y = yOf(p[1]);
          if (!started) { ctx.moveTo(x, y); started = true; } else ctx.lineTo(x, y);
          lastX = x; lastY = y;
        }
        ctx.stroke(); ctx.shadowBlur = 0; ctx.globalAlpha = 1;
        if (started) { ctx.fillStyle = s.color; ctx.beginPath(); ctx.arc(lastX, lastY, s.key === cfg.selKey ? 3.4 : 2.4, 0, 7); ctx.fill(); }
      }
      self.geo = { W, H, pad, pw, ph, t0, t1, xOf, yOf };
      // اگر ماوس روی نمودار است، نشانگر را دوباره بکش
      if (self.hover != null) drawHover(self.hover);
    }
    function drawHover(px) {
      const cfg = self.cfg, g = self.geo; if (!cfg || !g) return;
      const { pad, pw, t0, t1, xOf, W, H } = g;
      const cx = Math.max(pad.l, Math.min(W - pad.r, px));
      const ms = t0 + ((cx - pad.l) / pw) * (t1 - t0);
      const rows = [];
      let nearestMs = null;
      for (const s of cfg.series) {
        if (!s.pts.length) continue;
        let best = null, bd = Infinity;
        for (const p of s.pts) { const d = Math.abs(p[0] - ms); if (d < bd) { bd = d; best = p; } }
        if (best && bd <= (t1 - t0) * 0.06 + DAY * 2) {
          rows.push({ s, p: best });
          if (nearestMs == null || bd < Math.abs(nearestMs - ms)) nearestMs = best[0];
        }
      }
      if (!rows.length) { tip.classList.remove('show'); return; }
      const hx = xOf(nearestMs);
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,.3)'; ctx.lineWidth = 1; ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.moveTo(hx, pad.t); ctx.lineTo(hx, H - pad.b); ctx.stroke(); ctx.setLineDash([]);
      for (const r of rows) {
        const x = xOf(r.p[0]), y = g.yOf(r.p[1]);
        ctx.fillStyle = r.s.color; ctx.beginPath(); ctx.arc(x, y, r.s.key === cfg.selKey ? 4.5 : 3.5, 0, 7); ctx.fill();
        ctx.lineWidth = 1.5; ctx.strokeStyle = '#0b1020'; ctx.stroke();
      }
      ctx.restore();
      const iso = C.msIso(nearestMs);
      rows.sort((a, b) => b.p[1] - a.p[1]);
      const html = `<div class="t-date">${esc(C.dateFa(iso))}</div>` + rows.slice(0, 6).map(r => {
        const ch = r.p[1] / 100 - 1;
        return `<div class="t-row"><span><i style="background:${r.s.color}"></i>${esc(r.s.label)}</span><b>${C.fmtNum(r.p[1], r.p[1] < 10 ? 1 : 0)} <small style="color:${ch >= 0 ? 'var(--up)' : 'var(--dn)'}">${C.fmtPct(ch, 0)}</small></b></div>`;
      }).join('');
      tip.innerHTML = html; tip.classList.add('show');
      const tw = tip.offsetWidth || 170, th = tip.offsetHeight || 80;
      let left = px + 14; if (left + tw > W - 4) left = px - tw - 14; if (left < 4) left = 4;
      let top = 8; if (top + th > H - 4) top = Math.max(4, H - th - 4);
      tip.style.left = left + 'px'; tip.style.top = top + 'px';
    }
    canvas.addEventListener('pointermove', ev => {
      if (!self.geo) return;
      const rect = canvas.getBoundingClientRect();
      const px = ev.clientX - rect.left;
      self.hover = px; drawHover(px);
    });
    canvas.addEventListener('pointerleave', () => { self.hover = null; tip.classList.remove('show'); draw(); });
    canvas.addEventListener('pointerdown', ev => {
      if (!self.geo) return;
      const rect = canvas.getBoundingClientRect();
      self.hover = ev.clientX - rect.left; drawHover(self.hover);
    });
    self.set = cfg => { self.cfg = cfg; self.hover = null; tip.classList.remove('show'); draw(); };
    self.redraw = draw;
    return self;
  }

  // ساخت سری‌های نمودار: شروع از لحظه‌ی مبنای دارایی انتخاب‌شده، همه = ۱۰۰
  function buildChart(keys, unit, anchorKey) {
    const R = C.range(state.range), endIso = C.asOf();
    const anchor = C.stat(anchorKey, state.range, unit);
    let startIso = anchor.startIso || C.msIso(C.isoMs(endIso) - R.days * DAY);
    if (!A[anchorKey]) startIso = C.msIso(C.isoMs(endIso) - R.days * DAY);
    const t0 = C.isoMs(startIso), t1 = C.isoMs(endIso);
    const out = [];
    for (const k of keys) {
      if (!A[k]) continue;
      const s = C.unitSeries(k, unit);
      const base = C.at(s, startIso); if (!base || !(base[1] > 0)) continue;
      const pts = [];
      for (const p of s) {
        if (p[0] < base[0] || p[0] > endIso) continue;
        pts.push([C.isoMs(p[0]), p[1] / base[1] * 100]);
      }
      if (pts.length < 1) continue;
      out.push({ key: k, label: nameOf(k), color: null, pts, baseIso: base[0] });
    }
    return { series: out, t0: C.isoMs(startIso), t1, startIso };
  }

  let mainChart = null, globalChart = null;

  function renderChartCard() {
    if (!mainChart) mainChart = LineChart($('chart'), $('tip'));
    resetColors();
    const sel = state.sel;
    const cands = candidatePeers(sel);
    // اطمینان از این‌که چیپ‌ها فقط کلیدهای موجود را دارند
    for (const k of Object.keys(state.peers)) if (!A[k] || k === sel) delete state.peers[k];
    const active = [sel].concat(cands.filter(k => state.peers[k]));
    const data = buildChart(active, state.unit, sel);
    data.selKey = sel;
    data.log = !!state.log;
    for (const s of data.series) s.color = colorFor(s.key);
    state.chartData = data;
    $('peers').innerHTML = [
      `<button type="button" class="on" disabled style="cursor:default;border-color:${COLORS[0]}"><i style="background:${COLORS[0]};color:${COLORS[0]}"></i>${esc(nameOf(sel))}</button>`,
      ...cands.map(k => {
        const on = !!state.peers[k], col = colorFor(k);
        return `<button type="button" data-peer="${esc(k)}" class="${on ? 'on' : 'off'}"><i style="background:${on ? col : '#64748b'};color:${on ? col : '#64748b'}"></i>${esc(nameOf(k))}</button>`;
      })
    ].join('');
    mainChart.set(data);
    const R = C.range(state.range);
    $('chartNote').innerHTML = `همه‌ی خطوط از ${esc(C.dateFa(data.startIso))} = ۱۰۰ شروع می‌شوند (بازه‌ی ${esc(R.label)}). ` +
      (state.unit === 'rial' ? 'دارایی‌های دلاری با دلار آزاد به تومان تبدیل شده‌اند.' : 'دارایی‌های ریالی بر دلار تقسیم شده‌اند تا قدرت خرید دلاری دیده شود.') +
      ` ${state.log ? 'مقیاس لگاریتمی است؛ یعنی هر درصد رشد، فاصله‌ی یکسان دارد.' : 'مقیاس خطی است.'} برای تغییر واحد یا افزودن/حذف خط، دکمه‌ها را بزنید.`;
  }

  // ---------------------------------------------------------------- هم‌گروهی‌ها
  function barRowHTML(r, maxAbs, opts) {
    opts = opts || {};
    const w = maxAbs > 0 ? Math.max(2, Math.min(100, Math.abs(r.ret) / maxAbs * 100)) : 0;
    const neg = r.ret < 0;
    const medal = opts.rank ? (r.rank === 1 ? '🥇' : r.rank === 2 ? '🥈' : r.rank === 3 ? '🥉' : `<span class="rank-num">${C.fa(r.rank)}</span>`) : '';
    return `<div class="bar-row ${opts.sel ? 'sel' : ''}" ${opts.key ? `data-key="${esc(opts.key)}"` : ''} style="cursor:${opts.key ? 'pointer' : 'default'}">
      ${opts.rank ? medal : ''}
      <span class="bl">${esc(opts.label)}${opts.sub ? ` <small>${esc(opts.sub)}</small>` : ''}</span>
      <span class="bar-track"><i class="${neg ? 'neg' : ''}" style="width:${w}%"></i></span>
      <span class="bv ${neg ? 'dn' : 'up'}">${C.fmtPct(r.ret)}</span>
    </div>`;
  }
  function renderGroupCard() {
    const key = state.sel, a = A[key];
    const gid = a.t === 'sym' ? a.grp : a.t === 'grp' ? key : null;
    const card = $('groupCard');
    if (!gid || !groupOf(gid)) { card.classList.add('hidden'); return; }
    card.classList.remove('hidden');
    const g = groupOf(gid);
    const rows = C.groupRank(gid, state.range, state.unit);
    const excluded = Math.max(0, (g.syms || []).length - rows.length);
    $('groupTitle').textContent = `هم‌گروهی‌ها در «${g.name}» — ${C.range(state.range).label} (${state.unit === 'rial' ? 'ریالی' : 'دلاری'})`;
    if (!rows.length) {
      $('groupBody').innerHTML = `<p class="note">هیچ نمادی از این گروه سابقه‌ی کامل بازه‌ی ${esc(C.range(state.range).label)} را ندارد (سابقه‌ی نمادها در منبع رایگان bourseeye بین ۵ تا ۱۰ سال است). بازه‌ی کوتاه‌تری مثل ۳ یا ۵ سال انتخاب کن.</p>`;
      return;
    }
    const idx = statSafe(gid, state.unit);
    const selRow = rows.find(r => r.key === key);
    const top = rows[0], bot = rows[rows.length - 1];
    const maxAbs = Math.max(...rows.map(r => Math.abs(r.ret))) || 1;
    const pick = new Map();
    rows.slice(0, 7).forEach(r => pick.set(r.key, r));
    if (selRow && !pick.has(selRow.key)) pick.set(selRow.key, selRow);
    rows.slice(-4).forEach(r => pick.set(r.key, r));
    const mainRows = [...pick.values()].sort((x, y) => x.rank - y.rank);
    const list = state.showAllGroup ? rows : mainRows;
    const body = `
      <div class="group-summary">
        <span class="pill top">🥇 بیشترین رشد: <b>${esc(top.sym)}</b> ${C.fmtPct(top.ret)}</span>
        <span class="pill bot">📉 کمترین رشد: <b>${esc(bot.sym)}</b> ${C.fmtPct(bot.ret)}</span>
        <span class="pill">🏭 شاخص گروه: <b>${C.fmtPct(idx.ret)}</b></span>
        ${selRow ? `<span class="pill">📍 رتبه‌ی ${a.t === 'sym' ? esc(a.sym) : 'گروه'}: <b>${C.fa(selRow.rank)}</b> از ${C.fa(rows.length)}</span>` : ''}
        <span class="pill">${C.fa(rows.length)} نماد</span>
      </div>
      <div class="bars ${state.showAllGroup ? 'scroll' : ''}" ${state.showAllGroup ? 'style="max-height:430px;overflow:auto"' : ''}>
        ${list.map(r => barRowHTML(r, maxAbs, { rank: true, key: r.key, sel: r.key === key, label: r.sym, sub: r.name && r.name !== r.sym ? r.name.slice(0, 26) : '' })).join('')}
      </div>
      ${rows.length > mainRows.length ? `<div class="bar-more"><button type="button" class="btn-more" id="grpMore">${state.showAllGroup ? 'بستن لیست کامل' : `نمایش همه‌ی ${C.fa(rows.length)} نماد گروه`}</button></div>` : ''}
      <p class="note">روی هر نماد بزن تا انتخاب شود. بازده‌ها از قیمت‌های تعدیل‌شده‌اند (اثر افزایش سرمایه و سود نقدی حذف شده). ${excluded ? `${C.fa(excluded)} نماد دیگر این گروه سابقه‌ی کامل این بازه را ندارند و در رتبه‌بندی نیستند (سابقه‌ی نمادها در منبع رایگان bourseeye بین ۵ تا ۱۰ سال است).` : 'نمادهایی که در این بازه معامله یا داده نداشته‌اند در رتبه‌بندی نیستند.'}</p>`;
    $('groupBody').innerHTML = body;
    const btn = $('grpMore'); if (btn) btn.onclick = () => { state.showAllGroup = !state.showAllGroup; renderGroupCard(); };
  }

  // ---------------------------------------------------------------- گروه‌های بورسی
  function renderIndustriesCard() {
    const rows = C.industryRank(state.range, state.unit);
    if (!rows.length) { $('indBody').innerHTML = '<p class="note">داده‌ای نیست.</p>'; return; }
    const a = A[state.sel];
    const myGid = a.t === 'sym' ? a.grp : a.t === 'grp' ? state.sel : null;
    const myRow = rows.find(r => r.key === myGid);
    $('indTitle').textContent = `گروه‌های بورسی — ${C.range(state.range).label} (${state.unit === 'rial' ? 'ریالی' : 'دلاری'})`;
    const top = rows[0], bot = rows[rows.length - 1];
    const maxAbs = Math.max(...rows.map(r => Math.abs(r.ret))) || 1;
    const pick = new Map();
    rows.slice(0, 8).forEach(r => pick.set(r.key, r));
    if (myRow) pick.set(myRow.key, myRow);
    rows.slice(-3).forEach(r => pick.set(r.key, r));
    const mainRows = [...pick.values()].sort((x, y) => x.rank - y.rank);
    const list = state.showAllInd ? rows : mainRows;
    $('indBody').innerHTML = `
      <div class="group-summary">
        <span class="pill top">🥇 بهترین گروه: <b>${esc(top.name)}</b> ${C.fmtPct(top.ret)}</span>
        <span class="pill bot">📉 بدترین گروه: <b>${esc(bot.name)}</b> ${C.fmtPct(bot.ret)}</span>
        ${myRow ? `<span class="pill">📍 رتبه‌ی گروه تو: <b>${C.fa(myRow.rank)}</b> از ${C.fa(rows.length)}</span>` : ''}
        <span class="pill">${C.fa(rows.length)} صنعت</span>
      </div>
      <div class="bars ${state.showAllInd ? 'scroll' : ''}" ${state.showAllInd ? 'style="max-height:430px;overflow:auto"' : ''}>
        ${list.map(r => barRowHTML(r, maxAbs, { rank: true, key: r.key, sel: r.key === myGid, label: r.name })).join('')}
      </div>
      ${rows.length > mainRows.length ? `<div class="bar-more"><button type="button" class="btn-more" id="indMore">${state.showAllInd ? 'بستن لیست کامل' : `نمایش همه‌ی ${C.fa(rows.length)} گروه بورسی`}</button></div>` : ''}
      <p class="note">هر گروه با شاخص صنعت خودش سنجیده می‌شود. روی هر گروه بزن تا تاریخچه و نمادهایش را ببینی. یکی از بهترین راه‌ها برای فهمیدن «پول کجا رفته» مقایسه‌ی همین جدول در بازه‌های مختلف است.</p>`;
    const btn = $('indMore'); if (btn) btn.onclick = () => { state.showAllInd = !state.showAllInd; renderIndustriesCard(); };
  }

  // ---------------------------------------------------------------- بازارهای رقیب
  function tableRow(key, cols) {
    const a = A[key]; const selCls = key === state.sel ? ' class="sel"' : '';
    return `<tr${selCls} data-key="${esc(key)}" style="cursor:pointer">${cols}</tr>`;
  }
  function renderMarketsCard() {
    const sel = state.sel;
    const cs = statSafe(sel, state.unit).startIso || null;
    const list = MARKET_KEYS.filter(k => statSafe(k, 'rial', cs).ret != null);
    const rows = list.map(k => {
      const a = A[k];
      return { k, a, stR: statSafe(k, 'rial', cs), stU: statSafe(k, 'usd', cs), c: k === sel ? null : C.corr(sel, k, state.range) };
    });
    const iran = rows.filter(r => r.a.t !== 'glo'), glob = rows.filter(r => r.a.t === 'glo');
    const rowHTML = r => {
      const cls = v => v > 0 ? 'up' : v < 0 ? 'dn' : '';
      return `<tr class="${r.k === sel ? 'sel' : ''}" data-key="${esc(r.k)}" style="cursor:pointer">
        <td><span class="nm"><i style="background:${colorFor(r.k)};color:${colorFor(r.k)}"></i>${esc(nameOf(r.k))}${r.k === sel ? ' <small>◀ انتخاب</small>' : ''}${r.stR.partial ? ' <small title="سابقه‌ی کامل این بازه را ندارد">*</small>' : ''}</span></td>
        <td class="num ${cls(r.stR.ret)}">${C.fmtPct(r.stR.ret)}</td>
        <td class="num ${cls(r.stU.ret)}">${C.fmtPct(r.stU.ret)}</td>
        <td class="num">${r.stR.cagr == null ? '—' : C.fmtPct(r.stR.cagr, 1)}</td>
        <td class="num dn">${C.fmtPct(r.a.t === 'glo' ? r.stU.mdd : r.stR.mdd, 0)}</td>
        <td class="num">${r.c == null ? '—' : `<span class="score ${Math.abs(r.c) >= 0.5 ? (r.c > 0 ? 'up' : 'dn') : 'mid'}">${C.fa(r.c.toFixed(2))}</span>`}</td>
      </tr>`;
    };
    const head = `<tr>
      <th>بازار</th>
      <th class="num">بازده ${esc(C.range(state.range).label)} (ریالی)</th>
      <th class="num" title="بازده بر حسب دلار آمریکا">به دلار</th>
      <th class="num">سالانه (ریالی)</th>
      <th class="num">بیشترین افت</th>
      <th class="num">همبستگی با انتخاب</th>
    </tr>`;
    $('marketsBody').innerHTML = `
      <p class="note" style="margin:0 0 8px">همه‌ی اعداد از ${esc(C.dateFa(cs || C.asOf()))} (شروع بازه‌ی انتخاب) تا ${esc(C.dateFa(C.asOf()))} حساب شده‌اند تا مقایسه منصفانه باشد؛ * یعنی آن بازار سابقه‌ی کامل این بازه را ندارد و از شروع خودش حساب شده. «ریالی» برای بازارهای ایران بازده تومانی و برای بازارهای جهانی معادل تومانی با دلار آزاد است. «به دلار» برای دارایی‌های ایرانی قدرت خرید دلاری و برای بازارهای جهانی بازده دلاری خودشان است. همبستگی از بازده ماهانه است.</p>
      <div class="sub-h">🇮🇷 بازارهای ایران</div>
      <div class="tbl-wrap"><table class="tbl"><thead>${head}</thead><tbody>${iran.map(rowHTML).join('')}</tbody></table></div>
      <div class="sub-h">🌍 بازارهای جهان</div>
      <div class="tbl-wrap"><table class="tbl"><thead>${head}</thead><tbody>${glob.map(rowHTML).join('')}</tbody></table></div>
      <p class="note">روی هر ردیف بزن تا آن بازار انتخاب شود. دارایی‌های جهانی بر حسب دلار آمریکا هستند و «معادل ریالی» با رشد دلار آزاد حساب شده است.</p>`;
  }

  // ---------------------------------------------------------------- بازار جهانی
  function renderGlobalCard() {
    const keys = GLOBAL_KEYS;
    if (!keys.length) { $('globBody').innerHTML = '<p class="note">داده‌ی بازار جهانی در این نسخه موجود نیست.</p>'; return; }
    const gAnchor = (A[state.sel] && A[state.sel].t === 'glo') ? state.sel : (A['glo_sp500'] ? 'glo_sp500' : keys[0]);
    const gStart = (statSafe(gAnchor, 'usd').startIso) || C.msIso(C.isoMs(C.asOf()) - C.range(state.range).days * DAY);
    const allRows = keys.map(k => ({ k, a: A[k], st: statSafe(k, 'usd', gStart), stR: statSafe(k, 'rial', gStart) })).filter(r => r.st.ret != null);
    const rows = allRows.filter(r => !r.st.partial || r.k === state.sel).sort((x, y) => y.st.ret - x.st.ret);
    // نکته‌های جهانی
    const items = [];
    const add = (tone, icon, html) => items.push(`<div class="ins ${tone}"><span class="ii">${icon}</span><div>${html}</div></div>`);
    const R = C.range(state.range);
    if (rows.length) {
      const top = rows[0], bot = rows[rows.length - 1];
      add('good', '🌍', `در ${esc(R.label)} اخیر، بهترین بازار جهانی <b>${esc(top.a.name)}</b> با <b class="up">${C.fmtPct(top.st.ret)}</b> و بدترین <b>${esc(bot.a.name)}</b> با <b class="dn">${C.fmtPct(bot.st.ret)}</b> بود (به دلار).`);
      const g = allRows.find(r => r.k === 'glo_gold_oz'), s = allRows.find(r => r.k === 'glo_sp500'), b = allRows.find(r => r.k === 'glo_btc'), o = allRows.find(r => r.k === 'glo_brent');
      const bits = [];
      if (s) bits.push(`S&P 500 <b>${C.fmtPct(s.st.ret)}</b>`);
      if (g) bits.push(`انس طلا <b>${C.fmtPct(g.st.ret)}</b>`);
      if (o) bits.push(`نفت برنت <b>${C.fmtPct(o.st.ret)}</b>`);
      if (b) bits.push(`بیت‌کوین <b>${C.fmtPct(b.st.ret)}</b>`);
      if (bits.length) add('info', '🧭', `مهم‌ترین‌ها در این بازه: ${bits.join('، ')}.`);
      // مقایسه با انتخاب
      const sel = state.sel, selA = A[sel];
      if (selA.t !== 'glo') {
        const selSt = statSafe(sel, 'usd'); const spSt = statSafe('glo_sp500', 'usd', selSt.startIso || null);
        if (A['glo_sp500'] && selSt.ret != null && spSt.ret != null && !spSt.partial) add(selSt.ret >= spSt.ret ? 'good' : 'warn', '🆚', `مقایسه با S&P 500 به دلار (از ${esc(C.dateFa(selSt.startIso))}): ${esc(nameOf(sel))} <b>${C.fmtPct(selSt.ret)}</b> در برابر S&P <b>${C.fmtPct(spSt.ret)}</b>؛ ${esc(nameOf(sel))} ${verdict(selSt.ret, spSt.ret)}.`);
      } else {
        // انتخاب جهانی: رتبه‌اش بین بازارهای جهانی
        const idx = rows.findIndex(r => r.k === sel);
        if (idx >= 0) add('info', '🆚', `<b>${esc(nameOf(sel))}</b> در این بازه بین ${C.fa(rows.length)} بازار جهانی رتبه‌ی <b>${C.fa(idx + 1)}</b> را دارد.`);
      }
    }
    $('globInsight').innerHTML = items.join('');
    // چیپ‌ها
    const activeG = keys.filter(k => state.gPeers[k] || (A[state.sel] && A[state.sel].t === 'glo' && k === state.sel));
    if (!activeG.length) activeG.push('glo_sp500');
    $('globChips').innerHTML = keys.map(k => {
      const on = activeG.includes(k); const col = gColor(k, keys);
      return `<button type="button" data-gpeer="${esc(k)}" class="${on ? 'on' : 'off'}"><i style="background:${on ? col : '#64748b'};color:${on ? col : '#64748b'}"></i>${esc(nameOf(k))}</button>`;
    }).join('');
    if (!globalChart) globalChart = LineChart($('gChart'), $('gTip'));
    const anchorG = (A[state.sel] && A[state.sel].t === 'glo' && state.sel) ? state.sel : (activeG.includes('glo_sp500') ? 'glo_sp500' : activeG[0]);
    const data = buildChart(activeG, 'usd', anchorG);
    data.selKey = A[state.sel] && A[state.sel].t === 'glo' ? state.sel : null;
    data.log = !!state.log;
    for (const s of data.series) s.color = gColor(s.key, keys);
    state.gChartData = data;
    globalChart.set(data);
    // جدول رتبه‌بندی جهانی
    const rowsHtml = rows.map((r, i) => {
      const a = r.a, cls = v => v > 0 ? 'up' : v < 0 ? 'dn' : '';
      const { best, worst } = bestWorst(r.k, 'usd');
      return `<tr class="${r.k === state.sel ? 'sel' : ''}" data-key="${esc(r.k)}" style="cursor:pointer">
        <td><span class="rank-num">${C.fa(i + 1)}</span></td>
        <td><span class="nm"><i style="background:${gColor(r.k, keys)};color:${gColor(r.k, keys)}"></i>${esc(a.name)}</span></td>
        <td class="num ${cls(r.st.ret)}">${C.fmtPct(r.st.ret)}</td>
        <td class="num">${r.st.cagr == null ? '—' : C.fmtPct(r.st.cagr, 1)}</td>
        <td class="num dn">${C.fmtPct(r.st.mdd, 0)}</td>
        <td class="num">${best ? C.fa(best.y) + ' ' + C.fmtPct(best.r, 0) : '—'}</td>
        <td class="num ${cls(r.stR.ret)}">${C.fmtPct(r.stR.ret)}</td>
      </tr>`;
    }).join('');
    $('globBody').innerHTML = `
      <div class="sub-h" style="margin-top:12px">رتبه‌بندی بازارهای جهانی در ${esc(R.label)} (به دلار)</div>
      <div class="tbl-wrap"><table class="tbl">
        <thead><tr><th class="num">#</th><th>بازار</th><th class="num">بازده بازه</th><th class="num">سالانه</th><th class="num">بیشترین افت</th><th class="num">بهترین سال</th><th class="num">معادل ریالی</th></tr></thead>
        <tbody>${rowsHtml}</tbody>
      </table></div>
      <p class="note">همه‌ی بازارها از ${esc(C.dateFa(gStart))} تا ${esc(C.dateFa(C.asOf()))} سنجیده شده‌اند؛ بازارهایی که سابقه‌ی کامل این بازه را ندارند (مثل بیت‌کوین در بازه‌ی ۲۰ ساله) در رتبه‌بندی نیستند. نمودار بالا به دلار آمریکاست و از ${esc(C.dateFa(data.startIso))} = ۱۰۰ شروع می‌شود. «معادل ریالی» یعنی اگر همان بازار را با دلار آزاد ایران می‌خریدی چقدر بازده داشتی.</p>`;
  }
  function gColor(k, keys) {
    const i = GLOBAL_KEYS.indexOf(k);
    return COLORS[(i < 0 ? keys.length : i) % COLORS.length];
  }

  // ---------------------------------------------------------------- سال به سال (حرارتی)
  function heatCell(r) {
    if (r == null || !isFinite(r)) return '<td class="na">—</td>';
    const a = Math.min(0.92, Math.pow(Math.min(1, Math.abs(r)), 0.55) * 0.92);
    const bg = r >= 0 ? `rgba(16,185,129,${a.toFixed(2)})` : `rgba(244,63,94,${a.toFixed(2)})`;
    return `<td class="${r >= 0 ? 'upc' : 'dnc'}" style="background:${bg}" title="${esc(C.fmtPct(r))}">${C.fmtPct(r, 0)}</td>`;
  }
  function renderYearsCard() {
    const unit = state.unit;
    const years = [];
    for (let y = 1405; y >= 1387; y--) years.push(y);
    const a = A[state.sel];
    const rowsDef = [{ k: state.sel, label: fullNameOf(state.sel), color: COLORS[0], strong: true }];
    if (a.t === 'sym' && a.grp && A[a.grp] && !rowsDef.some(r => r.k === a.grp)) rowsDef.push({ k: a.grp, label: 'هم‌گروه: ' + groupOf(a.grp).name, color: '#22d3ee' });
    for (const k of ['idx_1450', 'mac_usd', 'mac_gold18', 'mac_coin', 'glo_gold_oz', 'glo_sp500', 'glo_btc']) {
      if (A[k] && !rowsDef.some(r => r.k === k)) rowsDef.push({ k, label: nameOf(k), color: '#a78bfa' });
    }
    const head = `<tr><th class="rowh">دارایی / سال</th>${years.map(y => `<th>${C.fa(y)}</th>`).join('')}</tr>`;
    const body = rowsDef.map(r => {
      const y = C.yearly(r.k, unit);
      const cells = years.map(yr => heatCell(y[yr])).join('');
      return `<tr><th class="rowh"><span class="nm"><i style="background:${r.color};color:${r.color}"></i>${esc(r.label)}</span></th>${cells}</tr>`;
    }).join('');
    $('yearsBody').innerHTML = `<table class="heat"><thead>${head}</thead><tbody>${body}</tbody></table>
      <p class="note">بازده‌ی هر سال شمسی از پایان سال قبل تا پایان همان سال (${unit === 'rial' ? 'ریالی' : 'دلاری'}). سبز پررنگ = رشد زیاد، قرمز پررنگ = افت زیاد. سال ۱۴۰۵ تا تاریخ داده (${esc(C.dateFa(C.asOf()))}) است. خانه‌ی «—» یعنی سابقه از آن سال شروع نشده. روی گوشی جدول را افقی بکش.</p>`;
  }

  // ---------------------------------------------------------------- برگه‌ی انتخاب
  function assetIcon(k) {
    const a = A[k];
    if (a.t === 'sym') return '📌';
    if (a.t === 'grp') return '🏭';
    if (a.t === 'idx') return '📈';
    if (a.t === 'mac') return (k === 'mac_usd' || k === 'mac_eur' || k === 'mac_tether') ? '💵' : '🪙';
    return k === 'glo_btc' || k === 'glo_eth' ? '🪙' : k === 'glo_brent' || k === 'glo_wti' || k === 'glo_natgas' ? '🛢️' : '🌍';
  }
  function pickItemHTML(k) {
    const a = A[k]; const st = statSafe(k, 'rial');
    const sub = a.t === 'sym' ? `${a.name}${a.grp && groupOf(a.grp) ? ' · ' + groupOf(a.grp).name : ''} · ${a.market || ''}` : a.t === 'grp' ? `صنعت · ${(groupOf(k) || {}).syms ? C.fa(groupOf(k).syms.length) + ' نماد' : ''}` : a.t === 'idx' ? 'شاخص بورس' : a.t === 'mac' ? 'طلا، سکه یا ارز (تومان)' : 'بازار جهانی (دلار)';
    return `<button type="button" class="pick-item ${k === state.sel ? 'cur' : ''}" data-key="${esc(k)}">
      <span class="pi-ico">${assetIcon(k)}</span>
      <span class="pi-main"><span class="pi-name">${esc(a.t === 'sym' ? a.sym : a.name)}</span><span class="pi-sub">${esc(sub)}</span></span>
      <span class="pi-ret ${st.ret > 0 ? 'up' : st.ret < 0 ? 'dn' : ''}">${C.fmtPct(st.ret, 0)}</span>
    </button>`;
  }
  function normFa(s) { return C.en(String(s || '')).toLowerCase().replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/[\u200c\s\-_]/g, ''); }
  function renderPickerList(q) {
    q = normFa(q);
    const box = $('pickList');
    let html = '';
    if (q) {
      const hits = [];
      for (const k of Object.keys(A)) {
        const a = A[k];
        const hay = normFa((a.sym || '') + ' ' + (a.name || '') + ' ' + nameOf(k) + ' ' + (SHORT[k] || ''));
        if (hay.includes(q)) hits.push(k);
      }
      hits.sort((x, y) => {
        const ax = A[x], ay = A[y];
        const tx = (ax.t === 'sym' ? 0 : 1), ty = (ay.t === 'sym' ? 0 : 1);
        return tx - ty || (statSafe(y, 'rial').ret || -9) - (statSafe(x, 'rial').ret || -9);
      });
      html = `<div class="pick-sec">${C.fa(hits.length)} نتیجه برای «${esc(q)}»</div>` + hits.slice(0, 150).map(pickItemHTML).join('');
      if (!hits.length) html += '<div class="pick-empty">چیزی پیدا نشد. اسم نماد یا دارایی را ساده‌تر بنویس (مثلاً فولاد، طلا، دلار، S&amp;P).</div>';
    } else {
      for (const t of TYPE_ORDER) {
        let keys = Object.keys(A).filter(k => A[k].t === t);
        if (t === 'sym') keys.sort((x, y) => (A[y].mcap || 0) - (A[x].mcap || 0));
        if (t === 'grp') keys.sort((x, y) => (A[x].name || '').localeCompare(A[y].name || '', 'fa'));
        const shown = t === 'sym' ? keys.slice(0, 36) : keys;
        html += `<div class="pick-sec">${TYPE_TITLE[t]} (${C.fa(keys.length)})</div>` + shown.map(pickItemHTML).join('');
        if (t === 'sym') html += `<div class="pick-empty" style="padding:8px">برای دیدن بقیه‌ی ${C.fa(keys.length - shown.length)} نماد، اسمش را جست‌وجو کن.</div>`;
      }
    }
    box.innerHTML = html;
  }
  function openPicker() {
    $('picker').classList.remove('hidden');
    $('pickSearch').value = '';
    renderPickerList('');
    setTimeout(() => { try { $('pickSearch').focus(); } catch (e) { } }, 40);
  }
  function closePicker() { $('picker').classList.add('hidden'); }

  // ---------------------------------------------------------------- رویدادها
  function bindEvents() {
    $('pickBtn').addEventListener('click', openPicker);
    $('pickClose').addEventListener('click', closePicker);
    $('picker').addEventListener('click', ev => { if (ev.target === $('picker')) closePicker(); });
    $('pickSearch').addEventListener('input', ev => renderPickerList(ev.target.value));
    $('pickSearch').addEventListener('keydown', ev => {
      if (ev.key === 'Enter') { const first = $('pickList').querySelector('.pick-item'); if (first) selectAsset(first.dataset.key); }
      if (ev.key === 'Escape') closePicker();
    });
    $('ranges').addEventListener('click', ev => {
      const b = ev.target.closest('button[data-range]'); if (!b) return;
      state.range = b.dataset.range;
      const d = C.range(state.range).days;
      state.log = d >= 1095;
      state.showAllGroup = false; state.showAllInd = false;
      renderAll();
    });
    $('unitSeg').addEventListener('click', ev => {
      const b = ev.target.closest('button[data-unit]'); if (!b) return;
      state.unit = b.dataset.unit; state.showAllGroup = false; state.showAllInd = false; renderAll();
    });
    $('logSeg').addEventListener('click', ev => {
      const b = ev.target.closest('button[data-log]'); if (!b) return;
      state.log = b.dataset.log === '1'; renderShell(); renderChartCard(); renderGlobalCard();
    });
    $('peers').addEventListener('click', ev => {
      const b = ev.target.closest('button[data-peer]'); if (!b) return;
      const k = b.dataset.peer;
      const onCount = Object.keys(state.peers).filter(x => state.peers[x]).length;
      if (state.peers[k]) delete state.peers[k];
      else { if (onCount >= 7) return; state.peers[k] = true; }
      renderChartCard();
    });
    $('globChips').addEventListener('click', ev => {
      const b = ev.target.closest('button[data-gpeer]'); if (!b) return;
      const k = b.dataset.gpeer;
      if (state.gPeers[k]) delete state.gPeers[k]; else state.gPeers[k] = true;
      renderGlobalCard();
    });
    document.addEventListener('click', ev => {
      const el = ev.target.closest('[data-key]'); if (!el) return;
      if (el.closest('#picker')) { selectAsset(el.dataset.key); return; }
      if (el.closest('#quick')) { selectAsset(el.dataset.key); return; }
      if (el.matches('tr[data-key]') || el.matches('.bar-row[data-key]')) { selectAsset(el.dataset.key, false); }
    });
    document.addEventListener('keydown', ev => { if (ev.key === 'Escape') closePicker(); });
    let rt = null;
    window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { if (mainChart) mainChart.redraw(); if (globalChart) globalChart.redraw(); }, 150); });
  }

  // ---------------------------------------------------------------- شروع
  state.peers = defaultPeers(state.sel);
  state.gPeers = defaultGlobalPeers();
  state.log = C.range(state.range).days >= 1095;
  bindEvents();
  renderAll();
})();
