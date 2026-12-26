// تست تب‌های جدید «رصد بازار» بدون مرورگر: تحلیل الگوریتمی، پیوند جهانی، داده‌ها، صنایع، شاخص‌ها، طلا/ارز، جهانی، برترین‌ها
// اجرا: node test_tabs.js
const fs = require('fs'), vm = require('vm'), path = require('path');
const DIR = __dirname;

function makeEl(id) {
  const classes = new Set();
  return {
    id, _html: '', textContent: '', value: '', style: {}, dataset: {}, listeners: {}, onclick: null,
    get innerHTML() { return this._html; }, set innerHTML(v) { this._html = String(v); },
    classList: {
      add: c => classes.add(c), remove: c => classes.delete(c),
      toggle: (c, f) => (f === undefined ? (classes.has(c) ? classes.delete(c) : classes.add(c)) : (f ? classes.add(c) : classes.delete(c))),
      contains: c => classes.has(c),
    },
    addEventListener(type, fn) { (this.listeners[type] = this.listeners[type] || []).push(fn); },
    removeEventListener() { }, focus() { },
    querySelectorAll() { return []; }, querySelector() { return null; }, closest() { return null; },
    appendChild() { }, insertAdjacentHTML() { },
    getContext() { return new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => ({ width: 10 })), set: (t, k, v) => { t[k] = v; return true; } }); },
    getBoundingClientRect() { return { left: 0, top: 0, width: 360, height: 300 }; },
    clientWidth: 360, clientHeight: 300, offsetWidth: 170, offsetHeight: 80,
  };
}
const els = {};
const document = {
  getElementById: id => (els[id] || (els[id] = makeEl(id))),
  addEventListener() { }, body: makeEl('body'), documentElement: makeEl('html'),
};
const ctx = {
  console, Date, Math, JSON, Object, Array, String, Number, Boolean, Set, Map, Float64Array, isFinite, isNaN, parseFloat, parseInt, encodeURIComponent,
  document, devicePixelRatio: 1, setTimeout, clearTimeout, requestAnimationFrame: () => 0,
  scrollTo() { }, addEventListener() { }, innerWidth: 390, innerHeight: 844, location: { hash: '', search: '' },
};
ctx.window = ctx; ctx.globalThis = ctx; ctx.self = ctx;
vm.createContext(ctx);
const load = f => vm.runInContext(fs.readFileSync(path.join(DIR, f), 'utf8'), ctx, { filename: f });
load('core.js'); load('data.js'); load('app.js'); load('analysis.js'); load('tabs.js'); load('live.js');

const A = ctx.MC_ANALYSIS, TB = ctx.MC_TABS, C = ctx.MC.core;
const out = [];
const ok = (cond, msg) => { out.push((cond ? '✓ ' : '✗ ') + msg); if (!cond) process.exitCode = 1; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const badTokens = ['NaN', 'undefined', 'Infinity', '[object'];

(async () => {
  ok(!!TB && !!A, 'MC_TABS و MC_ANALYSIS ساخته شدند');
  const bodyIds = ['analysisBody', 'linkBody', 'dataBody', 'sectorsBody', 'indicesBody', 'macroBody', 'globalBody', 'fundsBody', 'bondsBody', 'topBody'];

  // ---------- داده و پیوند جهانی
  const gloKeys = Object.keys(ctx.MC_DATA.assets).filter(k => k.startsWith('glo_'));
  ok(gloKeys.length >= 30, `بازار جهانی جامع شد (${gloKeys.length} دارایی شامل ذرت، گندم، سویا، آلومینیوم…)`);
  ok(!!ctx.MC_DATA.assets.glo_corn && !!ctx.MC_DATA.assets.glo_wheat && !!ctx.MC_DATA.assets.glo_aluminum, 'ذرت، گندم، سویا و آلومینیوم در داده هستند');
  const drv = A.drivers(ctx.MC_DATA);
  ok(drv.length >= 14, `محرک‌های جهانی ساخته شدند (${drv.length})`);
  const cu = drv.find(d => d.id === 'copper'), corn = drv.find(d => d.id === 'corn');
  ok(cu && cu.groups.some(g => g.key === 'grp_1451'), 'مس به صنعت فلزات اساسی وصل است');
  ok(corn && corn.groups.some(g => g.key === 'grp_1433' && g.dir === -1), 'ذرت به صنایع غذایی با رابطه‌ی معکوس وصل است');
  ok(drv.every(d => d.state && d.story && d.groups.length && isFinite(d.r6)), 'همه‌ی محرک‌ها وضعیت، توضیح و عدد سالم دارند');

  // ---------- صندوق‌ها و اوراق
  const funds = (ctx.MC_DATA.funds && ctx.MC_DATA.funds.items) || [], bonds = (ctx.MC_DATA.bonds && ctx.MC_DATA.bonds.items) || [];
  ok(funds.length >= 300, `صندوق‌ها اضافه شدند (${funds.length} صندوق)`);
  ok(funds.some(f => f.cat === 'gold' && f.bubble != null && f.nav != null), 'صندوق طلا با NAV و حباب هست');
  ok(funds.some(f => f.cat === 'fixed-income' && f.y30 != null), 'صندوق درآمد ثابت با سود سالانه‌شده هست');
  ok(funds.every(f => f.name && f.type), 'همه‌ی صندوق‌ها نام و نوع دارند');
  ok(bonds.length >= 90, `اوراق اضافه شدند (${bonds.length} ورقه)`);
  ok(['اخزا', 'گام', 'صکوک'].every(c => bonds.some(b => b.cat === c)), 'هر سه نوع اخزا، گام و صکوک موجودند');
  ok(bonds.every(b => b.sym && b.name && (b.ytm == null || isFinite(b.ytm))), 'اوراق نماد، نام و YTM سالم دارند');
  ok(bonds.some(b => b.mat && b.days != null), 'سررسید و روز تا سررسید محاسبه شد');
  out.push('  صندوق‌ها: ' + funds.slice(0, 3).map(f => `${f.name} (${f.type}, ${f.assets == null ? '—' : f.assets + ' همت'})`).join(' | '));
  out.push('  اوراق برتر: ' + bonds.slice(0, 3).map(b => `${b.sym} ${b.ytm == null ? '—' : b.ytm + '٪'}`).join(' | '));

  // ---------- تحلیل الگوریتمی
  const t0 = Date.now();
  const r = TB.computeNow();
  const ms = Date.now() - t0;
  ok(r && r.ok, `تحلیل الگوریتمی اجرا شد (${ms}ms)`);
  ok(r.models.length === 7 && r.models.some(m => m.id === 'nn'), 'شش مدل + ترکیب نهایی (شبکه عصبی، لجستیک، مومنتوم…) هستند');
  ok(r.models.every(m => m.ic == null || isFinite(m.ic)), 'معیارهای بک‌تست عدد سالم دارند');
  ok(r.stocks.length > 500 && r.stocks.every((s, i) => isFinite(s.score) && s.rank === i + 1), `رتبه‌بندی ${r.stocks.length} سهم سالم است`);
  ok(r.sectors.length >= 40 && r.sectors.every((s, i) => isFinite(s.score) && s.rank === i + 1), `رتبه‌بندی ${r.sectors.length} صنعت سالم است`);
  ok(r.equity.length >= 8 && r.equity.every(e => isFinite(e.strat) && isFinite(e.idx)), 'منحنی بک‌تست سالم است');
  ok(r.stocks[0].reasons.length > 0, 'دلیل انتخاب سهم‌های برتر تولید شد');
  out.push('  مدل‌ها: ' + r.models.map(m => `${m.name} IC=${m.ic == null ? '—' : m.ic} دقت=${m.acc == null ? '—' : (m.acc * 100).toFixed(0) + '٪'}`).join(' | '));
  out.push('  صنایع برتر: ' + r.sectors.slice(0, 5).map(s => `${s.name} (${s.score.toFixed(2)})`).join('، '));
  out.push('  سهم‌های برتر: ' + r.stocks.slice(0, 5).map(s => `${s.sym} (${s.score.toFixed(2)})`).join('، '));
  out.push('  بک‌تست: سبد ۵٪ برتر ' + r.equity[r.equity.length - 1].strat.toFixed(2) + ' برابر و شاخص کل ' + r.equity[r.equity.length - 1].idx.toFixed(2) + ' برابر در ۱۲ ماه');

  // ---------- تحلیل‌های غیرالگوریتمی
  const tc = Date.now();
  const cl = A.classic(ctx.MC_DATA);
  ok(cl && cl.ok, `تحلیل‌های غیرالگوریتمی اجرا شد (${Date.now() - tc}ms)`);
  ok(cl.n >= 700, `تحلیل روی ${cl.n} نماد حساب شد`);
  ok(cl.breadth && ['aboveSma20', 'rsiHigh', 'rsiLow', 'macdPos', 'breakout', 'breakdown', 'trendUp', 'trendDn', 'up', 'dn'].every(k => isFinite(cl.breadth[k])), 'آمار بازار (بالای میانگین، RSI، MACD، شکست) سالم است');
  ok(cl.top.length === 25 && cl.top.every(s => isFinite(s.pred) && isFinite(s.low) && isFinite(s.high) && isFinite(s.target) && s.low <= s.pred && s.pred <= s.high), 'پیش‌بینی ۲۵ سهم با بازه و قیمت هدف سالم است');
  ok(cl.top.every(s => s.methods && ['tech', 'ind', 'pa', 'fund'].every(k => isFinite(s.methods[k]))), 'هر ۲۵ سهم امتیاز هر چهار روش (تکنیکال، اندیکاتور، پرایس اکشن، بنیادین) دارند');
  ok(cl.top.every(s => s.rsi == null || (s.rsi >= 0 && s.rsi <= 100)), 'RSI بین ۰ تا ۱۰۰ است');
  ok(cl.rows.every((s, i) => i === 0 || cl.rows[i - 1].comp >= s.comp), 'مرتب‌سازی امتیاز ترکیبی نزولی است');
  ok(Math.abs(cl.top[0].pred) <= 0.1201, 'پیش‌بینی حداکثر ۱۲٪ است');
  out.push('  غیرالگوریتمی: بالای میانگین ۲۰ روزه ' + cl.breadth.aboveSma20 + ' | RSI بالای ۷۰: ' + cl.breadth.rsiHigh + ' | RSI زیر ۳۰: ' + cl.breadth.rsiLow + ' | MACD مثبت: ' + cl.breadth.macdPos + '/' + cl.breadth.macdN);
  out.push('  پیش‌بینی ۲۵ سهم: ' + cl.top.slice(0, 5).map(s => `${s.sym} ${(s.pred * 100).toFixed(1)}٪ [${(s.low * 100).toFixed(0)}..${(s.high * 100).toFixed(0)}٪] ${s.conf}`).join(' | '));

  // ---------- رندر نمای غیرالگوریتمی داخل تب تحلیل
  TB.T.aView = 'non'; TB.setTab('analysis'); await sleep(20);
  const nonHtml = els.analysisBody.innerHTML;
  ok(nonHtml.includes('پیش‌بینی ۲۵ سهم برای ماه آینده') && nonHtml.includes('تحلیل تکنیکال و اندیکاتورها') && nonHtml.includes('پرایس اکشن') && nonHtml.includes('تحلیل بنیادین'), 'نمای غیرالگوریتمی با کارت‌های تکنیکال، پرایس اکشن، بنیادین و پیش‌بینی رندر شد');
  ok((nonHtml.match(/data-tgo=/g) || []).length >= 100, `جدول‌های نمای غیرالگوریتمی پر شدند (${(nonHtml.match(/data-tgo=/g) || []).length} ردیف)`);
  let nonBad = null;
  for (const tok of badTokens) { if (nonHtml.includes(tok)) { const i = nonHtml.indexOf(tok); nonBad = tok + ' → …' + nonHtml.slice(Math.max(0, i - 80), i + 40).replace(/\s+/g, ' ') + '…'; break; } }
  ok(!nonBad && nonHtml.includes('data-taview="non"'), 'نمای غیرالگوریتمی بدون NaN/undefined و با دکمه‌ی تعویض نما است' + (nonBad ? ' :: ' + nonBad : ''));
  out.push('--- نمونه‌ی غیرالگوریتمی ---\n' + nonHtml.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 500));
  TB.T.aView = 'algo';

  // ---------- رندر همه‌ی تب‌ها در بازه‌ها و واحدهای مختلف
  const tabs = ['analysis', 'link', 'data', 'sectors', 'indices', 'macro', 'global', 'funds', 'bonds', 'top'];
  const cases = [['1y', 'rial'], ['3m', 'usd'], ['5y', 'rial'], ['1m', 'usd']];
  for (const tab of tabs) {
    for (const [range, unit] of cases) {
      if (tab === 'analysis' && range !== '1y') continue;
      if (tab === 'link' && range === '1m') continue;
      if (tab === 'data' && range === '3m' && unit === 'usd') continue;
      const label = `${tab} ${range} ${unit}`;
      if (tab === 'analysis') {
        TB.T.range = range; TB.T.unit = unit; TB.setTab('analysis');
        await sleep(20);
      } else {
        TB.T.range = range; TB.T.unit = unit; TB.setTab(tab);
        await sleep(20);
      }
      const body = els[tab + 'Body'];
      const html = body.innerHTML;
      if (!html || html.length < 400) { ok(false, label + ' :: خروجی خالی است'); continue; }
      let bad = null;
      for (const tok of badTokens) {
        if (html.includes(tok)) {
          const i = html.indexOf(tok);
          bad = tok + ' → …' + html.slice(Math.max(0, i - 80), i + 40).replace(/\s+/g, ' ') + '…';
          break;
        }
      }
      ok(!bad, label + (bad ? ' :: ' + bad : ' :: بدون NaN/undefined'));
    }
  }

  // ---------- محتوای نمونه برای بازبینی
  const strip = s => s.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  TB.T.range = '1y'; TB.T.unit = 'rial'; TB.T.driver = 'corn'; TB.setTab('link'); await sleep(20);
  out.push('--- نمونه‌ی پیوند ذرت ---\n' + strip(els.linkBody.innerHTML).slice(0, 700));
  TB.setTab('analysis'); await sleep(20);
  out.push('--- نمونه‌ی تحلیل ---\n' + strip(els.analysisBody.innerHTML).slice(0, 700));

  // ---------- مستقل بودن فایل‌ها از </script
  for (const f of ['analysis.js', 'tabs.js']) ok(!fs.readFileSync(path.join(DIR, f), 'utf8').includes('</script'), f + ' رشته‌ی </script ندارد');

  console.log(out.join('\n'));
  console.log(process.exitCode ? '\n✗ بعضی تست‌ها رد شد' : '\n✓ همه‌ی تست‌های تب‌های جدید گذشت');
})();
