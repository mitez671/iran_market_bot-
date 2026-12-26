/* tabs.js — تب‌های «رصد بازار»: تحلیل الگوریتمی، پیوند جهانی به ایران، داده‌های کنار هم،
   صنایع، شاخص‌ها، طلا/سکه/ارز، بازار جهانی، صندوق‌ها، اوراق و برترین‌ها.  از MC.core و MC_ANALYSIS استفاده می‌کند. */
(function () {
  'use strict';
  const C = window.MC && window.MC.core;
  const AN = window.MC_ANALYSIS;
  if (!C || !AN) return;
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const DAY = C.DAY;
  const COLORS = ['#ffd166', '#22d3ee', '#f472b6', '#a3e635', '#fb923c', '#a78bfa', '#34d399', '#60a5fa', '#f87171', '#c084fc', '#2dd4bf', '#fde047'];
  const D = () => window.MC_DATA || { assets: {}, groups: [], meta: {} };
  const A = k => D().assets[k];
  const APP = () => window.MC_APP || {};
  const nameOf = k => { const a = A(k); if (!a) return k; return (APP().nameOf ? APP().nameOf(k) : (a.sym || a.name)); };
  const pct = (x, d) => C.fmtPct(x, d == null ? 1 : d);
  const snum = (v, d) => (v == null || !isFinite(v)) ? '—' : (v < 0 ? '−' : '') + C.fmtNum(Math.abs(v), d == null ? 2 : d);
  const cls = v => (v > 0 ? 'up' : v < 0 ? 'dn' : '');
  const groupOf = gid => (D().groups || []).find(g => g.id === gid);
  const PANES = ['compare', 'analysis', 'link', 'data', 'sectors', 'indices', 'macro', 'global', 'funds', 'bonds', 'top'];

  const T = {
    tab: 'compare', range: '1y', unit: 'rial',
    sector: 'grp_1451', driver: 'copper',
    gpeers: { glo_sp500: true, glo_gold_oz: true, glo_copper: true, glo_brent: true, glo_corn: true, glo_dxy: true },
    fundCat: 'all', fundSort: 'assets', bondCat: 'all', bondSort: 'ytm',
    aView: 'algo',
  };
  let charts = [];
  let ar = null, arFor = '', na = null, naFor = '';

  // ---------------------------------------------------------------- نمودار
  function buildNorm(keys, unit, rangeKey, startIso, colorOf) {
    const endIso = C.asOf();
    const start = startIso || C.msIso(C.isoMs(endIso) - C.range(rangeKey).days * DAY);
    const t0 = C.isoMs(start), t1 = C.isoMs(endIso);
    const series = [];
    let i = 0;
    for (const k of keys) {
      if (!A(k)) continue;
      let s; try { s = C.unitSeries(k, unit); } catch (e) { continue; }
      const base = C.at(s, start); if (!base || !(base[1] > 0)) continue;
      const pts = [];
      for (const p of s) { if (p[0] < base[0] || p[0] > endIso) continue; pts.push([C.isoMs(p[0]), p[1] / base[1] * 100]); }
      if (!pts.length) continue;
      series.push({ key: k, label: nameOf(k), color: colorOf ? colorOf(k) : COLORS[i % COLORS.length], pts });
      i++;
    }
    return { series, t0, t1, log: false, selKey: null };
  }
  function chartHTML(id, label) {
    return `<div class="chart-wrap"><canvas id="${id}" aria-label="${esc(label)}"></canvas><div class="tip" id="${id}Tip"></div></div>`;
  }
  function mountChart(id, cfg) {
    const canvas = $(id), tip = $(id + 'Tip');
    if (!canvas || !(APP().chart)) return;
    const ch = APP().chart(canvas, tip);
    ch.set(cfg);
    charts.push(ch);
  }

  // ---------------------------------------------------------------- اجزای مشترک
  function toolbar() {
    return `<div class="toolbar"><div class="chips">${C.RANGES.filter(r => r.key !== '20y').map(r => `<button type="button" data-trange="${r.key}" class="${r.key === T.range ? 'on' : ''}">${esc(r.label)}</button>`).join('')}</div>
      <div class="seg" role="group" aria-label="واحد"><button type="button" data-tunit="rial" class="${T.unit === 'rial' ? 'on' : ''}">ریال</button><button type="button" data-tunit="usd" class="${T.unit === 'usd' ? 'on' : ''}">دلار</button></div></div>`;
  }
  function ins(tone, icon, html) { return `<div class="ins ${tone}"><span class="ii">${icon}</span><div>${html}</div></div>`; }
  function barRow(label, ret, maxAbs, opts) {
    opts = opts || {};
    const w = maxAbs > 0 ? Math.max(2, Math.min(100, Math.abs(ret) / maxAbs * 100)) : 0;
    const neg = ret < 0;
    const medal = opts.rank ? (opts.rank === 1 ? '🥇' : opts.rank === 2 ? '🥈' : opts.rank === 3 ? '🥉' : `<span class="rank-num">${C.fa(opts.rank)}</span>`) : '';
    return `<div class="bar-row ${opts.sel ? 'sel' : ''}" ${opts.go ? `data-tgo="${esc(opts.go)}"` : ''} ${opts.go ? 'style="cursor:pointer"' : ''}>
      ${opts.rank ? medal : ''}
      <span class="bl">${esc(label)}${opts.sub ? ` <small>${esc(opts.sub)}</small>` : ''}</span>
      <span class="bar-track"><i class="${neg ? 'neg' : ''}" style="width:${w}%"></i></span>
      <span class="bv ${neg ? 'dn' : 'up'}">${typeof ret === 'number' ? pct(ret) : esc(ret)}</span>
    </div>`;
  }
  function scoreBar(label, score, maxAbs, opts) {
    opts = opts || {};
    const w = maxAbs > 0 ? Math.max(2, Math.min(100, Math.abs(score) / maxAbs * 100)) : 0;
    const neg = score < 0;
    const medal = opts.rank === 1 ? '🥇' : opts.rank === 2 ? '🥈' : opts.rank === 3 ? '🥉' : `<span class="rank-num">${C.fa(opts.rank)}</span>`;
    return `<div class="bar-row ${opts.sel ? 'sel' : ''}" ${opts.go ? `data-tgo="${esc(opts.go)}" style="cursor:pointer"` : ''}>
      ${medal}<span class="bl">${esc(label)}${opts.sub ? ` <small>${esc(opts.sub)}</small>` : ''}</span>
      <span class="bar-track"><i class="${neg ? 'neg' : ''}" style="width:${w}%"></i></span>
      <span class="bv ${neg ? 'dn' : 'up'}">${snum(score, 2)}</span></div>`;
  }
  function card(title, ico, inner, extra) {
    return `<section class="card"><div class="card-head"><h2><span class="ico">${ico}</span> ${esc(title)}</h2>${extra || ''}</div>${inner}</section>`;
  }
  function statePill(tone, text) {
    const c = { tight: 'gold', glut: 'green', up: 'cyan', dn: 'pink', mid: '' }[tone] || '';
    return `<span class="tag ${c}">${esc(text)}</span>`;
  }
  function openInCompare(key) {
    if (!C.asset(key)) return;
    if (APP().selectAsset) APP().selectAsset(key, false);
    setTab('compare');
  }

  // ================================================================ تب تحلیل الگوریتمی
  function computeNow() {
    const key = (D().meta && D().meta.built) || '';
    try { ar = AN.run(D()); } catch (e) { ar = { ok: false, error: String(e && e.message || e) }; }
    arFor = key;
    return ar;
  }
  function analysisNav() {
    return `<div class="chips peers" role="tablist" aria-label="نوع تحلیل" style="margin:0 0 12px">
      <button type="button" data-taview="algo" class="${T.aView === 'algo' ? 'on' : 'off'}">🧠 تحلیل الگوریتمی</button>
      <button type="button" data-taview="non" class="${T.aView === 'non' ? 'on' : 'off'}">📐 تحلیل‌های غیرالگوریتمی</button></div>`;
  }
  function renderAnalysis() {
    const body = $('analysisBody');
    if (T.aView === 'non') return renderNonAlgo();
    const key = (D().meta && D().meta.built) || '';
    if (!(ar && arFor === key)) {
      body.innerHTML = analysisNav() + card('تحلیل الگوریتمی', '🧠', '<p class="note">در حال محاسبه‌ی مدل‌ها روی سابقه‌ی ماهانه‌ی سهم‌ها… چند ثانیه طول می‌کشد.</p>');
      setTimeout(() => { if (T.tab === 'analysis') { computeNow(); renderAnalysis(); } }, 40);
      return;
    }
    const r = ar;
    if (!r || !r.ok) {
      body.innerHTML = analysisNav() + card('تحلیل الگوریتمی', '🧠', `<p class="note">${esc(r && r.error || 'داده‌ی کافی نیست')}</p>`);
      return;
    }
    const topS = r.sectors[0], botS = r.sectors[r.sectors.length - 1], topK = r.stocks[0];
    const ens = r.models.find(m => m.id === '_ens');
    const items = [];
    items.push(ins('good', '🏆', `بهترین صنعت از نظر ترکیب مدل‌ها: <b>${esc(topS.name)}</b> (امتیاز ${snum(topS.score, 2)})؛ ضعیف‌ترین: <b>${esc(botS.name)}</b> (${snum(botS.score, 2)}).`));
    if (topK) items.push(ins('info', '📌', `سهم اول فهرست: <b>${esc(topK.sym)}</b> — ${esc(topK.name)} (${esc(topK.grpName || 'بدون صنعت')}) با امتیاز ${snum(topK.score, 2)}.`));
    if (ens) items.push(ins(ens.ic > 0 ? 'good' : 'warn', '🧪', `در بک‌تست ۱۲ ماه اخیر (خارج از داده‌ی آموزش)، دقت جهت ترکیب مدل‌ها <b>${snum((ens.acc || 0) * 100, 0)}٪</b> و همبستگی رتبه‌ای با بازده ماه بعد <b>${snum(ens.ic || 0, 2)}</b> بود؛ ۱۰٪ برتر به‌طور میانگین <b class="${cls(ens.topExcess)}">${pct(ens.topExcess, 2)}</b> در ماه ${ens.topExcess >= 0 ? 'از میانه‌ی بازار بهتر' : 'از میانه‌ی بازار ضعیف‌تر'} بود. ${Math.abs(ens.ic || 0) < 0.1 ? 'این یعنی مدل‌ها در این دوره پیش‌بینی قوی‌ای نداشتند؛ امتیازها را فقط یک سرنخ ببین.' : ''}`));
    items.push(ins('info', '📚', `آموزش روی ${C.fa(r.trainN)} نمونه و آزمون روی ${C.fa(r.testN)} نمونه در ۱۲ ماه اخیر (${esc(C.dateFa(AN.isoOfYm(r.testFrom)))} تا ${esc(C.dateFa(AN.isoOfYm(r.testTo)))}). ویژگی‌ها فقط از گذشته‌ی هر سهم ساخته می‌شوند تا نگاه به آینده نداشته باشد.`));

    // جدول مدل‌ها
    const modelRows = r.models.map(m => `<tr><td><b>${esc(m.name)}</b>${m.desc ? `<div class="note" style="margin:1px 0 0">${esc(m.desc)}</div>` : ''}</td>
      <td class="num ${cls(m.ic)}">${m.ic == null ? '—' : snum(m.ic, 2)}</td>
      <td class="num">${m.acc == null ? '—' : C.fa((m.acc * 100).toFixed(0)) + '٪'}</td>
      <td class="num ${cls(m.topExcess)}">${m.topExcess == null ? '—' : pct(m.topExcess, 2)}</td>
      <td class="num">${m.topHit == null ? '—' : C.fa((m.topHit * 100).toFixed(0)) + '٪'}</td></tr>`).join('');
    const modelTable = `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>مدل</th><th class="num">همبستگی رتبه‌ای (IC)</th><th class="num">دقت جهت</th><th class="num">بازده مازاد ۱۰٪ برتر در ماه</th><th class="num">برد ۱۰٪ برتر</th></tr></thead><tbody>${modelRows}</tbody></table></div>
      <p class="note">«همبستگی رتبه‌ای» بین امتیاز مدل و بازده واقعی ماه بعد است (۱ = پیش‌بینی کامل، ۰ = مثل تصادف). «دقت جهت» یعنی چند درصد از سهم‌ها در نیمه‌ی درست (بهتر یا بدتر از میانه‌ی بازار) قرار گرفتند. «برد ۱۰٪ برتر» سهم ماه‌هایی است که ۱۰٪ برتر مدل واقعاً بالای میانه بستند. ترکیب نهایی میانگین وزنی مدل‌هاست: شبکه عصبی ${C.fa(Math.round(r.ensembleW.nn * 100))}٪، رگرسیون لجستیک ${C.fa(Math.round(r.ensembleW.logit * 100))}٪، مومنتوم ${C.fa(Math.round(r.ensembleW.momentum * 100))}٪، رهبری صنعت ${C.fa(Math.round(r.ensembleW.sector * 100))}٪، کم‌نوسان ${C.fa(Math.round(r.ensembleW.lowvol * 100))}٪، بازگشت ${C.fa(Math.round(r.ensembleW.reversal * 100))}٪.</p>`;

    // نمودار سرمایه‌گذاری
    const eq = r.equity || [];
    let eqHTML = '<p class="note">داده‌ی کافی برای منحنی نیست.</p>';
    if (eq.length >= 2) {
      const t0 = C.isoMs(eq[0].iso), t1 = C.isoMs(eq[eq.length - 1].iso);
      const strat = eq.map(e => [C.isoMs(e.iso), e.strat * 100]);
      const idx = eq.map(e => [C.isoMs(e.iso), e.idx * 100]);
      eqHTML = chartHTML('ch_an', 'منحنی سرمایه‌گذاری سبد ۵٪ برتر در برابر شاخص کل');
      setTimeout(() => {
        if (T.tab !== 'analysis') return;
        mountChart('ch_an', {
          series: [
            { key: 'strat', label: 'سبد ۵٪ برتر ترکیب مدل‌ها', color: COLORS[0], pts: strat },
            { key: 'idx', label: 'شاخص کل', color: COLORS[1], pts: idx },
          ], t0, t1, log: false, selKey: 'strat',
        });
      }, 0);
      eqHTML += `<p class="note">در هر ماه ۵٪ برتر سهم‌ها (حداقل ۳ و حداکثر ۱۰ سهم) با وزن مساوی انتخاب و تا ماه بعد نگه داشته شده؛ ماهانه بازچینی شده و کارمزد ندارد. نمودار از ${esc(C.dateFa(eq[0].iso))} = ۱۰۰ شروع می‌شود. اگر خط طلایی از آبی بالاتر نباشد، یعنی مدل‌ها در این دوره از شاخص کل بهتر نبوده‌اند.</p>`;
    }

    // رتبه‌بندی صنایع
    const sec = r.sectors;
    const maxS = Math.max(...sec.map(s => Math.abs(s.score))) || 1;
    const shownSec = sec.slice(0, 12).concat(sec.slice(-4));
    const secBars = shownSec.map(s => scoreBar(s.name, s.score, maxS, { rank: s.rank, go: s.idxKey || s.key, sub: '۶ ماه: ' + pct(s.raw && s.raw.r6, 0) })).join('');

    // سهم‌های برتر
    const stockRows = r.stocks.slice(0, 25).map(s => `<tr data-tgo="${esc(s.key)}" style="cursor:pointer">
      <td><span class="rank-num">${C.fa(s.rank)}</span></td>
      <td><span class="nm">${esc(s.sym)}<small>${esc(s.name)}</small></span></td>
      <td>${esc(s.grpName || '—')}</td>
      <td class="num ${cls(s.score)}"><b>${snum(s.score, 2)}</b></td>
      <td class="num ${cls(s.r1)}">${pct(s.r1, 0)}</td>
      <td class="num ${cls(s.r6)}">${pct(s.r6, 0)}</td>
      <td class="num ${cls(s.r12)}">${pct(s.r12, 0)}</td>
      <td class="w">${esc((s.reasons || []).slice(0, 3).join('، ') || '—')}</td></tr>`).join('');
    const topStocks = `<div class="tbl-wrap"><table class="tbl"><thead><tr><th class="num">#</th><th>نماد</th><th>صنعت</th><th class="num">امتیاز</th><th class="num">۱ ماه</th><th class="num">۶ ماه</th><th class="num">۱۲ ماه</th><th>چرا؟</th></tr></thead><tbody>${stockRows}</tbody></table></div>
      <p class="note">امتیاز ترکیب مدل‌ها بر پایه‌ی آخرین ماه داده (${esc(C.dateFa(C.asOf()))}) است. روی هر سهم بزن تا در تب مقایسه باز شود. «چرا؟» یعنی کدام ویژگی‌ها در امتیاز این سهم بیشترین نقش را داشتند.</p>`;

    body.innerHTML = analysisNav() + `<div class="insights">${items.join('')}</div>` +
      card('مدل‌ها و بک‌تست (۱۲ ماه اخیر)', '🧪', modelTable) +
      card('منحنی سرمایه‌گذاری: ۵٪ برتر در برابر شاخص کل', '📈', eqHTML) +
      card('رتبه‌بندی صنایع با ترکیب مدل‌ها', '🏭', `<div class="bars">${secBars}</div>
        <p class="note">امتیاز هر صنعت ترکیب دو چیز است: میانگین امتیاز سهم‌های عضو و امتیاز مدل روی شاخص خود صنعت. روی هر صنعت بزن تا در تب مقایسه باز شود. همه‌ی ${C.fa(sec.length)} صنعت در فایل داده موجودند.</p>`) +
      card('۲۵ سهم برتر برای ماه پیش‌رو (بر پایه‌ی آخرین داده)', '📌', topStocks) +
      `<p class="note">این تحلیل کمکی و آموزشی است، نه توصیه‌ی خرید و فروش. مدل‌ها فقط از تاریخچه‌ی قیمت استفاده می‌کنند و اخبار، سود شرکت‌ها و تصمیم‌های سیاسی را نمی‌بینند.</p>`;
  }

  // ---------------------------------------------------------------- تحلیل‌های غیرالگوریتمی (داخل تب تحلیل)
  function dirTag(v) {
    if (v == null) return '<span class="tag">—</span>';
    if (v > 0.15) return '<span class="tag green">▲ مثبت</span>';
    if (v < -0.15) return '<span class="tag pink">▼ منفی</span>';
    return '<span class="tag">■ خنثی</span>';
  }
  function renderNonAlgo() {
    const body = $('analysisBody');
    const key = (D().meta && D().meta.built) || '';
    if (!(na && naFor === key)) {
      try { na = AN.classic(D()); } catch (e) { na = { ok: false, error: String(e && e.message || e) }; }
      naFor = key;
    }
    const r = na;
    if (!r || !r.ok) {
      body.innerHTML = analysisNav() + card('تحلیل‌های غیرالگوریتمی', '📐', `<p class="note">${esc(r && r.error || 'داده‌ی کافی نیست')}</p>`);
      return;
    }
    const b = r.breadth, top = r.top;
    const upShare = b.n ? Math.round(b.aboveSma20 / b.n * 100) : 0;
    const insights = [
      ins('info', '📐', `این بخش چهار روش را روی ${C.fa(b.n)} نماد بررسی می‌کند: <b>تحلیل تکنیکال</b> (روند و میانگین‌های متحرک)، <b>اندیکاتورها</b> (RSI، MACD ماهانه، باند بولینگر، استوکاستیک)، <b>پرایس اکشن</b> (شکست سقف و کف، ساختار سقف و کف، فاصله از حمایت و مقاومت) و <b>تحلیل بنیادین</b> (ارزش بازار، رشد بلندمدت، ثبات و افت).`),
      ins('up', '📊', `در ${esc(C.dateFa(r.asOf))}، <b>${C.fa(b.aboveSma20)}</b> نماد (${C.fa(upShare)}٪) بالای میانگین ۲۰ روزه‌اند. <b>${C.fa(b.rsiLow)}</b> نماد RSI زیر ۳۰ (اشباع فروش) و <b>${C.fa(b.rsiHigh)}</b> نماد RSI بالای ۷۰ (اشباع خرید) دارند. از ${C.fa(b.macdN)} نماد دارای سابقه‌ی کافی برای MACD ماهانه، <b>${C.fa(b.macdPos)}</b> نماد MACD مثبت دارند.`),
      ins('warn', '⚠️', `محدودیت داده: سابقه‌ی روزانه در این فایل حدود ۳۰ جلسه‌ی معاملاتی است، پس اندیکاتورهای کوتاه‌مدت روی همین ۳۰ روز حساب شده‌اند و MACD روی سری ماهانه است. صورت‌های مالی (P/E، EPS، سود خالص) در داده‌ی آفلاین نیستند؛ بخش بنیادین فقط از ارزش بازار، رشد چندساله، ثبات بازده سالانه و افت قیمت استفاده می‌کند.`),
    ];
    const techRows = top.map(s => `<tr data-tgo="${esc(s.key)}" style="cursor:pointer">
      <td><span class="rank-num">${C.fa(s.rank)}</span></td>
      <td><span class="nm">${esc(s.sym)}<small>${esc(s.name)}</small></span></td>
      <td class="num ${s.rsi >= 70 ? 'up' : s.rsi <= 30 ? 'dn' : ''}">${s.rsi == null ? '—' : C.fmtNum(s.rsi, 1)}</td>
      <td>${esc(s.rsiState)}</td>
      <td>${esc(s.trendState)}</td>
      <td class="num ${cls(s.macdHistPct)}">${s.macdHistPct == null ? '—' : pct(s.macdHistPct, 2)}</td>
      <td class="num">${s.bollPct == null ? '—' : C.fa(Math.round(Math.max(0, Math.min(1, s.bollPct)) * 100)) + '٪'}</td>
      <td class="num">${s.stochK == null ? '—' : C.fmtNum(s.stochK, 0)}</td>
      <td class="num ${cls(s.mom10)}">${s.mom10 == null ? '—' : pct(s.mom10, 1)}</td></tr>`).join('');
    const techTable = `<div class="kpis">
        <div class="kpi cyan"><div class="k">بالای میانگین ۲۰ روزه</div><div class="v">${C.fa(b.aboveSma20)}</div><div class="s">از ${C.fa(b.n)} نماد (${C.fa(upShare)}٪)</div></div>
        <div class="kpi"><div class="k">روند ماهانه صعودی</div><div class="v">${C.fa(b.trendUp)}</div><div class="s">نزولی: ${C.fa(b.trendDn)}</div></div>
        <div class="kpi gold"><div class="k">RSI زیر ۳۰</div><div class="v">${C.fa(b.rsiLow)}</div><div class="s">بالای ۷۰: ${C.fa(b.rsiHigh)}</div></div>
        <div class="kpi up"><div class="k">MACD ماهانه مثبت</div><div class="v">${C.fa(b.macdPos)}</div><div class="s">از ${C.fa(b.macdN)} نماد</div></div>
      </div>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th class="num">#</th><th>نماد</th><th class="num">RSI(۱۴)</th><th>وضعیت RSI</th><th>روند ماهانه</th><th class="num">MACD ماهانه</th><th class="num">جایگاه در باند بولینگر</th><th class="num">استوکاستیک ۱۴</th><th class="num">مومنتوم ۱۰ روزه</th></tr></thead><tbody>${techRows}</tbody></table></div>
      <p class="note">RSI بالای ۷۰ یعنی خرید تند و احتمال استراحت، زیر ۳۰ یعنی فروش تند و احتمال بازگشت. «جایگاه در باند بولینگر» ۰٪ یعنی کف باند و ۱۰۰٪ یعنی سقف باند. «روند ماهانه» از میانگین ۳ و ۶ ماهه‌ی قیمت به دست می‌آید. MACD روی قیمت ماهانه (۱۲، ۲۶، ۹) است و عدد آن نسبت به قیمت سهم است. جدول فقط ۲۵ سهم پیش‌بینی‌شده را نشان می‌دهد؛ روی هر نماد بزن تا در تب مقایسه باز شود.</p>`;
    const paRows = top.map(s => `<tr data-tgo="${esc(s.key)}" style="cursor:pointer">
      <td><span class="rank-num">${C.fa(s.rank)}</span></td>
      <td><span class="nm">${esc(s.sym)}<small>${esc(s.name)}</small></span></td>
      <td class="num">${C.fa(Math.round(s.rangePos * 100)) + '٪'}</td>
      <td>${esc(s.structState)}</td>
      <td class="num ${cls(s.breakout)}">${s.breakout == null ? '—' : pct(s.breakout, 1)}</td>
      <td class="num ${cls(s.supportDist)}">${s.supportDist == null ? '—' : pct(s.supportDist, 1)}</td>
      <td class="num ${cls(-s.resistDist)}">${s.resistDist == null ? '—' : pct(s.resistDist, 1)}</td>
      <td class="num ${cls(s.dd12)}">${s.dd12 == null ? '—' : pct(s.dd12, 0)}</td></tr>`).join('');
    const paTable = `<div class="kpis">
        <div class="kpi up"><div class="k">شکست سقف ۲۰ روزه</div><div class="v">${C.fa(b.breakout)}</div><div class="s">قیمت بالای بیشترین ۲۰ روز گذشته</div></div>
        <div class="kpi pink"><div class="k">شکست کف ۲۰ روزه</div><div class="v">${C.fa(b.breakdown)}</div><div class="s">قیمت زیر کمترین ۲۰ روز گذشته</div></div>
        <div class="kpi"><div class="k">پیش‌بینی صعودی</div><div class="v">${C.fa(b.up)}</div><div class="s">نزولی: ${C.fa(b.dn)} · خنثی: ${C.fa(b.n - b.up - b.dn)}</div></div>
      </div>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th class="num">#</th><th>نماد</th><th class="num">جایگاه در بازه‌ی ۳۰ روزه</th><th>ساختار سقف و کف</th><th class="num">شکست سقف ۲۰ روزه</th><th class="num">فاصله از حمایت</th><th class="num">فاصله تا مقاومت</th><th class="num">افت از سقف ۱۲ ماه</th></tr></thead><tbody>${paRows}</tbody></table></div>
      <p class="note">«جایگاه در بازه‌ی ۳۰ روزه» ۱۰۰٪ یعنی قیمت نزدیک بیشترین ۳۰ روز اخیر و ۰٪ یعنی نزدیک کمترین آن است. «ساختار سقف و کف» با مقایسه‌ی بیشترین و کمترین ۱۰ روز اخیر با ۱۰ روز قبل‌تر سنجیده می‌شود؛ سقف و کف بالاتر نشانه‌ی روند صعودی است. حمایت = کمترین قیمت ۲۰ روز قبل از آخرین روز و مقاومت = بیشترین آن.</p>`;
    const fundRows = top.map(s => `<tr data-tgo="${esc(s.key)}" style="cursor:pointer">
      <td><span class="rank-num">${C.fa(s.rank)}</span></td>
      <td><span class="nm">${esc(s.sym)}<small>${esc(s.name)}</small></span></td>
      <td>${esc(s.grpName || '—')}</td>
      <td class="num">${s.mcap ? esc(C.fmtToman(s.mcap)) : '—'}</td>
      <td class="num ${cls(s.g3)}">${s.g3 == null ? '—' : pct(s.g3, 0)}</td>
      <td class="num">${s.posYears == null ? '—' : C.fa(Math.round(s.posYears * 100)) + '٪'}</td>
      <td class="num">${s.volM == null ? '—' : pct(s.volM, 1)}</td>
      <td class="num ${cls(s.dd12)}">${s.dd12 == null ? '—' : pct(s.dd12, 0)}</td></tr>`).join('');
    const fundTable = `<div class="tbl-wrap"><table class="tbl"><thead><tr><th class="num">#</th><th>نماد</th><th>صنعت</th><th class="num">ارزش بازار</th><th class="num">رشد ۳ ساله</th><th class="num">سال‌های مثبت (۵ سال)</th><th class="num">نوسان ماهانه</th><th class="num">افت از سقف ۱۲ ماه</th></tr></thead><tbody>${fundRows}</tbody></table></div>
      <p class="note">تحلیل بنیادین معمولاً با صورت‌های مالی (P/E، EPS، حاشیه‌ی سود، بدهی) انجام می‌شود، ولی این داده‌ها در فایل آفلاین نیستند. اینجا فقط از چیزهایی که داریم استفاده می‌کنیم: ارزش بازار (بزرگ‌تری شرکت)، رشد ۳ ساله (کسب‌وکار در حال رشد)، سهم سال‌های مثبت (ثبات سوددهی قیمت)، نوسان ماهانه و افت از سقف. این‌ها جانشین تحلیل بنیادین واقعی نیستند.</p>`;
    const predRows = top.map(s => `<tr data-tgo="${esc(s.key)}" style="cursor:pointer">
      <td><span class="rank-num">${C.fa(s.rank)}</span></td>
      <td><span class="nm">${esc(s.sym)}<small>${esc(s.name)}</small></span></td>
      <td class="num">${esc(C.fmtToman(s.price))}</td>
      <td class="num ${cls(s.pred)}"><b>${pct(s.pred, 1)}</b></td>
      <td class="num">${pct(s.low, 0)} تا ${pct(s.high, 0)}</td>
      <td class="num">${esc(C.fmtToman(s.target))}</td>
      <td>${dirTag(s.methods.tech)}</td>
      <td>${dirTag(s.methods.ind)}</td>
      <td>${dirTag(s.methods.pa)}</td>
      <td>${dirTag(s.methods.fund)}</td>
      <td>${esc(s.conf)}</td></tr>`).join('');
    const predTable = `<div class="tbl-wrap"><table class="tbl"><thead><tr><th class="num">#</th><th>نماد</th><th class="num">قیمت فعلی</th><th class="num">پیش‌بینی ۱ ماه</th><th class="num">بازه‌ی مورد انتظار</th><th class="num">قیمت هدف</th><th>تکنیکال</th><th>اندیکاتور</th><th>پرایس اکشن</th><th>بنیادین</th><th>اعتماد</th></tr></thead><tbody>${predRows}</tbody></table></div>
      <p class="note">این ۲۵ سهم بالاترین امتیاز ترکیب چهار روش را دارند. «پیش‌بینی ۱ ماه» از امتیاز ترکیبی (بین −۱۲٪ و +۱۲٪) به دست آمده و «قیمت هدف» همان قیمت فعلی ضرب در (۱ + پیش‌بینی) است. «بازه‌ی مورد انتظار» با نوسان ماهانه‌ی خود سهم پهن می‌شود. «اعتماد» یعنی چند روش هم‌جهت بوده‌اند. این اعداد قاعده‌ی ساده‌ی آموزشی‌اند، بک‌تست دقیق ندارند و تضمینی برای آینده نیستند.</p>`;
    body.innerHTML = analysisNav() +
      `<div class="insights">${insights.join('')}</div>` +
      card('تحلیل تکنیکال و اندیکاتورها', '📊', techTable) +
      card('پرایس اکشن', '🕯️', paTable) +
      card('تحلیل بنیادین (با داده‌ی موجود)', '🏛️', fundTable) +
      card('پیش‌بینی ۲۵ سهم برای ماه آینده', '🔮', predTable) +
      `<p class="note">این تحلیل کمکی و آموزشی است، نه توصیه‌ی خرید و فروش. قیمت‌ها در زمان ساخت فایل داده ذخیره شده‌اند (${esc(C.dateFa(r.asOf))}).</p>`;
  }

  // ================================================================ تب پیوند جهانی به ایران
  function renderLink() {
    const body = $('linkBody');
    const drv = AN.drivers(D());
    if (!drv.length) { body.innerHTML = card('پیوند جهانی به ایران', '🔗', '<p class="note">داده‌ی بازار جهانی موجود نیست.</p>'); return; }
    if (!drv.some(d => d.id === T.driver)) T.driver = drv[0].id;
    const d = drv.find(x => x.id === T.driver);
    const chips = drv.map(x => `<button type="button" data-tdriver="${esc(x.id)}" class="${x.id === d.id ? 'on' : 'off'}">${x.icon} ${esc(x.name)}</button>`).join('');
    const groupsRows = d.groups.map(g => {
      const rev = (g.corr != null && g.corr * g.dir < -0.05);
      return `<tr data-tgo="${esc(g.key)}" style="cursor:pointer">
        <td><span class="nm">${esc(g.name)}</span></td>
        <td>${g.dir > 0 ? '<span class="tag green">مستقیم</span>' : '<span class="tag pink">معکوس</span>'}</td>
        <td class="num ${g.corr > 0 ? 'up' : g.corr < 0 ? 'dn' : ''}">${g.corr == null ? '—' : snum(g.corr, 2)}${rev ? ' ⚠️' : ''}</td>
        <td class="num ${cls(g.r3)}">${pct(g.r3, 0)}</td>
        <td class="num ${cls(g.r6)}">${pct(g.r6, 0)}</td>
        <td class="num ${cls(g.r12)}">${pct(g.r12, 0)}</td>
        <td class="w">${esc(g.note)}</td></tr>`;
    }).join('');
    const priceTxt = A(d.key) ? C.fmtValue(A(d.key), d.price) : '—';
    const allRows = drv.map(x => `<tr data-tdriver="${esc(x.id)}" style="cursor:pointer" class="${x.id === d.id ? 'sel' : ''}">
      <td><span class="nm">${x.icon} ${esc(x.name)}</span></td>
      <td>${statePill(x.stateTone, x.state)}</td>
      <td class="num ${cls(x.r6)}">${pct(x.r6, 0)}</td>
      <td class="num ${cls(x.r12)}">${pct(x.r12, 0)}</td>
      <td class="num">${x.pct5y == null ? '—' : C.fa(Math.round(x.pct5y * 100)) + '٪'}</td>
      <td>${x.groups[0] ? esc(x.groups[0].name) + ' <small class="mut">(' + (x.groups[0].corr == null ? '—' : snum(x.groups[0].corr, 2)) + ')</small>' : '—'}</td></tr>`).join('');
    const keys = [d.key];
    for (const g of d.groups.slice(0, 3)) if (A(g.key)) keys.push(g.key);

    body.innerHTML = toolbar() +
      card('پیوند کالاها و بازارهای جهانی به صنایع ایران', '🔗',
        `<p class="note" style="margin-top:0">اینجا داده‌ی جهانی را کنار داده‌ی ایران می‌گذاریم و می‌گوییم هر کالا چطور روی صنایع بورس ایران اثر می‌گذارد: اگر قیمت جهانی نزدیک سقف چندساله باشد یعنی عرضه کم است، اگر نزدیک کف باشد یعنی عرضه زیاد. «همبستگی» از بازده ماهانه‌ی ۳ سال اخیر است؛ عدد نزدیک ۱ یعنی هم‌جهت و نزدیک −۱ یعنی برعکس. علامت ⚠️ یعنی رابطه در دوره‌ی اخیر برعکس جهت معمول بوده.</p>
        <div class="chips peers">${chips}</div>`) +
      card(`${d.icon} ${d.name} — ${d.state}`, d.icon,
        `<div class="kpis">
          <div class="kpi"><div class="k">قیمت فعلی</div><div class="v" style="font-size:14px">${esc(priceTxt)}</div><div class="s">${esc(C.dateFa(C.asOf()))}${d.isUsd ? ' · به دلار' : d.unitLabel ? ' · ' + esc(d.unitLabel.trim()) : ' · تومان'}</div></div>
          <div class="kpi ${cls(d.r1)}"><div class="k">۱ ماه</div><div class="v">${pct(d.r1)}</div></div>
          <div class="kpi ${cls(d.r3)}"><div class="k">۳ ماه</div><div class="v">${pct(d.r3)}</div></div>
          <div class="kpi ${cls(d.r6)}"><div class="k">۶ ماه</div><div class="v">${pct(d.r6)}</div></div>
          <div class="kpi ${cls(d.r12)}"><div class="k">۱۲ ماه</div><div class="v">${pct(d.r12)}</div></div>
          <div class="kpi gold"><div class="k">صدک ۵ ساله</div><div class="v">${d.pct5y == null ? '—' : C.fa(Math.round(d.pct5y * 100)) + '٪'}</div><div class="s">جایگاه قیمت بین ۵ سال</div></div>
          <div class="kpi pink"><div class="k">افت از سقف ۱۲ ماه</div><div class="v">${pct(d.mdd, 0)}</div></div>
        </div>
        <div class="ins info" style="margin-top:10px"><span class="ii">${d.icon}</span><div>${esc(d.story)}</div></div>
        <div class="sub-h">اثر روی صنایع بورس ایران</div>
        <div class="tbl-wrap"><table class="tbl"><thead><tr><th>صنعت</th><th>رابطه‌ی معمول</th><th class="num">همبستگی ۳ ساله</th><th class="num">۳ ماه</th><th class="num">۶ ماه</th><th class="num">۱۲ ماه</th><th>توضیح</th></tr></thead><tbody>${groupsRows}</tbody></table></div>
        <p class="note">روی هر صنعت بزن تا در تب مقایسه باز شود. بازده‌ها ریالی و از ${esc(C.dateFa(C.asOf()))} به عقب است.</p>`) +
      card(`نمودار ${d.name} در برابر صنایع مرتبط (${T.unit === 'rial' ? 'ریال' : 'دلار'})`, '📈',
        chartHTML('ch_link', 'نمودار مقایسه‌ی محرک جهانی با صنایع ایران') +
        `<p class="note">همه‌ی خطوط از ${esc(C.dateFa(C.msIso(C.isoMs(C.asOf()) - C.range(T.range).days * DAY)))} = ۱۰۰ شروع می‌شوند. ${T.unit === 'rial' && d.isUsd ? 'قیمت جهانی به تومان تبدیل شده تا قابل مقایسه با صنایع ایران باشد.' : ''}</p>`) +
      card('همه‌ی محرک‌های جهانی و وضعیت فعلی', '🌍',
        `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>کالا / شاخص</th><th>وضعیت</th><th class="num">۶ ماه</th><th class="num">۱۲ ماه</th><th class="num">صدک ۵ ساله</th><th>بیشترین همبستگی با صنعت</th></tr></thead><tbody>${allRows}</tbody></table></div>
        <p class="note">«صدک ۵ ساله» یعنی قیمت فعلی از چند درصد قیمت‌های ۵ سال گذشته بالاتر است. ۸۰٪ به بالا = نزدیک سقف، ۲۵٪ به پایین = نزدیک کف. برای کالاها: نزدیک سقف معمولاً کمبود عرضه و نزدیک کف معمولاً فراوانی عرضه را نشان می‌دهد.</p>`);

    setTimeout(() => {
      if (T.tab !== 'link') return;
      const cfg = buildNorm(keys, T.unit, T.range);
      cfg.selKey = d.key;
      mountChart('ch_link', cfg);
    }, 0);
  }

  // ================================================================ تب داده‌ها کنار هم (بدون الگوریتم)
  function renderData() {
    const body = $('dataBody');
    const groups = (D().groups || []).filter(g => A(g.id));
    const rows = groups.map(g => {
      const st = r => C.stat(g.id, r, T.unit);
      const cur = st(T.range);
      return {
        g, cur, r1: st('1m'), r3: st('3m'), r6: st('6m'), r12: st('1y'), r3y: st('3y'),
        cu: C.corr(g.id, 'mac_usd', '3y'), cc: C.corr(g.id, 'glo_copper', '3y'), cb: C.corr(g.id, 'glo_brent', '3y'), cs: C.corr(g.id, 'glo_sp500', '3y'),
      };
    }).sort((a, b) => (b.cur.ret || -9) - (a.cur.ret || -9));
    const gRows = rows.map(r => `<tr data-tgo="${esc(r.g.id)}" style="cursor:pointer">
      <td><span class="nm">${esc(r.g.name)}</span></td>
      <td class="num ${cls(r.r1.ret)}">${pct(r.r1.ret, 0)}</td>
      <td class="num ${cls(r.r3.ret)}">${pct(r.r3.ret, 0)}</td>
      <td class="num ${cls(r.r6.ret)}">${pct(r.r6.ret, 0)}</td>
      <td class="num ${cls(r.cur.ret)}"><b>${pct(r.cur.ret)}</b></td>
      <td class="num ${cls(r.r12.ret)}">${pct(r.r12.ret, 0)}</td>
      <td class="num ${cls(r.r3y.ret)}">${pct(r.r3y.ret, 0)}</td>
      <td class="num">${pct(r.cur.vol, 0)}</td>
      <td class="num dn">${pct(r.cur.mdd, 0)}</td>
      <td class="num">${r.cu == null ? '—' : snum(r.cu, 2)}</td>
      <td class="num">${r.cc == null ? '—' : snum(r.cc, 2)}</td>
      <td class="num">${r.cb == null ? '—' : snum(r.cb, 2)}</td>
      <td class="num">${r.cs == null ? '—' : snum(r.cs, 2)}</td></tr>`).join('');

    const drv = AN.drivers(D());
    const stateOf = k => drv.find(x => x.key === k);
    const gloKeys = Object.keys(D().assets).filter(k => k.startsWith('glo_') && A(k));
    const gloRows = gloKeys.map(k => {
      const a = A(k); const st = r => C.stat(k, r, 'usd');
      const lastM = a.m && a.m.length ? a.m.slice(-60) : [];
      const lv = lastM.length ? lastM[lastM.length - 1][1] : null;
      let p5 = null;
      if (lastM.length >= 12 && lv > 0) { let b = 0; for (const p of lastM) if (p[1] <= lv) b++; p5 = b / lastM.length; }
      const d = stateOf(k);
      return { k, a, d, r1: st('1m'), r3: st('3m'), r6: st('6m'), r12: st('1y'), cur: st(T.range), r3y: st('3y'), p5, lv };
    }).sort((x, y) => (y.cur.ret || -9) - (x.cur.ret || -9));
    const gloHtml = gloRows.map(r => `<tr data-tgo="${esc(r.k)}" style="cursor:pointer">
      <td><span class="nm">${esc(r.a.name)}</span></td>
      <td class="num">${r.lv == null ? '—' : esc(C.fmtValue(r.a, r.lv))}</td>
      <td class="num ${cls(r.r1.ret)}">${pct(r.r1.ret, 0)}</td>
      <td class="num ${cls(r.r3.ret)}">${pct(r.r3.ret, 0)}</td>
      <td class="num ${cls(r.r6.ret)}">${pct(r.r6.ret, 0)}</td>
      <td class="num ${cls(r.cur.ret)}"><b>${pct(r.cur.ret)}</b></td>
      <td class="num ${cls(r.r12.ret)}">${pct(r.r12.ret, 0)}</td>
      <td class="num ${cls(r.r3y.ret)}">${pct(r.r3y.ret, 0)}</td>
      <td class="num">${r.p5 == null ? '—' : C.fa(Math.round(r.p5 * 100)) + '٪'}</td>
      <td>${r.d ? statePill(r.d.stateTone, r.d.state) : '—'}</td></tr>`).join('');

    body.innerHTML = toolbar() +
      card('داده‌های خام کنار هم — بدون الگوریتم و بدون امتیاز', '⚖️',
        `<p class="note" style="margin-top:0">در این تب هیچ مدل یا پیش‌بینی‌ای نیست؛ فقط عددهای واقعی کنار هم چیده شده‌اند تا خودت مقایسه کنی. بازده‌ها ${T.unit === 'rial' ? 'ریالی' : 'دلاری'} و نوسان و بیشترین افت از بازده ماهانه‌ی همان بازه‌اند. همبستگی‌ها از ۳ سال گذشته‌اند (ریالی برای صنایع ایران، دلاری برای بازار جهانی).</p>`) +
      card(`همه‌ی صنایع (${C.fa(rows.length)}) — ${C.range(T.range).label} ${T.unit === 'rial' ? 'ریالی' : 'دلاری'}`, '🏭',
        `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>صنعت</th><th class="num">۱ ماه</th><th class="num">۳ ماه</th><th class="num">۶ ماه</th><th class="num">${esc(C.range(T.range).label)}</th><th class="num">۱ سال</th><th class="num">۳ سال</th><th class="num">نوسان سالانه</th><th class="num">بیشترین افت</th><th class="num">همبستگی با دلار</th><th class="num">با مس</th><th class="num">با نفت</th><th class="num">با S&amp;P</th></tr></thead><tbody>${gRows}</tbody></table></div>
        <p class="note">روی هر صنعت بزن تا در تب مقایسه باز شود. صنایع بر اساس بازده بازه‌ی انتخابی مرتب شده‌اند.</p>`) +
      card(`کالاها و بازارهای جهانی (${C.fa(gloRows.length)}) — ${C.range(T.range).label} به دلار`, '🌍',
        `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>بازار</th><th class="num">قیمت</th><th class="num">۱ ماه</th><th class="num">۳ ماه</th><th class="num">۶ ماه</th><th class="num">${esc(C.range(T.range).label)}</th><th class="num">۱ سال</th><th class="num">۳ سال</th><th class="num">صدک ۵ ساله</th><th>وضعیت</th></tr></thead><tbody>${gloHtml}</tbody></table></div>
        <p class="note">قیمت قراردادهای کشاورزی (ذرت، گندم، سویا، شکر، …) به سنت است و در ستون قیمت با واحد خودش نوشته شده. «وضعیت» فقط برای کالاها و محرک‌های تب «پیوند جهانی» محاسبه شده است.</p>`);
  }

  // ================================================================ تب صنایع
  function renderSectors() {
    const body = $('sectorsBody');
    const rows = C.industryRank(T.range, T.unit);
    if (!rows.length) { body.innerHTML = toolbar() + card('صنایع', '🏭', '<p class="note">داده‌ای نیست.</p>'); return; }
    if (!rows.some(r => r.key === T.sector)) T.sector = rows[0].key;
    const top = rows[0], bot = rows[rows.length - 1];
    const pos = rows.filter(r => r.ret > 0).length;
    const med = rows.map(r => r.ret).sort((a, b) => a - b)[Math.floor(rows.length / 2)];
    const maxAbs = Math.max(...rows.map(r => Math.abs(r.ret))) || 1;
    const list = rows.map(r => barRow(r.name, r.ret, maxAbs, { rank: r.rank, sel: r.key === T.sector, go: null })).join('');
    // برای کلیک روی صنعت، از data-tgo استفاده نمی‌کنیم چون باید T.sector عوض شود؛ d attribute جدا
    const barsCustom = rows.map(r => `<div class="bar-row ${r.key === T.sector ? 'sel' : ''}" data-tsector="${esc(r.key)}" style="cursor:pointer">
      ${r.rank === 1 ? '🥇' : r.rank === 2 ? '🥈' : r.rank === 3 ? '🥉' : `<span class="rank-num">${C.fa(r.rank)}</span>`}
      <span class="bl">${esc(r.name)}</span>
      <span class="bar-track"><i class="${r.ret < 0 ? 'neg' : ''}" style="width:${Math.max(2, Math.abs(r.ret) / maxAbs * 100)}%"></i></span>
      <span class="bv ${r.ret < 0 ? 'dn' : 'up'}">${pct(r.ret)}</span></div>`).join('');
    void list;
    const g = groupOf(T.sector), sel = rows.find(r => r.key === T.sector);
    const mem = C.groupRank(T.sector, T.range, T.unit);
    const memRows = mem.slice(0, 60).map(r => `<tr data-tgo="${esc(r.key)}" style="cursor:pointer">
      <td><span class="rank-num">${C.fa(r.rank)}</span></td>
      <td><span class="nm">${esc(r.sym)}<small>${esc(r.name)}</small></span></td>
      <td>${esc(r.market || '')}</td>
      <td class="num">${r.price == null ? '—' : esc(C.fmtToman(r.price))}</td>
      <td class="num">${r.mcap ? esc(C.fmtToman(r.mcap)) : '—'}</td>
      <td class="num ${cls(r.ret)}"><b>${pct(r.ret)}</b></td>
      <td class="num dn">${pct(r.mdd, 0)}</td></tr>`).join('');
    const st = C.stat(T.sector, T.range, T.unit);
    const idxRet = C.stat('idx_1450', T.range, T.unit);
    const grpIdxKey = (g && g.idx && A(g.idx)) ? g.idx : T.sector;
    const insights = [
      ins('good', '🥇', `بهترین صنعت در ${esc(C.range(T.range).label)}: <b>${esc(top.name)}</b> با <b class="up">${pct(top.ret)}</b> · ضعیف‌ترین: <b>${esc(bot.name)}</b> با <b class="dn">${pct(bot.ret)}</b>.`),
      ins('info', '📊', `${C.fa(pos)} صنعت از ${C.fa(rows.length)} صنعت مثبت بودند؛ میانه‌ی بازده صنایع <b class="${cls(med)}">${pct(med)}</b> و شاخص کل <b class="${cls(idxRet.ret)}">${pct(idxRet.ret)}</b>. فاصله‌ی بهترین و بدترین ${C.fa((top.ret - bot.ret).toFixed(0))} واحد درصد است؛ یعنی پول در این بازه یک‌جا جمع شده است.`),
    ];
    body.innerHTML = toolbar() +
      `<div class="insights">${insights.join('')}</div>` +
      card(`رتبه‌بندی ${C.fa(rows.length)} صنعت — ${C.range(T.range).label} (${T.unit === 'rial' ? 'ریالی' : 'دلاری'})`, '🏭',
        `<div class="bars" style="max-height:430px;overflow:auto">${barsCustom}</div>
        <p class="note">هر صنعت با شاخص خودش سنجیده می‌شود؛ روی هر صنعت بزن تا نمادهایش را ببینی. یکی از بهترین راه‌ها برای فهمیدن «پول کجا رفته» مقایسه‌ی همین جدول در بازه‌های مختلف است.</p>`) +
      card(`صنعت «${g ? g.name : ''}» — ${C.range(T.range).label}`, '🧩',
        `<div class="group-summary"><span class="pill">رتبه: <b>${C.fa(sel.rank)}</b> از ${C.fa(rows.length)}</span><span class="pill">بازده صنعت: <b class="${cls(st.ret)}">${pct(st.ret)}</b></span><span class="pill">نوسان سالانه: <b>${pct(st.vol, 0)}</b></span><span class="pill">بیشترین افت: <b class="dn">${pct(st.mdd, 0)}</b></span><span class="pill">${C.fa(mem.length)} نماد با سابقه‌ی کامل</span></div>
        <div class="chips peers" style="margin-bottom:8px"><button type="button" data-tgo="${esc(grpIdxKey)}" class="on">📈 شاخص این صنعت در تب مقایسه</button></div>
        <div class="tbl-wrap"><table class="tbl"><thead><tr><th class="num">#</th><th>نماد</th><th>بازار</th><th class="num">قیمت پایانی</th><th class="num">ارزش بازار</th><th class="num">بازده ${esc(C.range(T.range).label)}</th><th class="num">بیشترین افت</th></tr></thead><tbody>${memRows || '<tr><td colspan="7" class="mut">برای این بازه نمادی با سابقه‌ی کامل نیست؛ بازه‌ی کوتاه‌تری انتخاب کن.</td></tr>'}</tbody></table></div>
        ${mem.length > 60 ? `<p class="note">۶۰ نماد اول نمایش داده شده؛ برای بقیه از تب مقایسه جست‌وجو کن.</p>` : ''}`) +
      card('نمودار صنعت انتخابی در برابر شاخص کل و دلار', '📈',
        chartHTML('ch_sec', 'نمودار مقایسه‌ی صنعت با شاخص کل و دلار') +
        `<p class="note">از ${esc(C.dateFa(C.msIso(C.isoMs(C.asOf()) - C.range(T.range).days * DAY)))} = ۱۰۰ (${T.unit === 'rial' ? 'ریالی' : 'دلاری'}).</p>`);
    setTimeout(() => {
      if (T.tab !== 'sectors') return;
      const keys = [T.sector].concat(['idx_1450', g && g.idx && A(g.idx) ? g.idx : null, 'mac_usd'].filter(k => k && k !== T.sector));
      mountChart('ch_sec', buildNorm(keys, T.unit, T.range));
    }, 0);
  }

  // ================================================================ تب شاخص‌ها
  function renderIndices() {
    const body = $('indicesBody');
    const mainKeys = ['idx_1450', 'idx_1488', 'idx_1464', 'idx_1456', 'idx_1470', 'idx_1484', 'idx_1493'].filter(k => A(k));
    const rows = mainKeys.map(k => {
      const a = A(k); const st = r => C.stat(k, r, T.unit);
      return { k, a, r1: st('1m'), r3: st('3m'), r6: st('6m'), r12: st('1y'), cur: st(T.range), r3y: st('3y'), r5y: st('5y') };
    }).sort((x, y) => (y.cur.ret || -9) - (x.cur.ret || -9));
    const rowHtml = rows.map((r, i) => `<tr data-tgo="${esc(r.k)}" style="cursor:pointer">
      <td><span class="rank-num">${C.fa(i + 1)}</span></td>
      <td><span class="nm">${esc(r.a.name)}</span></td>
      <td class="num ${cls(r.cur.ret)}"><b>${pct(r.cur.ret)}</b></td>
      <td class="num ${cls(r.r1.ret)}">${pct(r.r1.ret, 0)}</td>
      <td class="num ${cls(r.r3.ret)}">${pct(r.r3.ret, 0)}</td>
      <td class="num ${cls(r.r6.ret)}">${pct(r.r6.ret, 0)}</td>
      <td class="num ${cls(r.r12.ret)}">${pct(r.r12.ret, 0)}</td>
      <td class="num ${cls(r.r3y.ret)}">${pct(r.r3y.ret, 0)}</td>
      <td class="num">${pct(r.cur.vol, 0)}</td>
      <td class="num dn">${pct(r.cur.mdd, 0)}</td></tr>`).join('');
    const ind = C.industryRank(T.range, T.unit).slice(0, 10);
    const maxAbs = Math.max(...ind.map(r => Math.abs(r.ret))) || 1;
    const indBars = ind.map(r => barRow(r.name, r.ret, maxAbs, { rank: r.rank, go: r.key })).join('');
    const main = rows[0], weak = rows[rows.length - 1];
    const insights = [
      ins('info', '📈', `در ${esc(C.range(T.range).label)} (${T.unit === 'rial' ? 'ریالی' : 'دلاری'})، قوی‌ترین شاخص اصلی <b>${esc(main.a.name)}</b> با <b class="up">${pct(main.cur.ret)}</b> و ضعیف‌ترین <b>${esc(weak.a.name)}</b> با <b class="dn">${pct(weak.cur.ret)}</b> بود.`),
      ins('info', '🌐', `مقایسه‌ی شاخص کل با دلار در این بازه: شاخص کل ${pct(rows.find(r => r.k === 'idx_1450') ? rows.find(r => r.k === 'idx_1450').cur.ret : null)} در برابر دلار ${pct(C.stat('mac_usd', T.range, 'rial').ret)}. اگر شاخص کمتر از دلار رشد کند، بازار سهام به دلار عقب مانده است.`),
    ];
    body.innerHTML = toolbar() +
      `<div class="insights">${insights.join('')}</div>` +
      card('شاخص‌های اصلی بورس و فرابورس', '📈',
        `<div class="tbl-wrap"><table class="tbl"><thead><tr><th class="num">#</th><th>شاخص</th><th class="num">${esc(C.range(T.range).label)}</th><th class="num">۱ ماه</th><th class="num">۳ ماه</th><th class="num">۶ ماه</th><th class="num">۱ سال</th><th class="num">۳ سال</th><th class="num">نوسان</th><th class="num">بیشترین افت</th></tr></thead><tbody>${rowHtml}</tbody></table></div>
        <p class="note">روی هر شاخص بزن تا در تب مقایسه باز شود و با بقیه مقایسه شود. «شاخص کل هم‌وزن» عملکرد سهم‌های کوچک را بهتر نشان می‌دهد و «شاخص کل» تحت تأثیر سهم‌های بزرگ است.</p>`) +
      card('مقایسه‌ی روند شاخص‌های اصلی', '📊',
        chartHTML('ch_idx', 'نمودار مقایسه‌ی شاخص‌های اصلی') +
        `<p class="note">از ${esc(C.dateFa(C.msIso(C.isoMs(C.asOf()) - C.range(T.range).days * DAY)))} = ۱۰۰ (${T.unit === 'rial' ? 'ریالی' : 'دلاری'}).</p>`) +
      card(`۱۰ صنعت برتر در ${esc(C.range(T.range).label)}`, '🏭',
        `<div class="bars">${indBars}</div><p class="note">این جدول فقط شاخص صنایع است؛ برای همه‌ی صنایع و نمادهایشان تب «صنایع» را ببین.</p>`);
    setTimeout(() => {
      if (T.tab !== 'indices') return;
      mountChart('ch_idx', buildNorm(mainKeys, T.unit, T.range));
    }, 0);
  }

  // ================================================================ تب طلا، سکه و ارز
  function renderMacro() {
    const body = $('macroBody');
    const keys = ['mac_usd', 'mac_eur', 'mac_tether', 'mac_gold18', 'mac_mesghal', 'mac_coin', 'glo_gold_oz'].filter(k => A(k));
    const rows = keys.map(k => {
      const a = A(k); const unit = a.t === 'glo' ? 'usd' : 'rial';
      const st = r => C.stat(k, r, unit);
      return { k, a, unit, r1: st('1m'), r3: st('3m'), r6: st('6m'), r12: st('1y'), cur: st(T.range), r3y: st('3y'), usdCur: C.stat(k, T.range, 'usd') };
    });
    const sorted = rows.slice().sort((x, y) => (y.cur.ret || -9) - (x.cur.ret || -9));
    const lastOf = k => { const s = C.unitSeries(k, 'rial'); return s.length ? s[s.length - 1][1] : null; };
    const coin = lastOf('mac_coin'), g18 = lastOf('mac_gold18'), mes = lastOf('mac_mesghal'), usd = lastOf('mac_usd');
    const goz = (() => { const s = C.unitSeries('glo_gold_oz', 'usd'); return s.length ? s[s.length - 1][1] : null; })();
    const items = [];
    if (coin && g18) {
      const bubble = coin / (g18 * 9.76) - 1;   // سکه‌ی امامی ≈ ۹٫۷۶ گرم طلای ۱۸ عیار
      items.push(ins(Math.abs(bubble) > 0.1 ? 'warn' : 'info', '🪙', `حباب تقریبی سکه‌ی امامی نسبت به طلای ۱۸ عیار: <b class="${cls(bubble)}">${pct(bubble)}</b> (سکه‌ی امامی حدود ۹٫۷۶ گرم طلای ۱۸ عیار معادل دارد). ${bubble > 0.05 ? 'یعنی سکه گران‌تر از طلای داخلش معامله می‌شود.' : bubble < -0.05 ? 'یعنی سکه ارزان‌تر از طلای داخلش است.' : 'نزدیک ارزش ذاتی است.'}`));
    }
    if (mes && g18) {
      const m = mes / (g18 * 4.6083) - 1;
      items.push(ins('info', '⚖️', `مثقال طلا نسبت به طلای ۱۸ عیار: <b class="${cls(m)}">${pct(m)}</b> (هر مثقال ۴٫۶۰۸۳ گرم طلای ۱۸ عیار است).`));
    }
    if (g18 && goz && usd) {
      const implied = g18 / (goz / 31.1035);       // دلاری که قیمت طلای داخلی می‌گوید
      const prem = implied / usd - 1;
      items.push(ins('info', '💵', `دلار ضمنی از روی طلای ۱۸ عیار و انس جهانی: <b>${esc(C.fmtToman(implied))}</b> در برابر دلار آزاد <b>${esc(C.fmtToman(usd))}</b> (<b class="${cls(prem)}">${pct(prem)}</b>). یعنی طلای داخلی حدود ${prem >= 0 ? 'گران‌تر' : 'ارزان‌تر'} از قیمت جهانی است.`));
    }
    if (sorted.length) {
      items.push(ins('info', '🏆', `در ${esc(C.range(T.range).label)} (${T.unit === 'rial' ? 'ریالی' : 'دلاری'})، بیشترین رشد بین طلا، سکه و ارز: <b>${esc(sorted[0].a.name)}</b> ${pct(sorted[0].cur.ret)} · کمترین: <b>${esc(sorted[sorted.length - 1].a.name)}</b> ${pct(sorted[sorted.length - 1].cur.ret)}.`));
    }
    const rowHtml = sorted.map(r => `<tr data-tgo="${esc(r.k)}" style="cursor:pointer">
      <td><span class="nm">${esc(r.a.name)}</span></td>
      <td class="num">${r.a.t === 'glo' ? esc(C.fmtValue(r.a, r.a.m.length ? r.a.m[r.a.m.length - 1][1] : null)) : (C.unitSeries(r.k, 'rial').length ? esc(C.fmtToman(C.unitSeries(r.k, 'rial').slice(-1)[0][1])) : '—')}</td>
      <td class="num ${cls(r.r1.ret)}">${pct(r.r1.ret, 0)}</td>
      <td class="num ${cls(r.r3.ret)}">${pct(r.r3.ret, 0)}</td>
      <td class="num ${cls(r.r6.ret)}">${pct(r.r6.ret, 0)}</td>
      <td class="num ${cls(r.cur.ret)}"><b>${pct(r.cur.ret)}</b></td>
      <td class="num ${cls(r.r12.ret)}">${pct(r.r12.ret, 0)}</td>
      <td class="num ${cls(r.r3y.ret)}">${pct(r.r3y.ret, 0)}</td>
      <td class="num ${cls(r.usdCur.ret)}">${pct(r.usdCur.ret, 0)}</td>
      <td class="num dn">${pct(r.cur.mdd, 0)}</td></tr>`).join('');
    body.innerHTML = toolbar() +
      `<div class="insights">${items.join('')}</div>` +
      card('طلا، سکه، دلار و تتر', '🪙',
        `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>دارایی</th><th class="num">قیمت فعلی</th><th class="num">۱ ماه</th><th class="num">۳ ماه</th><th class="num">۶ ماه</th><th class="num">${esc(C.range(T.range).label)}</th><th class="num">۱ سال</th><th class="num">۳ سال</th><th class="num">بازه به دلار</th><th class="num">بیشترین افت</th></tr></thead><tbody>${rowHtml}</tbody></table></div>
        <p class="note">بازده‌ها ${T.unit === 'rial' ? 'ریالی' : 'دلاری'} است؛ ستون «بازه به دلار» همیشه قدرت خرید دلاری همان بازه را نشان می‌دهد. انس طلا به دلار است و در حالت ریالی با دلار آزاد به تومان تبدیل شده.</p>`) +
      card('نمودار طلا، سکه، دلار و تتر', '📈',
        chartHTML('ch_mac', 'نمودار مقایسه‌ی طلا، سکه، دلار و تتر') +
        `<p class="note">از ${esc(C.dateFa(C.msIso(C.isoMs(C.asOf()) - C.range(T.range).days * DAY)))} = ۱۰۰ (${T.unit === 'rial' ? 'ریالی' : 'دلاری'}).</p>`);
    setTimeout(() => {
      if (T.tab !== 'macro') return;
      mountChart('ch_mac', buildNorm(keys, T.unit, T.range));
    }, 0);
  }

  // ================================================================ تب بازار جهانی
  function renderGlobal() {
    const body = $('globalBody');
    const keys = Object.keys(D().assets).filter(k => k.startsWith('glo_') && A(k));
    const drv = AN.drivers(D());
    const stateOf = k => drv.find(x => x.key === k);
    const rows = keys.map(k => {
      const a = A(k); const st = r => C.stat(k, r, 'usd');
      const lastM = a.m && a.m.length ? a.m.slice(-60) : [];
      const lv = lastM.length ? lastM[lastM.length - 1][1] : null;
      let p5 = null;
      if (lastM.length >= 12 && lv > 0) { let b = 0; for (const p of lastM) if (p[1] <= lv) b++; p5 = b / lastM.length; }
      return { k, a, d: stateOf(k), lv, p5, r1: st('1m'), r3: st('3m'), r6: st('6m'), r12: st('1y'), cur: st(T.range), r3y: st('3y') };
    }).sort((x, y) => (y.cur.ret || -9) - (x.cur.ret || -9));
    const on = keys.filter(k => T.gpeers[k]);
    if (on.length < 2) for (const k of ['glo_sp500', 'glo_gold_oz', 'glo_copper', 'glo_brent']) if (!T.gpeers[k] && A(k)) { T.gpeers[k] = true; if (keys.filter(x => T.gpeers[x]).length >= 4) break; }
    const chips = keys.map(k => `<button type="button" data-tgpeer="${esc(k)}" class="${T.gpeers[k] ? 'on' : 'off'}"><i style="background:${T.gpeers[k] ? COLORS[keys.indexOf(k) % COLORS.length] : '#64748b'};color:${T.gpeers[k] ? COLORS[keys.indexOf(k) % COLORS.length] : '#64748b'}"></i>${esc(A(k).name)}</button>`).join('');
    const rowHtml = rows.map((r, i) => `<tr data-tgo="${esc(r.k)}" style="cursor:pointer">
      <td><span class="rank-num">${C.fa(i + 1)}</span></td>
      <td><span class="nm">${esc(r.a.name)}</span></td>
      <td class="num">${r.lv == null ? '—' : esc(C.fmtValue(r.a, r.lv))}</td>
      <td class="num ${cls(r.r1.ret)}">${pct(r.r1.ret, 0)}</td>
      <td class="num ${cls(r.r3.ret)}">${pct(r.r3.ret, 0)}</td>
      <td class="num ${cls(r.r6.ret)}">${pct(r.r6.ret, 0)}</td>
      <td class="num ${cls(r.cur.ret)}"><b>${pct(r.cur.ret)}</b></td>
      <td class="num ${cls(r.r12.ret)}">${pct(r.r12.ret, 0)}</td>
      <td class="num ${cls(r.r3y.ret)}">${pct(r.r3y.ret, 0)}</td>
      <td class="num">${r.p5 == null ? '—' : C.fa(Math.round(r.p5 * 100)) + '٪'}</td>
      <td>${r.d ? statePill(r.d.stateTone, r.d.state) : '—'}</td></tr>`).join('');
    const cmd = rows.filter(r => r.a.unit !== 'index' && r.d);
    const ind = rows.filter(r => r.a.unit === 'index' && !r.d);
    const topC = cmd[0], botC = cmd[cmd.length - 1], topI = ind[0];
    const insights = [];
    if (topC) insights.push(ins('good', '🌍', `در ${esc(C.range(T.range).label)} به دلار، بیشترین رشد بین کالاها: <b>${esc(topC.a.name)}</b> ${pct(topC.cur.ret)} · کمترین: <b>${esc(botC.a.name)}</b> ${pct(botC.cur.ret)}.`));
    if (topI) insights.push(ins('info', '📈', `قوی‌ترین شاخص سهام جهان: <b>${esc(topI.a.name)}</b> با ${pct(topI.cur.ret)}.`));
    const tight = rows.filter(r => r.d && r.d.stateTone === 'tight'), glut = rows.filter(r => r.d && r.d.stateTone === 'glut');
    if (tight.length || glut.length) insights.push(ins('warn', '⚖️', `نزدیک سقف ۵ ساله: ${tight.length ? tight.map(r => `<b>${esc(r.d.name)}</b>`).join('، ') : '—'} · نزدیک کف ۵ ساله: ${glut.length ? glut.map(r => `<b>${esc(r.d.name)}</b>`).join('، ') : '—'}.`));
    body.innerHTML = toolbar() +
      `<div class="insights">${insights.join('')}</div>` +
      card('نمودار بازارهای جهانی (به دلار)', '🌍',
        `<div class="chips peers">${chips}</div>` + chartHTML('ch_glo', 'نمودار بازارهای جهانی') +
        `<p class="note">روی هر کالا/شاخص در جدول پایین بزن تا در تب مقایسه باز شود؛ برای تغییر خطوط نمودار روی چیپ‌های بالا بزن. همه به دلار آمریکا هستند و از ${esc(C.dateFa(C.msIso(C.isoMs(C.asOf()) - C.range(T.range).days * DAY)))} = ۱۰۰ شروع می‌شوند.</p>`) +
      card(`رتبه‌بندی ${C.fa(rows.length)} بازار جهانی — ${C.range(T.range).label}`, '📊',
        `<div class="tbl-wrap"><table class="tbl"><thead><tr><th class="num">#</th><th>بازار</th><th class="num">قیمت</th><th class="num">۱ ماه</th><th class="num">۳ ماه</th><th class="num">۶ ماه</th><th class="num">${esc(C.range(T.range).label)}</th><th class="num">۱ سال</th><th class="num">۳ سال</th><th class="num">صدک ۵ ساله</th><th>وضعیت</th></tr></thead><tbody>${rowHtml}</tbody></table></div>
        <p class="note">بازده‌ها به دلار آمریکاست. قیمت قراردادهای کشاورزی به سنت است (مثلاً ذرت و گندم و سویا به سنت در هر بوشل).</p>`);
    setTimeout(() => {
      if (T.tab !== 'global') return;
      const active = keys.filter(k => T.gpeers[k]);
      mountChart('ch_glo', buildNorm(active, 'usd', T.range, null, k => COLORS[keys.indexOf(k) % COLORS.length]));
    }, 0);
  }

  // ================================================================ تب صندوق‌ها
  const FD = () => (D().funds && D().funds.items) || [];
  const BD = () => (D().bonds && D().bonds.items) || [];

  function renderFunds() {
    const body = $('fundsBody');
    const all = FD();
    if (!all.length) { body.innerHTML = card('صندوق‌ها', '🏦', '<p class="note">داده‌ی صندوق‌ها در این نسخه نیست؛ دکمه‌ی «به‌روزرسانی» را در بالای صفحه بزن.</p>'); return; }
    const cats = [['all', 'همه'], ['gold', 'طلا'], ['silver', 'نقره'], ['fixed-income', 'درآمد ثابت'], ['equity', 'سهامی'], ['leveraged', 'اهرمی'], ['mixed', 'مختلط'], ['sector', 'بخشی'], ['index', 'شاخصی']].filter(c => c[0] === 'all' || all.some(f => f.cat === c[0]));
    const sorts = [['assets', 'دارایی (همت)'], ['r1y', 'بازده ۱ سال'], ['r1m', 'بازده ۱ ماه'], ['bubble', 'حباب'], ['y30', 'سود ۳۰ روز'], ['inflow', 'ورود پول ۳۰ روز'], ['nav', 'NAV ابطال']];
    if (!cats.some(c => c[0] === T.fundCat)) T.fundCat = 'all';
    if (!sorts.some(s => s[0] === T.fundSort)) T.fundSort = 'assets';
    const val = f => T.fundSort === 'assets' ? (f.assets || 0) : T.fundSort === 'inflow' ? (f.inflow || 0) : (f[T.fundSort] == null ? -1e12 : f[T.fundSort]);
    const list = all.filter(f => T.fundCat === 'all' || f.cat === T.fundCat).sort((a, b) => val(b) - val(a));
    const totalAssets = all.reduce((s, f) => s + (f.assets || 0), 0);
    const biggest = all.slice().sort((a, b) => (b.assets || 0) - (a.assets || 0))[0];
    const best1y = all.filter(f => f.r1y != null).sort((a, b) => b.r1y - a.r1y)[0];
    const worst1y = all.filter(f => f.r1y != null).sort((a, b) => a.r1y - b.r1y)[0];
    const withBub = all.filter(f => f.bubble != null && f.cat !== 'fixed-income');
    const med = a => { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
    const goldB = withBub.filter(f => f.cat === 'gold' || f.cat === 'silver');
    const items = [];
    items.push(ins('info', '🏦', `${C.fa(all.length)} صندوق با مجموع دارایی حدود <b>${esc(C.fmtNum(totalAssets, 0))} همت</b> (هر همت = هزار میلیارد تومان). بزرگ‌ترین صندوق: <b>${esc(biggest.name)}</b> با ${esc(C.fmtNum(biggest.assets || 0, 1))} همت.`));
    if (best1y) items.push(ins('good', '🏆', `بیشترین بازده یک سال: <b>${esc(best1y.name)}</b> <b class="up">${pct(best1y.r1y / 100, 1)}</b> · کمترین: <b>${esc(worst1y.name)}</b> <b class="dn">${pct(worst1y.r1y / 100, 1)}</b>.`));
    if (goldB.length) items.push(ins('warn', '🪙', `میانه‌ی حباب صندوق‌های طلا و نقره: <b class="${cls(med(goldB.map(f => f.bubble)) / 100)}">${snum(med(goldB.map(f => f.bubble)), 2)}٪</b> نسبت به NAV ابطال. حباب مثبت یعنی صندوق گران‌تر از ارزش دارایی‌هایش معامله می‌شود؛ منفی یعنی زیر ارزش می‌خری.`));
    items.push(ins('info', '📌', `حباب = قیمت تابلو ÷ NAV ابطال − ۱. NAV را مدیر صندوق اعلام می‌کند و تاریخ آن در کنار عدد می‌آید. برای صندوق درآمد ثابت حباب باید نزدیک صفر باشد؛ منفی محسوس یعنی خرید زیر NAV.`));

    const chipHTML = cats.map(c => `<button type="button" data-tfcat="${esc(c[0])}" class="${T.fundCat === c[0] ? 'on' : 'off'}">${esc(c[1])}</button>`).join('');
    const sortHTML = sorts.map(s => `<button type="button" data-tfsort="${esc(s[0])}" class="${T.fundSort === s[0] ? 'on' : 'off'}">${esc(s[1])}</button>`).join('');
    const rowHtml = list.slice(0, 250).map(f => {
      const sub = [f.type, f.target, f.mgr, f.trade].filter(Boolean).join(' · ');
      const yieldTxt = f.cat === 'fixed-income' ? (f.y30 == null ? '—' : C.fmtNum(f.y30, 1) + '٪') : '—';
      return `<tr>
        <td><span class="nm">${esc(f.name)}<small>${esc(sub)}</small></span></td>
        <td class="num">${f.assets == null ? '—' : esc(C.fmtNum(f.assets, 1)) + ' همت'}</td>
        <td class="num">${f.nav == null ? '—' : esc(C.fmtNum(f.nav, 0))}</td>
        <td class="num">${f.price == null ? '—' : esc(C.fmtNum(f.price, 0))}</td>
        <td class="num ${cls(f.bubble)}">${f.bubble == null ? '—' : snum(f.bubble, 2) + '٪'}</td>
        <td class="num ${cls(f.r1m)}">${f.r1m == null ? '—' : pct(f.r1m / 100, 1)}</td>
        <td class="num ${cls(f.r3m)}">${f.r3m == null ? '—' : pct(f.r3m / 100, 1)}</td>
        <td class="num ${cls(f.r6m)}">${f.r6m == null ? '—' : pct(f.r6m / 100, 1)}</td>
        <td class="num ${cls(f.r1y)}"><b>${f.r1y == null ? '—' : pct(f.r1y / 100, 1)}</b></td>
        <td class="num ${cls(f.rytd)}">${f.rytd == null ? '—' : pct(f.rytd / 100, 1)}</td>
        <td class="num">${yieldTxt}</td>
        <td class="num ${cls(f.inflow)}">${f.inflow == null ? '—' : snum(f.inflow, 1) + ' همت'}</td></tr>`;
    }).join('');

    const top1y = list.filter(f => f.r1y != null).slice().sort((a, b) => b.r1y - a.r1y).slice(0, 12);
    const max1y = Math.max(...top1y.map(f => Math.abs(f.r1y / 100))) || 1;
    const barHtml = top1y.map((f, i) => barRow(f.name, f.r1y / 100, max1y, { rank: i + 1, sub: f.type })).join('');
    const bubbleRows = withBub.filter(f => T.fundCat === 'all' || f.cat === T.fundCat).slice().sort((a, b) => b.bubble - a.bubble);
    const bRows = bubbleRows.slice(0, 8).concat(bubbleRows.slice(-6)).map(f => `<tr>
      <td><span class="nm">${esc(f.name)}<small>${esc(f.type)}</small></span></td>
      <td class="num">${f.price == null ? '—' : esc(C.fmtNum(f.price, 0))}</td>
      <td class="num">${f.nav == null ? '—' : esc(C.fmtNum(f.nav, 0))}</td>
      <td class="num ${cls(f.bubble)}"><b>${f.bubble == null ? '—' : snum(f.bubble, 2) + '٪'}</b></td>
      <td class="num ${cls(f.r1y)}">${f.r1y == null ? '—' : pct(f.r1y / 100, 1)}</td></tr>`).join('');

    body.innerHTML = `<div class="insights">${items.join('')}</div>` +
      card('فهرست صندوق‌ها', '🏦',
        `<div class="sub-h">دسته</div><div class="chips peers">${chipHTML}</div>
        <div class="sub-h">مرتب‌سازی</div><div class="chips peers">${sortHTML}</div>
        <div class="tbl-wrap"><table class="tbl"><thead><tr><th>صندوق</th><th class="num">دارایی</th><th class="num">NAV ابطال</th><th class="num">قیمت</th><th class="num">حباب</th><th class="num">۱ ماه</th><th class="num">۳ ماه</th><th class="num">۶ ماه</th><th class="num">۱ سال</th><th class="num">از ابتدای سال</th><th class="num">سود ۳۰ روز</th><th class="num">ورود پول ۳۰ روز</th></tr></thead><tbody>${rowHtml || '<tr><td colspan="12" class="mut">صندوقی در این دسته نیست.</td></tr>'}</tbody></table></div>
        <p class="note">${C.fa(list.length)} صندوق در این دسته/فیلتر. «دارایی» به همت است؛ «ورود پول ۳۰ روز» خالص ورود پول در ۳۰ روز گذشته است (منفی = خروج پول). «سود ۳۰ روز» فقط برای صندوق‌های درآمد ثابت است و سالانه‌شده است. قیمت‌ها به تومان برای هر واحد است.</p>`) +
      card('۱۲ صندوق با بیشترین بازده یک سال', '📈', `<div class="bars">${barHtml || '<p class="note">داده‌ای نیست.</p>'}</div>`) +
      card('حباب صندوق‌ها: گران‌ترین و ارزان‌ترین‌ها نسبت به NAV', '🫧',
        `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>صندوق</th><th class="num">قیمت</th><th class="num">NAV ابطال</th><th class="num">حباب</th><th class="num">۱ سال</th></tr></thead><tbody>${bRows || '<tr><td colspan="5" class="mut">حباب برای این دسته اعلام نشده است.</td></tr>'}</tbody></table></div>
        <p class="note">حباب مثبت یعنی قیمت بازار از ارزش دارایی‌ها بیشتر است. در صندوق طلا/نقره حباب بالا یعنی گران‌خرید؛ در صندوق اهرمی معمولاً نشانه‌ی هیجان است و در افت بازار سریع‌تر می‌ریزد. داده از صفحه‌ی عمومی چشم بورس (bourseeye.com) گرفته شده و در زمان ساخت فایل ذخیره شده است.</p>`);
  }

  // ================================================================ تب اوراق (اخزا، گام، صکوک)
  function renderBonds() {
    const body = $('bondsBody');
    const all = BD();
    if (!all.length) { body.innerHTML = card('اوراق بدهی', '📜', '<p class="note">داده‌ی اوراق در این نسخه نیست؛ دکمه‌ی «به‌روزرسانی» را در بالای صفحه بزن.</p>'); return; }
    const cats = [['all', 'همه'], ['اخزا', 'اسناد خزانه (اخزا)'], ['گام', 'اوراق گام'], ['صکوک', 'صکوک و اوراق بدهی']];
    const sorts = [['ytm', 'بازده تا سررسید (YTM)'], ['days', 'نزدیک‌ترین سررسید'], ['val', 'ارزش معامله'], ['chg', 'بیشترین تغییر٪'], ['trades', 'تعداد معاملات']];
    if (!cats.some(c => c[0] === T.bondCat)) T.bondCat = 'all';
    if (!sorts.some(s => s[0] === T.bondSort)) T.bondSort = 'ytm';
    const val = b => T.bondSort === 'days' ? -(b.days == null || b.days < 0 ? 1e9 : b.days) : (b[T.bondSort] == null ? -1e12 : b[T.bondSort]);
    const list = all.filter(b => T.bondCat === 'all' || b.cat === T.bondCat).sort((a, b) => val(b) - val(a));
    const med = a => { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
    const byCat = c => all.filter(b => b.cat === c);
    const idx = byCat('اخزا'), gam = byCat('گام'), suk = byCat('صکوک');
    const idxYtm = idx.map(b => b.ytm).filter(v => v != null);
    const allYtm = all.filter(b => b.ytm != null && b.ytm > 0 && b.ytm < 120);
    const best = allYtm.slice().sort((a, b) => b.ytm - a.ytm)[0];
    const near = all.filter(b => b.days != null && b.days >= 0).sort((a, b) => a.days - b.days)[0];
    const totalVal = all.reduce((s, b) => s + (b.val || 0), 0);
    const items = [];
    items.push(ins('info', '📜', `${C.fa(all.length)} ورقه‌ی بدهی: <b>${C.fa(idx.length)}</b> اسناد خزانه (اخزا)، <b>${C.fa(gam.length)}</b> اوراق گام و <b>${C.fa(suk.length)}</b> صکوک/اوراق بدهی. تاریخ داده: <b>${esc(C.fa((D().bonds && D().bonds.as_of) || '—'))}</b>.`));
    if (idxYtm.length) items.push(ins('good', '🏛️', `بازده تا سررسید (YTM) اخزا: میانه <b>${snum(med(idxYtm), 2)}٪</b> · کمترین <b>${snum(Math.min(...idxYtm), 2)}٪</b> · بیشترین <b>${snum(Math.max(...idxYtm), 2)}٪</b>. این عدد تقریباً بازده بدون ریسک بازار است؛ اگر بازده سود سهام از آن بیشتر باشد، سهام جذاب‌تر است.`));
    if (best) items.push(ins('warn', '📊', `بالاترین YTM در کل بازار اوراق: <b>${esc(best.name)}</b> (${esc(best.sym)}) با <b>${snum(best.ytm, 2)}٪</b> تا سررسید ${esc(C.fa(best.mat || '—'))}. YTM خیلی بالا معمولاً یا سررسید کوتاه دارد یا معامله‌ی کم‌حجم و ریسک نقدشوندگی.`));
    if (near) items.push(ins('info', '⏳', `نزدیک‌ترین سررسید: <b>${esc(near.name)}</b> (${esc(near.sym)}) در ${C.fa(near.days)} روز (${esc(C.fa(near.mat || '—'))}) با YTM ${near.ytm == null ? '—' : snum(near.ytm, 2) + '٪'}.`));
    items.push(ins('info', '💵', `ارزش کل معاملات ثبت‌شده در این جدول حدود <b>${esc(C.fmtNum(totalVal, 0))} میلیارد</b> است. جدول فقط اوراقی را دارد که در صفحه‌ی عمومی شاخص‌بان فهرست شده‌اند.`));

    const chipHTML = cats.map(c => `<button type="button" data-tbcat="${esc(c[0])}" class="${T.bondCat === c[0] ? 'on' : 'off'}">${esc(c[1])}</button>`).join('');
    const sortHTML = sorts.map(s => `<button type="button" data-tbsort="${esc(s[0])}" class="${T.bondSort === s[0] ? 'on' : 'off'}">${esc(s[1])}</button>`).join('');
    const rowHtml = list.map(b => `<tr>
      <td><span class="nm">${esc(b.sym)}<small>${esc(b.name)}</small></span></td>
      <td><span class="tag ${b.cat === 'اخزا' ? 'gold' : b.cat === 'گام' ? 'cyan' : 'pink'}">${esc(b.cat)}</span></td>
      <td>${esc(b.market || '—')}</td>
      <td class="num">${b.last == null ? '—' : esc(C.fmtNum(b.last, 0))}</td>
      <td class="num ${cls(b.chg)}">${b.chg == null ? '—' : snum(b.chg, 2) + '٪'}</td>
      <td class="num">${b.close == null ? '—' : esc(C.fmtNum(b.close, 0))}</td>
      <td class="num"><b>${b.ytm == null ? '—' : snum(b.ytm, 2) + '٪'}</b></td>
      <td class="num">${esc(C.fa(b.mat || '—'))}</td>
      <td class="num">${b.days == null ? '—' : C.fa(b.days)}</td>
      <td class="num">${b.trades == null ? '—' : esc(C.fmtNum(b.trades, 0))}</td>
      <td class="num">${b.vol == null ? '—' : esc(C.fmtNum(b.vol, 0))}</td>
      <td class="num">${b.val == null ? '—' : esc(C.fmtNum(b.val, 1))}</td></tr>`).join('');

    const topY = list.filter(b => b.ytm != null && b.ytm > 0 && b.ytm < 120).slice().sort((a, b) => b.ytm - a.ytm).slice(0, 12);
    const maxY = Math.max(...topY.map(b => Math.abs(b.ytm / 100))) || 1;
    const barHtml = topY.map((b, i) => barRow(b.sym, b.ytm / 100, maxY, { rank: i + 1, sub: b.cat + ' · ' + C.fa(b.mat || '—') })).join('');

    body.innerHTML = `<div class="insights">${items.join('')}</div>` +
      card('فهرست اوراق بدهی', '📜',
        `<div class="sub-h">نوع</div><div class="chips peers">${chipHTML}</div>
        <div class="sub-h">مرتب‌سازی</div><div class="chips peers">${sortHTML}</div>
        <div class="tbl-wrap"><table class="tbl"><thead><tr><th>نماد و نام</th><th>نوع</th><th>بازار</th><th class="num">آخرین قیمت</th><th class="num">تغییر٪</th><th class="num">پایانی</th><th class="num">YTM</th><th class="num">سررسید</th><th class="num">روز تا سررسید</th><th class="num">معاملات</th><th class="num">حجم</th><th class="num">ارزش (میلیارد)</th></tr></thead><tbody>${rowHtml || '<tr><td colspan="12" class="mut">ورقه‌ای در این نوع نیست.</td></tr>'}</tbody></table></div>
        <p class="note">${C.fa(list.length)} ورقه در این فیلتر. قیمت‌ها و YTM از صفحه‌ی عمومی شاخص‌بان (shakhesban.com) گرفته شده‌اند. YTM یعنی بازده سالانه‌ای که اگر ورقه را تا سررسید نگه داری می‌گیری (تقریبی)؛ اوراق با YTM بالا ممکن است معامله‌ی کم‌حجم داشته باشند و فروش آن‌ها سخت باشد.</p>`) +
      card('بالاترین بازده تا سررسید (YTM)', '📈', `<div class="bars">${barHtml || '<p class="note">داده‌ای نیست.</p>'}</div>
        <p class="note">YTM های بالای ۱۲۰٪ کنار گذاشته شده‌اند تا مقیاس نمودار خوانا بماند؛ عدد آن‌ها در جدول بالا هست. برای مقایسه با سهام، YTM اخزا را با بازده سود (E/P) سهام بسنج.</p>`);
  }

  // ================================================================ تب برترین‌ها
  function renderTop() {
    const body = $('topBody');
    const syms = Object.keys(D().assets).filter(k => D().assets[k].t === 'sym' && D().assets[k].m && D().assets[k].m.length >= 16);
    const rows = [];
    for (const k of syms) {
      const st = C.stat(k, T.range, T.unit);
      if (st.ret == null || st.partial) continue;
      const a = D().assets[k];
      rows.push({ k, a, ret: st.ret, mdd: st.mdd, vol: st.vol, cagr: st.cagr, n: st.n });
    }
    if (!rows.length) { body.innerHTML = toolbar() + card('برترین‌ها', '⭐', '<p class="note">داده‌ای نیست.</p>'); return; }
    const rs = r => r.ret || 0;
    const byRet = rows.slice().sort((x, y) => rs(y) - rs(x));
    const pos = rows.filter(r => r.ret > 0).length;
    const med = byRet[Math.floor(rows.length / 2)].ret;
    const medRows = byRet.map(r => r.ret).sort((a, b) => a - b);
    void med;
    const maxAbs = Math.max(...rows.map(r => Math.abs(r.ret))) || 1;
    const maxG = Math.max(...byRet.slice(0, 15).map(r => Math.abs(r.ret))) || 1;
    const topRows = byRet.slice(0, 15).map((r, i) => barRow(r.a.sym, r.ret, maxG, { rank: i + 1, sub: (groupOf(r.a.grp) || {}).name || '', go: r.k })).join('');
    const botRows = byRet.slice(-15).reverse().map((r, i) => barRow(r.a.sym, r.ret, maxG, { rank: rows.length - i, sub: (groupOf(r.a.grp) || {}).name || '', go: r.k })).join('');
    const riskAdj = rows.filter(r => r.vol != null && r.vol > 0.02 && r.n >= 6).map(r => Object.assign({}, r, { ra: r.ret / r.vol })).sort((x, y) => y.ra - x.ra).slice(0, 15);
    const maxRa = Math.max(...riskAdj.map(r => Math.abs(r.ra))) || 1;
    const riskRows = riskAdj.map((r, i) => barRow(r.a.sym, r.ra, maxRa, { rank: i + 1, sub: 'بازده/نوسان', go: r.k })).join('');
    const momList = [];
    for (const k of syms) {
      const a = D().assets[k];
      const s1y = C.stat(k, '1y', T.unit), s1m = C.stat(k, '1m', T.unit);
      if (s1y.ret == null || s1m.ret == null || s1y.partial) continue;
      const mom = (1 + s1y.ret) / (1 + Math.max(-0.95, s1m.ret)) - 1;
      momList.push({ k, a, ret: mom, r12: s1y.ret, r1: s1m.ret });
    }
    momList.sort((x, y) => y.ret - x.ret);
    const momTop = momList.slice(0, 15);
    const maxMom = Math.max(...momTop.map(r => Math.abs(r.ret))) || 1;
    const momRows = momTop.map((r, i) => barRow(r.a.sym, r.ret, maxMom, { rank: i + 1, sub: '۱۲ ماه: ' + pct(r.r12, 0), go: r.k })).join('');
    const bigCap = rows.filter(r => r.a.mcap).sort((x, y) => y.a.mcap - x.a.mcap).slice(0, 15);
    const capRows = bigCap.map(r => `<tr data-tgo="${esc(r.k)}" style="cursor:pointer"><td><span class="nm">${esc(r.a.sym)}<small>${esc(r.a.name)}</small></span></td><td>${esc((groupOf(r.a.grp) || {}).name || '')}</td><td class="num">${esc(C.fmtToman(r.a.mcap))}</td><td class="num ${cls(r.ret)}">${pct(r.ret)}</td></tr>`).join('');
    const insights = [
      ins('info', '📊', `در ${esc(C.range(T.range).label)} (${T.unit === 'rial' ? 'ریالی' : 'دلاری'}) از ${C.fa(rows.length)} نماد با سابقه‌ی کامل، <b>${C.fa(pos)}</b> نماد مثبت و <b>${C.fa(rows.length - pos)}</b> نماد منفی بودند. میانه‌ی بازده نمادها <b class="${cls(medRows[Math.floor(medRows.length / 2)])}">${pct(medRows[Math.floor(medRows.length / 2)])}</b> و شاخص کل <b>${pct(C.stat('idx_1450', T.range, T.unit).ret)}</b>.`),
      ins('warn', '💡', `«مومنتوم ۱۲ منهای ۱ ماه» یعنی بازده یک سال گذشته بدون احتساب ماه اخیر؛ این معیار روند میان‌مدت را نشان می‌دهد و معمولاً کمتر تحت تأثیر نوسان یک ماه اخیر است.`),
    ];
    body.innerHTML = toolbar() +
      `<div class="insights">${insights.join('')}</div>` +
      card('بیشترین رشد', '🚀', `<div class="bars">${topRows}</div>`) +
      card('بیشترین افت', '📉', `<div class="bars">${botRows}</div>`) +
      card('بهترین بازده به ریسک (بازده ÷ نوسان)', '🛡️', `<div class="bars">${riskRows}</div><p class="note">نوسان = انحراف معیار بازده ماهانه‌ی همان بازه ضرب در جذر ۱۲. عدد بالاتر یعنی بازده بیشتر به ازای هر واحد ریسک.</p>`) +
      card('بیشترین مومنتوم ۱۲ منهای ۱ ماه', '⏩', `<div class="bars">${momRows}</div>`) +
      card('بزرگ‌ترین شرکت‌ها (ارزش بازار)', '🏛️', `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>نماد</th><th>صنعت</th><th class="num">ارزش بازار</th><th class="num">بازده ${esc(C.range(T.range).label)}</th></tr></thead><tbody>${capRows}</tbody></table></div>`) +
      `<p class="note">روی هر نماد بزن تا در تب مقایسه باز شود. این جدول‌ها گذشته را نشان می‌دهند و پیش‌بینی نیستند؛ برای رتبه‌بندی بر پایه‌ی الگوریتم‌ها تب «تحلیل الگوریتمی» را ببین.</p>`;
    void maxAbs;
  }

  // ================================================================ مدیریت تب‌ها
  function renderPane() {
    charts = [];
    if (T.tab === 'compare') {
      if (APP().refreshCompare) { try { APP().refreshCompare(); } catch (e) { console.warn(e); } }
      return;
    }
    if (T.tab === 'analysis') return renderAnalysis();
    if (T.tab === 'link') return renderLink();
    if (T.tab === 'data') return renderData();
    if (T.tab === 'sectors') return renderSectors();
    if (T.tab === 'indices') return renderIndices();
    if (T.tab === 'macro') return renderMacro();
    if (T.tab === 'global') return renderGlobal();
    if (T.tab === 'funds') return renderFunds();
    if (T.tab === 'bonds') return renderBonds();
    if (T.tab === 'top') return renderTop();
  }
  function setTab(id) {
    if (PANES.indexOf(id) < 0) id = 'compare';
    T.tab = id;
    try {
      for (const b of $('tabs').querySelectorAll('button[data-tab]')) b.classList.toggle('on', b.dataset.tab === id);
      for (const p of PANES) $('pane-' + p).classList.toggle('on', p === id);
    } catch (e) { /* DOM شبیه‌سازی‌شده در تست */ }
    renderPane();
    try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch (e) { }
  }
  function refresh() { ar = null; arFor = ''; na = null; naFor = ''; if (T.tab !== 'compare') renderPane(); }

  document.addEventListener('click', ev => {
    const t = ev.target; if (!t || !t.closest) return;
    const tb = t.closest('button[data-tab]'); if (tb) { setTab(tb.dataset.tab); return; }
    const rg = t.closest('[data-trange]'); if (rg) { T.range = rg.dataset.trange; renderPane(); return; }
    const un = t.closest('[data-tunit]'); if (un) { T.unit = un.dataset.tunit; renderPane(); return; }
    const sd = t.closest('[data-tsector]'); if (sd) { T.sector = sd.dataset.tsector; renderPane(); return; }
    const dv = t.closest('[data-tdriver]'); if (dv) { T.driver = dv.dataset.tdriver; renderPane(); return; }
    const gp = t.closest('[data-tgpeer]'); if (gp) { T.gpeers[gp.dataset.tgpeer] = !T.gpeers[gp.dataset.tgpeer]; renderPane(); return; }
    const fc = t.closest('[data-tfcat]'); if (fc) { T.fundCat = fc.dataset.tfcat; renderPane(); return; }
    const fs = t.closest('[data-tfsort]'); if (fs) { T.fundSort = fs.dataset.tfsort; renderPane(); return; }
    const bc = t.closest('[data-tbcat]'); if (bc) { T.bondCat = bc.dataset.tbcat; renderPane(); return; }
    const bs = t.closest('[data-tbsort]'); if (bs) { T.bondSort = bs.dataset.tbsort; renderPane(); return; }
    const av = t.closest('[data-taview]'); if (av) { T.aView = av.dataset.taview; renderPane(); return; }
    const go = t.closest('[data-tgo]'); if (go) { openInCompare(go.dataset.tgo); return; }
  });
  window.addEventListener('resize', () => { clearTimeout(window.__mcTabsRt); window.__mcTabsRt = setTimeout(() => { for (const ch of charts) { try { ch.redraw(); } catch (e) { } } }, 180); });

  window.MC_TABS = { T, setTab, refresh, renderPane, computeNow, getAnalysis: () => ar, renderAll: renderPane };
  // شروع: تب مقایسه فعال است؛ اگر در آدرس #tab=... بود همان باز شود (اختیاری)
  try {
    const m = /[#&?]tab=([a-z]+)/.exec(String(location.hash || '') + '&' + String(location.search || ''));
    if (m && PANES.indexOf(m[1]) >= 0 && m[1] !== 'compare') setTab(m[1]);
  } catch (e) { }
})();
