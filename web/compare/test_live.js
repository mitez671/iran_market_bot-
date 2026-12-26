// تست دکمه‌ی «به‌روزرسانی» بدون مرورگر: پل اندروید، ذخیره/بازخوانی، خطا و اعمال داده‌ی تازه
// اجرا: node test_live.js
const fs = require('fs'), vm = require('vm'), path = require('path');
const DIR = __dirname;

function makeEl(id) {
  const classes = new Set();
  return {
    id, _html: '', textContent: '', value: '', style: {}, dataset: {}, disabled: false,
    get innerHTML() { return this._html; }, set innerHTML(v) { this._html = String(v); },
    classList: {
      add: c => classes.add(c), remove: c => classes.delete(c),
      toggle: (c, f) => (f === undefined ? (classes.has(c) ? classes.delete(c) : classes.add(c)) : (f ? classes.add(c) : classes.delete(c))),
      contains: c => classes.has(c),
    },
    listeners: {},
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
  console, Date, Math, JSON, Object, Array, String, Number, Boolean, Set, Map, isFinite, isNaN, parseFloat, parseInt, encodeURIComponent, Promise,
  document, devicePixelRatio: 1, setTimeout, clearTimeout, requestAnimationFrame: () => 0,
  scrollTo() { }, addEventListener() { }, innerWidth: 390, innerHeight: 844,
};
ctx.window = ctx; ctx.globalThis = ctx; ctx.self = ctx;
vm.createContext(ctx);
const load = f => vm.runInContext(fs.readFileSync(path.join(DIR, f), 'utf8'), ctx, { filename: f });
load('core.js'); load('data.js'); load('app.js'); load('analysis.js'); load('tabs.js'); load('live.js');

const assert = (cond, msg) => { if (!cond) { console.log('✗ ' + msg); process.exitCode = 1; } else console.log('✓ ' + msg); };

(async () => {
  const L = ctx.MC_LIVE, M = ctx.MC_APP;
  assert(!!L && !!M && typeof M.applyData === 'function', 'MC_LIVE و applyData ساخته شد');
  const cur = ctx.MC_DATA;
  const curBuilt = cur.meta.built;
  const oldAsOf = ctx.MC.core.asOf();

  // داده‌ی تازه‌ی ساختگی: یک نسخه‌ی جدید از همان داده با تاریخ ساخت و تاریخ داده جلوتر
  const fresh = JSON.parse(JSON.stringify(cur));
  fresh.meta.built = '2099-01-02 10:00';
  fresh.meta.as_of = '2099-01-01';
  fresh.meta.source = 'تست';
  const freshText = 'window.MC_DATA = ' + JSON.stringify(fresh) + ';\n';

  // پل شبیه‌سازی‌شده‌ی اندروید
  const store = {};
  let fetchReply = freshText;
  ctx.AndroidApp = {
    fetchText(url) { if (!url.startsWith('https://raw.githubusercontent.com/mitez671/iran_market_bot-/')) throw new Error('bad url'); return fetchReply; },
    saveData(t) { store.data = t; },
    loadData() { return store.data || ''; },
  };

  // ۱) بارگذاری نامعتبر
  let threw = false; try { L.parseDataText('<html>not data</html>'); } catch (e) { threw = true; }
  assert(threw, 'فایل نامعتبر رد شد');
  threw = false; try { L.parseDataText('window.MC_DATA = {"x":1};'); } catch (e) { threw = true; }
  assert(threw, 'ساختار ناقص رد شد');

  // ۲) دکمه‌ی به‌روزرسانی: دریافت، ذخیره و اعمال
  const r1 = await L.onUpdate();
  assert(r1.ok && r1.changed === true, 'به‌روزرسانی اول داده‌ی تازه را پذیرفت');
  assert(ctx.MC_DATA.meta.built === '2099-01-02 10:00', 'داده‌ی برنامه عوض شد');
  assert(store.data === freshText, 'داده‌ی تازه روی گوشی ذخیره شد');
  assert(els.asOf.textContent.includes('داده تا '), 'سربرگ دوباره رندر شد');
  assert(els.asOf.textContent !== 'داده تا ' + (ctx.MC.core.dateFa(oldAsOf) || ''), 'تاریخ داده در سربرگ عوض شد');
  assert(/به‌روز شد/.test(els.updStatus.textContent) && els.updStatus.className.includes('ok'), 'پیام موفقیت نشان داده شد');
  assert(M.state.sel === 'sym_فولاد', 'دارایی انتخاب‌شده حفظ شد');
  const bad = ['overview', 'insights', 'groupBody', 'marketsBody', 'globBody', 'yearsBody'].filter(s => /NaN|undefined|Infinity|\[object/.test(els[s].innerHTML));
  assert(bad.length === 0, 'بعد از به‌روزرسانی رندرها سالم‌اند' + (bad.length ? ' (' + bad.join(',') + ')' : ''));
  assert(document.getElementById('updateBtn').disabled === false && document.getElementById('updateBtn').textContent === '🔄 به‌روزرسانی', 'دکمه به حالت عادی برگشت');
  assert(document.getElementById('updateBtn').listeners.click && document.getElementById('updateBtn').listeners.click.length === 1, 'کلیک دکمه وصل شد');
  // تب‌های دیگر هم بعد از به‌روزرسانی داده باید دوباره رندر شوند
  ctx.MC_TABS.T.range = '1y'; ctx.MC_TABS.T.unit = 'rial'; ctx.MC_TABS.setTab('data');
  assert(els.dataBody.innerHTML.length > 1000, 'تب داده‌ها رندر شد');
  const r1b = await L.onUpdate();
  void r1b;
  assert(!/NaN|undefined|Infinity|\[object/.test(els.dataBody.innerHTML), 'بعد از به‌روزرسانی تب فعال سالم ماند');
  ctx.MC_TABS.setTab('compare');


  // ۳) بار دوم با همان داده: «همین حالا به‌روز است»
  const r2 = await L.onUpdate();
  assert(r2.ok && r2.changed === false, 'داده‌ی تکراری دوباره اعمال نشد');
  assert(/همین حالا به‌روز/.test(els.updStatus.textContent), 'پیام «همین حالا به‌روز» نشان داده شد');

  // ۴) خطای شبکه: داده دست‌نخورده می‌ماند
  fetchReply = 'ERR:اتصال به اینترنت برقرار نشد';
  const before = JSON.stringify(ctx.MC_DATA.meta);
  const r3 = await L.onUpdate();
  assert(r3.ok === false && /اتصال به اینترنت/.test(r3.error), 'خطای پل اندروید درست گزارش شد');
  assert(els.updStatus.className.includes('err') && /دست‌نخورده/.test(els.updStatus.textContent), 'پیام خطا نشان داده شد');
  assert(JSON.stringify(ctx.MC_DATA.meta) === before, 'بعد از خطا داده‌ی برنامه عوض نشد');

  // ۵) بازخوانی داده‌ی ذخیره‌شده در شروع بعدی (نسخه‌ی داخل برنامه قدیمی‌تر است)
  ctx.MC_DATA = cur; // برنامه با داده‌ی قدیمی شروع شد
  ctx.AndroidApp.loadData = () => store.data;
  const r4 = await L.restoreSaved();
  assert(r4.restored === true && ctx.MC_DATA.meta.built === '2099-01-02 10:00', 'داده‌ی ذخیره‌شده‌ی تازه در شروع بارگذاری شد');

  // ۶) حالت مرورگر: fetch شبیه‌سازی‌شده
  ctx.AndroidApp = undefined;
  ctx.MC_DATA = cur;
  ctx.fetch = () => Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve(freshText) });
  const r5 = await L.onUpdate();
  assert(r5.ok && r5.changed === true && ctx.MC_DATA.meta.built === '2099-01-02 10:00', 'حالت fetch مرورگر هم کار کرد');
  ctx.MC_DATA = cur;
  ctx.fetch = () => Promise.reject(new TypeError('Failed to fetch'));
  const r6 = await L.onUpdate();
  assert(r6.ok === false && /CORS|اینترنت/.test(r6.error), 'خطای fetch مرورگر با پیام راهنما گزارش شد');
  assert(ctx.MC_DATA.meta.built === curBuilt, 'داده‌ی فعلی دست‌نخورده ماند');

  console.log(process.exitCode ? '\n✗ بعضی تست‌ها رد شد' : '\n✓ همه‌ی تست‌های به‌روزرسانی گذشت');
})();
