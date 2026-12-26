/* live.js — دکمه‌ی «به‌روزرسانی»: دریافت تازه‌ترین فایل داده از اینترنت و اعمال آن روی برنامه */
(function () {
  'use strict';
  const DATA_URL = 'https://raw.githubusercontent.com/mitez671/iran_market_bot-/main/web/compare/data.js';
  const PREFIX = 'window.MC_DATA =';
  const DB_NAME = 'rasad_bazar', STORE = 'kv', KEY = 'data';
  const L = {};

  const bridge = () => (window.AndroidApp && typeof window.AndroidApp.fetchText === 'function') ? window.AndroidApp : null;
  const core = () => (window.MC && window.MC.core) || null;

  // ---------------------------------------------------------------- خواندن فایل data.js
  L.parseDataText = text => {
    if (typeof text !== 'string' || !text.trim()) throw new Error('پاسخ خالی بود');
    let t = text.replace(/^\uFEFF/, '').trim();
    if (t.indexOf(PREFIX) !== 0) throw new Error('فایل دریافتی فایل داده‌ی معتبر نبود');
    t = t.slice(PREFIX.length).trim();
    if (t.endsWith(';')) t = t.slice(0, -1);
    let data;
    try { data = JSON.parse(t); } catch (e) { throw new Error('خواندن فایل داده ممکن نشد'); }
    if (!data || typeof data !== 'object' || !data.assets || typeof data.assets !== 'object' || !data.meta) throw new Error('ساختار داده معتبر نبود');
    if (!Object.keys(data.assets).length) throw new Error('فایل داده خالی بود');
    return data;
  };

  // ---------------------------------------------------------------- دانلود (پل اندروید یا fetch مرورگر)
  L.fetchText = url => {
    const b = bridge();
    if (b) {
      let res;
      try { res = b.fetchText(url); } catch (e) { return Promise.reject(new Error('ارتباط با برنامه برقرار نشد')); }
      if (typeof res !== 'string' || res === '') return Promise.reject(new Error('پاسخی از سرور نیامد'));
      if (res.indexOf('ERR:') === 0) return Promise.reject(new Error(res.slice(4) || 'دریافت داده ممکن نشد'));
      return Promise.resolve(res);
    }
    if (typeof fetch !== 'function') return Promise.reject(new Error('دریافت داده در این محیط ممکن نیست'));
    return fetch(url, { cache: 'no-store' }).then(r => {
      if (!r.ok) throw new Error('خطای سرور (' + r.status + ')');
      return r.text();
    }).catch(e => {
      if (e && /خطای سرور/.test(e.message || '')) throw e;
      throw new Error('اتصال به اینترنت برقرار نشد؛ اینترنت را بررسی کن (در مرورگر ممکن است محدودیت CORS مانع شود؛ در اپ اندروید کار می‌کند)');
    });
  };

  // ---------------------------------------------------------------- ذخیره‌ی محلی (فایل در اپ / IndexedDB در مرورگر)
  function idbOpen() {
    return new Promise((res, rej) => {
      if (!window.indexedDB) return rej(new Error('no idb'));
      let r;
      try { r = window.indexedDB.open(DB_NAME, 1); } catch (e) { return rej(e); }
      r.onupgradeneeded = () => { try { if (!r.result.objectStoreNames.contains(STORE)) r.result.createObjectStore(STORE); } catch (e) { } };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
  }
  function idbSet(txt) {
    try {
      return idbOpen().then(db => new Promise(res => {
        try {
          const tx = db.transaction(STORE, 'readwrite');
          tx.objectStore(STORE).put(txt, KEY);
          tx.oncomplete = () => res(true); tx.onerror = () => res(false);
        } catch (e) { res(false); }
      })).catch(() => false);
    } catch (e) { return Promise.resolve(false); }
  }
  function idbGet() {
    try {
      return idbOpen().then(db => new Promise(res => {
        try {
          const rq = db.transaction(STORE, 'readonly').objectStore(STORE).get(KEY);
          rq.onsuccess = () => res(typeof rq.result === 'string' ? rq.result : null);
          rq.onerror = () => res(null);
        } catch (e) { res(null); }
      })).catch(() => null);
    } catch (e) { return Promise.resolve(null); }
  }
  L.saveText = text => {
    const b = bridge();
    if (b && typeof b.saveData === 'function') { try { b.saveData(text); } catch (e) { } }
    return idbSet(text);
  };
  L.loadSavedText = () => {
    const b = bridge();
    if (b && typeof b.loadData === 'function') {
      let txt = '';
      try { txt = b.loadData(); } catch (e) { txt = ''; }
      if (typeof txt === 'string' && txt.trim()) return Promise.resolve(txt);
    }
    return idbGet();
  };

  // ---------------------------------------------------------------- مقایسه‌ی نسخه‌ها
  L.stamp = d => {
    const m = (d && d.meta) || {};
    return { built: String(m.built || ''), as_of: String(m.as_of || '') };
  };
  L.isNewer = (a, b) => {
    const x = L.stamp(a), y = L.stamp(b);
    if (x.built && y.built) return x.built > y.built || (x.built === y.built && x.as_of > y.as_of);
    return x.as_of > y.as_of;
  };

  // ---------------------------------------------------------------- اعمال داده روی برنامه
  L.applyData = (data, text) => {
    if (!window.MC_APP || typeof window.MC_APP.applyData !== 'function') throw new Error('برنامه آماده نیست');
    window.MC_DATA = data;
    window.MC_APP.applyData(data);
    if (text) L.saveText(text);
    return data;
  };

  // ---------------------------------------------------------------- پیام وضعیت و دکمه
  function status(msg, cls) {
    const el = document.getElementById('updStatus');
    if (!el) return;
    el.textContent = msg || '';
    el.className = 'upd-status' + (cls ? ' ' + cls : ' ' + 'hidden');
  }
  function setBusy(btn, busy) {
    if (!btn) return;
    btn.disabled = !!busy;
    btn.classList.toggle('busy', !!busy);
    btn.textContent = busy ? 'در حال دریافت…' : '🔄 به‌روزرسانی';
  }
  function dateFa(iso) {
    try { const c = core(); return c && iso ? c.dateFa(iso) : String(iso || ''); } catch (e) { return String(iso || ''); }
  }

  // ---------------------------------------------------------------- کلیک روی دکمه
  L.onUpdate = () => {
    const btn = document.getElementById('updateBtn');
    if (btn && btn.disabled) return Promise.resolve({ ok: false, skipped: true });
    setBusy(btn, true);
    status('در حال دریافت تازه‌ترین داده از اینترنت…', 'busy');
    const cur = L.stamp(window.MC_DATA);
    return L.fetchText(DATA_URL)
      .then(text => {
        const data = L.parseDataText(text);
        const nx = L.stamp(data);
        if (!L.isNewer(data, window.MC_DATA)) {
          status('داده‌ها همین حالا به‌روز است — داده تا ' + dateFa(nx.as_of) + ' (ساخته‌شده ' + nx.built + ')', 'ok');
          return { ok: true, changed: false, meta: nx };
        }
        L.applyData(data, text);
        status('داده‌ها به‌روز شد ✓ — داده تا ' + dateFa(nx.as_of) + ' (ساخته‌شده ' + nx.built + ')', 'ok');
        return { ok: true, changed: true, meta: nx, prev: cur };
      })
      .catch(e => {
        const msg = (e && e.message) ? e.message : 'خطای ناشناخته';
        status('به‌روزرسانی انجام نشد: ' + msg + ' — داده‌ی فعلی دست‌نخورده ماند.', 'err');
        return { ok: false, error: msg };
      })
      .then(res => { setBusy(btn, false); return res; });
  };

  // ---------------------------------------------------------------- بارگذاری داده‌ی ذخیره‌شده در شروع
  L.restoreSaved = () => L.loadSavedText().then(text => {
    if (!text) return { restored: false };
    let data;
    try { data = L.parseDataText(text); } catch (e) { return { restored: false }; }
    if (!L.isNewer(data, window.MC_DATA)) return { restored: false };
    L.applyData(data);
    const nx = L.stamp(data);
    status('نسخه‌ی به‌روزتری که قبلاً دانلود شده بارگذاری شد — داده تا ' + dateFa(nx.as_of), 'ok');
    return { restored: true, meta: nx };
  }).catch(() => ({ restored: false }));

  // ---------------------------------------------------------------- راه‌اندازی
  L.init = () => {
    const btn = document.getElementById('updateBtn');
    if (btn) btn.addEventListener('click', () => { L.onUpdate(); });
    L.restoreSaved();
  };
  L.DATA_URL = DATA_URL;
  window.MC_LIVE = L;
  if (document.getElementById('updateBtn')) L.init();
})();
