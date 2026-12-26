// تست دود برنامه بدون مرورگر: DOM و Canvas شبیه‌سازی می‌شود و همه‌ی بخش‌ها رندر می‌شوند
// اجرا: node test_smoke.js
const fs = require('fs'), vm = require('vm'), path = require('path');
const DIR = __dirname;

function makeEl(id) {
  const classes = new Set();
  return {
    id, _html: '', textContent: '', value: '', style: {}, dataset: {}, onclick: null,
    get innerHTML() { return this._html; },
    set innerHTML(v) { this._html = String(v); },
    classList: {
      add: c => classes.add(c), remove: c => classes.delete(c),
      toggle: (c, f) => (f === undefined ? (classes.has(c) ? classes.delete(c) : classes.add(c)) : (f ? classes.add(c) : classes.delete(c))),
      contains: c => classes.has(c),
    },
    addEventListener() { }, removeEventListener() { }, focus() { },
    querySelectorAll() { return []; }, querySelector() { return null; }, closest() { return null; },
    appendChild() { }, insertAdjacentHTML() { },
    getContext() {
      return new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => ({ width: 10 })), set: (t, k, v) => { t[k] = v; return true; } });
    },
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
  console, Date, Math, JSON, Object, Array, String, Number, Boolean, Set, Map, isFinite, isNaN, parseFloat, parseInt, encodeURIComponent,
  document, devicePixelRatio: 1, setTimeout: () => 0, clearTimeout() { }, requestAnimationFrame: () => 0,
  scrollTo() { }, addEventListener() { }, innerWidth: 390, innerHeight: 844,
};
ctx.window = ctx; ctx.globalThis = ctx; ctx.self = ctx;
vm.createContext(ctx);
const load = f => vm.runInContext(fs.readFileSync(path.join(DIR, f), 'utf8'), ctx, { filename: f });
load('core.js'); load('data.js'); load('app.js'); load('analysis.js'); load('tabs.js'); load('live.js');
const M = ctx.MC_APP;
if (!M) { console.error('MC_APP ساخته نشد'); process.exit(1); }

const sections = ['overview', 'insights', 'peers', 'chartNote', 'groupTitle', 'groupBody', 'indTitle', 'indBody', 'marketsBody', 'globInsight', 'globChips', 'globBody', 'yearsBody', 'pickTxt', 'quick', 'ranges', 'asOf', 'footSrc'];
const bad = [];
function check(label) {
  for (const s of sections) {
    const t = els[s] ? els[s].innerHTML + (els[s].textContent || '') : '';
    for (const tok of ['NaN', 'undefined', 'Infinity', '[object']) if (t.includes(tok)) {
      const i = t.indexOf(tok); bad.push(`${label} :: #${s} → ...${t.slice(Math.max(0, i - 60), i + 40).replace(/\s+/g, ' ')}...`);
    }
  }
  if (!els.insights.innerHTML.includes('ins ')) bad.push(label + ' :: نکته‌ها خالی است');
  if (!els.overview.innerHTML.includes('kpi')) bad.push(label + ' :: خلاصه خالی است');
}
check('default');
const assets = ['sym_فولاد', 'sym_شپنا', 'sym_خودرو', 'sym_وبملت', 'grp_1451', 'idx_1450', 'idx_1488', 'mac_usd', 'mac_gold18', 'mac_coin', 'glo_sp500', 'glo_btc', 'glo_gold_oz'];
for (const r of ['1w', '1m', '3m', '6m', '1y', '3y', '5y', '10y', '20y']) {
  for (const unit of ['rial', 'usd']) {
    for (const a of assets) {
      if (['1w', '20y'].includes(r) || ['sym_فولاد', 'glo_sp500', 'grp_1451'].includes(a)) {
        M.state.sel = a; M.state.range = r; M.state.unit = unit; M.state.peers = {}; M.state.gPeers = {}; M.state.log = true; M.state.showAllGroup = false; M.state.showAllInd = false;
        M.renderAll();
        check(`${a} ${r} ${unit}`);
      }
    }
  }
}
M.state.sel = 'sym_فولاد'; M.state.range = '5y'; M.state.unit = 'rial'; M.state.peers = {}; M.state.gPeers = {}; M.state.log = true; M.renderAll();
const strip = s => s.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
console.log('--- overview.text ---\n' + strip(els.overview.innerHTML).slice(0, 700));
console.log('--- insights.text ---\n' + strip(els.insights.innerHTML).slice(0, 1400));
console.log('--- groupTitle ---', els.groupTitle.textContent, '| indTitle ---', els.indTitle.textContent);
console.log('--- group summary ---\n' + strip(els.groupBody.innerHTML).slice(0, 500));
console.log('--- chartNote ---\n' + strip(els.chartNote.innerHTML).slice(0, 400));
console.log('--- markets head ---\n' + strip(els.marketsBody.innerHTML).slice(0, 500));
console.log('--- glob body ---\n' + strip(els.globBody.innerHTML).slice(0, 400));
console.log('--- years ---\n' + strip(els.yearsBody.innerHTML).slice(0, 300));
if (bad.length) { console.log('\n!!! مشکلات (' + bad.length + '):'); bad.slice(0, 25).forEach(b => console.log(' -', b)); process.exit(1); }
console.log('\n✓ همه‌ی رندرها بدون NaN/undefined/Infinity');
