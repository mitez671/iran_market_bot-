/* core.js — موتور محاسبات برنامه‌ی مقایسه‌ی بازارها (بدون DOM؛ در Node هم قابل تست است) */
(function (root) {
  'use strict';
  const C = {};
  const DAY = 86400000;
  C.DAY = DAY;

  // ---------------------------------------------------------------- بازه‌ها
  C.RANGES = [
    { key: '1w', days: 7, label: '۱ هفته' },
    { key: '1m', days: 30, label: '۱ ماه' },
    { key: '3m', days: 91, label: '۳ ماه' },
    { key: '6m', days: 182, label: '۶ ماه' },
    { key: '1y', days: 365, label: '۱ سال' },
    { key: '3y', days: 1095, label: '۳ سال' },
    { key: '5y', days: 1826, label: '۵ سال' },
    { key: '10y', days: 3652, label: '۱۰ سال' },
    { key: '20y', days: 7305, label: '۲۰ سال' },
  ];
  C.range = key => C.RANGES.find(r => r.key === key) || C.RANGES[4];

  // ---------------------------------------------------------------- اعداد و تاریخ
  const FA_D = '۰۱۲۳۴۵۶۷۸۹';
  C.fa = s => String(s).replace(/\d/g, d => FA_D[+d]);
  C.en = s => String(s).replace(/[۰-۹]/g, d => FA_D.indexOf(d)).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
  C.isoMs = iso => { const p = String(iso).split('-'); return Date.UTC(+p[0], +p[1] - 1, +p[2] || 1); };
  C.msIso = ms => new Date(ms).toISOString().slice(0, 10);
  const pad2 = n => String(n).padStart(2, '0');

  // تبدیل تقویم (الگوریتم استاندارد jdf؛ بازه‌ی ۱۱۷۸ تا ۱۵۰۰ شمسی)
  C.g2j = (gy, gm, gd) => {
    const gdm = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
    const gy2 = gm > 2 ? gy + 1 : gy;
    let days = 355666 + 365 * gy + Math.trunc((gy2 + 3) / 4) - Math.trunc((gy2 + 99) / 100) + Math.trunc((gy2 + 399) / 400) + gd + gdm[gm - 1];
    let jy = -1595 + 33 * Math.trunc(days / 12053); days %= 12053;
    jy += 4 * Math.trunc(days / 1461); days %= 1461;
    if (days > 365) { jy += Math.trunc((days - 1) / 365); days = (days - 1) % 365; }
    let jm, jd;
    if (days < 186) { jm = 1 + Math.trunc(days / 31); jd = 1 + (days % 31); }
    else { jm = 7 + Math.trunc((days - 186) / 30); jd = 1 + ((days - 186) % 30); }
    return [jy, jm, jd];
  };
  C.j2g = (jy, jm, jd) => {
    let jy2 = jy + 1595;
    let days = -355668 + 365 * jy2 + Math.trunc(jy2 / 33) * 8 + Math.trunc(((jy2 % 33) + 3) / 4) + jd;
    if (jm < 7) days += (jm - 1) * 31; else days += (jm - 7) * 30 + 186;
    let gy = 400 * Math.trunc(days / 146097); days %= 146097;
    if (days > 36524) {
      days -= 1; gy += 100 * Math.trunc(days / 36524); days %= 36524;
      if (days >= 365) days += 1;
    }
    gy += 4 * Math.trunc(days / 1461); days %= 1461;
    if (days > 365) { gy += Math.trunc((days - 1) / 365); days = (days - 1) % 365; }
    let gd = days + 1;
    const leap = (gy % 4 === 0 && gy % 100 !== 0) || gy % 400 === 0;
    const sal = [0, 31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    let gm = 0;
    while (gm < 13 && gd > sal[gm]) { gd -= sal[gm]; gm++; }
    return [gy, gm, gd];
  };
  C.MONTHS = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'];
  C.jOf = iso => { const p = String(iso).split('-').map(Number); return C.g2j(p[0], p[1], p[2] || 1); };
  C.dateFa = iso => { const j = C.jOf(iso); return `${C.fa(j[2])} ${C.MONTHS[j[1] - 1]} ${C.fa(j[0])}`; };
  C.dateShort = iso => { const j = C.jOf(iso); return `${C.MONTHS[j[1] - 1]} ${C.fa(j[0])}`; };
  C.isoFromJ = (jy, jm, jd) => { const g = C.j2g(jy, jm, jd || 1); return `${g[0]}-${pad2(g[1])}-${pad2(g[2])}`; };

  C.fmtInt = v => C.fa(Math.round(v).toLocaleString('en-US')).replace(/,/g, '٬');
  C.fmtNum = (v, d = 1) => {
    if (v == null || !isFinite(v)) return '—';
    const s = Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
    return C.fa(s).replace(/,/g, '٬');
  };
  C.fmtPct = (x, d = 1) => {
    if (x == null || !isFinite(x)) return '—';
    const s = Math.abs(x * 100).toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: d });
    return (x > 0 ? '+' : x < 0 ? '−' : '') + C.fa(s) + '٪';
  };
  C.fmtX = x => {
    if (x == null || !isFinite(x)) return '—';
    const a = Math.abs(x);
    const s = a >= 1000 ? a.toLocaleString('en-US', { maximumFractionDigits: 0 }) : a >= 100 ? a.toFixed(0) : a >= 10 ? a.toFixed(1) : a.toFixed(2);
    return C.fa(s) + ' برابر';
  };
  C.fmtToman = v => {
    if (v == null || !isFinite(v)) return '—';
    const a = Math.abs(v);
    if (a >= 1e12) return C.fmtNum(v / 1e12, 2) + ' همت';
    if (a >= 1e9) return C.fmtNum(v / 1e9, 2) + ' میلیارد تومان';
    if (a >= 1e6) return C.fmtNum(v / 1e6, 1) + ' میلیون تومان';
    return C.fmtNum(v, a < 1000 ? 0 : 0) + ' تومان';
  };
  C.fmtValue = (asset, v) => {
    if (v == null || !isFinite(v)) return '—';
    if (!asset) return C.fmtNum(v, 2);
    if (asset.t === 'sym' || asset.t === 'mac') return C.fmtToman(v);
    if (asset.t === 'grp' || asset.t === 'idx') return C.fmtNum(v, v < 100 ? 2 : 0) + ' واحد';
    // جهانی
    if (asset.unit === 'index') return C.fmtNum(v, v < 100 ? 2 : 0) + (asset.unitLabel || '');
    return '$' + (v >= 100 ? C.fmtNum(v, 0) : v >= 1 ? C.fmtNum(v, 2) : C.fmtNum(v, 4));
  };
  C.fmtPriceShort = v => {
    if (v == null || !isFinite(v)) return '—';
    const a = Math.abs(v);
    if (a >= 1e9) return C.fmtNum(v / 1e9, 1) + ' میلیارد';
    if (a >= 1e6) return C.fmtNum(v / 1e6, 1) + ' میلیون';
    if (a >= 1000) return C.fmtNum(v, 0);
    return C.fmtNum(v, a < 10 ? 2 : a < 100 ? 1 : 0);
  };

  // ---------------------------------------------------------------- دسترسی به داده
  C.init = data => {
    C.data = data; C._merge = {}; C._unit = {}; C._stat = {}; C._usd = null; C._yearly = {}; C._corr = {}; C._mr = null;
    // آغاز داده‌ی بازار ایران (شاخص کل)؛ بازه‌ی ۲۰ ساله از همین‌جا حساب می‌شود چون داده‌ی قدیمی‌تر موجود نیست
    const ted = data.assets && data.assets.idx_1450;
    C._baseStart = ted && ted.m && ted.m.length ? ted.m[0][0] : null;
  };
  C.meta = () => (C.data && C.data.meta) || {};
  C.asset = key => C.data && C.data.assets[key];
  C.asOf = () => (C.meta().as_of || C.msIso(Date.now()));
  C.assetsByType = t => Object.keys(C.data.assets).filter(k => C.data.assets[k].t === t);

  /** سری ماهانه + روزانه‌ی اخیر (روزانه جای ماه‌های اخیر را می‌گیرد) */
  C.merged = key => {
    if (C._merge[key]) return C._merge[key];
    const a = C.asset(key); if (!a) return [];
    const m = a.m || [], d = a.d || [];
    if (!d.length) return (C._merge[key] = m);
    const firstD = d[0][0];
    const out = [];
    for (const p of m) { if (p[0] < firstD) out.push(p); }
    for (const p of d) out.push(p);
    return (C._merge[key] = out);
  };

  /** آخرین مقدار در تاریخ iso یا قبل از آن (اگر همه بعد از آن باشند، اولین مقدار) */
  C.at = (series, iso) => {
    if (!series || !series.length) return null;
    if (iso < series[0][0]) return series[0];
    if (iso >= series[series.length - 1][0]) return series[series.length - 1];
    let lo = 0, hi = series.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (series[mid][0] <= iso) lo = mid; else hi = mid - 1; }
    return series[lo];
  };

  C._usdSeries = () => (C._usd || (C._usd = C.merged('mac_usd')));
  C.usdAt = iso => { const p = C.at(C._usdSeries(), iso); return p ? p[1] : null; };

  /** سری بر حسب واحد مقایسه: 'rial' (تومان) یا 'usd' (دلار) */
  C.unitSeries = (key, unit) => {
    const ck = key + '|' + unit;
    if (C._unit[ck]) return C._unit[ck];
    const a = C.asset(key); if (!a) return [];
    const raw = C.merged(key);
    const isUsdAsset = key === 'mac_usd';
    let out;
    if (a.t === 'glo') {
      // دارایی دلاری: در حالت ریالی × دلار؛ در حالت دلاری بدون تغییر
      out = unit === 'rial' ? raw.map(p => [p[0], p[1] * (C.usdAt(p[0]) || 0)]).filter(p => p[1] > 0) : raw;
    } else if (isUsdAsset && unit === 'usd') {
      out = raw.map(p => [p[0], 1]);
    } else if (unit === 'usd') {
      out = raw.map(p => { const u = C.usdAt(p[0]); return [p[0], u ? p[1] / u : 0]; }).filter(p => p[1] > 0);
    } else {
      out = raw;
    }
    return (C._unit[ck] = out);
  };

  /** آمار یک دارایی در بازه و واحد مشخص؛ startIso (اختیاری) = شروع مشترک برای مقایسه‌ی منصفانه */
  C.stat = (key, rangeKey, unit, startIso) => {
    unit = unit || 'rial';
    const ck = key + '|' + rangeKey + '|' + unit + (startIso ? '|' + startIso : '');
    if (C._stat[ck]) return C._stat[ck];
    const a = C.asset(key); const R = C.range(rangeKey); const s = C.unitSeries(key, unit);
    const endIso = C.asOf();
    const empty = { key, range: rangeKey, unit, ret: null, cagr: null, mdd: null, n: 0, partial: false, startIso: null, endIso };
    if (!a || !s.length) return (C._stat[ck] = empty);
    const endMs = C.isoMs(endIso);
    let targetMs = startIso ? C.isoMs(startIso) : endMs - R.days * DAY;
    // شاخص‌ها/گروه‌ها از ۱۳۸۸ داده دارند؛ بازه‌ی ۲۰ ساله از همان ابتدا حساب می‌شود
    if (!startIso && (a.t === 'grp' || a.t === 'idx') && C._baseStart) targetMs = Math.max(targetMs, C.isoMs(C._baseStart));
    const targetIso = C.msIso(targetMs);
    let pts = s.filter(p => C.isoMs(p[0]) <= endMs);
    if (!pts.length) return (C._stat[ck] = empty);
    let base = C.at(pts, targetIso);
    const idx = pts.indexOf(base);
    const partial = C.isoMs(s[0][0]) > targetMs + 2 * DAY;
    const seg = pts.slice(Math.max(0, idx));
    const segStart = seg[0][0], lastIso = seg[seg.length - 1][0];
    const v0 = seg[0][1], v1 = seg[seg.length - 1][1];
    const ret = v0 > 0 ? v1 / v0 - 1 : null;
    const years = (C.isoMs(lastIso) - C.isoMs(segStart)) / (365.25 * DAY);
    const cagr = ret != null && years > 0.08 ? Math.pow(v1 / v0, 1 / years) - 1 : null;
    // بیشترین افت از سقف
    let peak = -Infinity, peakIso = segStart, mdd = 0, mddPeak = segStart, mddTrough = segStart;
    for (const p of seg) {
      if (p[1] > peak) { peak = p[1]; peakIso = p[0]; }
      if (peak > 0) { const dd = p[1] / peak - 1; if (dd < mdd) { mdd = dd; mddPeak = peakIso; mddTrough = p[0]; } }
    }
    // نوسان سالانه از بازده ماهانه در بازه
    const m = a.m || [];
    let vol = null;
    if (m.length > 3) {
      const mrets = [];
      for (let i = 1; i < m.length; i++) {
        if (m[i][0] >= segStart && m[i][0] <= lastIso && m[i - 1][1] > 0) mrets.push(m[i][1] / m[i - 1][1] - 1);
      }
      if (mrets.length >= 5) {
        const mean = mrets.reduce((x, y) => x + y, 0) / mrets.length;
        vol = Math.sqrt(mrets.reduce((x, y) => x + (y - mean) * (y - mean), 0) / (mrets.length - 1)) * Math.sqrt(12);
      }
    }
    const res = { key, range: rangeKey, unit, ret, cagr, mdd: mdd || 0, mddPeak, mddTrough, vol, n: seg.length,
      partial, startIso: segStart, endIso: lastIso, v0, v1 };
    return (C._stat[ck] = res);
  };

  /** بازده سال‌های شمسی: {سال: بازده کسری} (سال اولِ ناقص و سال‌های بدون داده حذف) */
  C.yearly = (key, unit) => {
    unit = unit || 'rial';
    const ck = key + '|' + unit;
    if (C._yearly[ck]) return C._yearly[ck];
    const s = C.unitSeries(key, unit);
    const lastYear = {}, firstYear = {};
    for (const p of s) {
      const j = C.jOf(p[0]); const y = j[0];
      lastYear[y] = p[1];
      if (firstYear[y] == null) firstYear[y] = p[0];
    }
    const years = Object.keys(lastYear).map(Number).sort((a, b) => a - b);
    const out = {};
    for (let i = 1; i < years.length; i++) {
      const y = years[i], py = years[i - 1];
      if (lastYear[py] > 0 && lastYear[y] > 0) out[y] = lastYear[y] / lastYear[py] - 1;
    }
    return (C._yearly[ck] = out);
  };

  /** رتبه‌بندی نمادهای یک گروه در بازه */
  C.groupRank = (groupId, rangeKey, unit) => {
    unit = unit || 'rial';
    const g = (C.data.groups || []).find(x => x.id === groupId);
    if (!g) return [];
    const rows = [];
    for (const sym of g.syms) {
      const key = 'sym_' + sym; const a = C.asset(key); if (!a) continue;
      const st = C.stat(key, rangeKey, unit);
      if (st.ret == null || st.partial) continue;   // سابقه‌ی کمتر از بازه در رتبه‌بندی نمی‌آید
      rows.push({ key, sym, name: a.name, price: a.price, mcap: a.mcap, market: a.market, ret: st.ret, cagr: st.cagr, mdd: st.mdd, partial: st.partial, n: st.n });
    }
    rows.sort((x, y) => y.ret - x.ret);
    rows.forEach((r, i) => { r.rank = i + 1; });
    return rows;
  };

  /** رتبه‌بندی گروه‌های صنعتی در بازه */
  C.industryRank = (rangeKey, unit) => {
    unit = unit || 'rial';
    const rows = [];
    for (const g of C.data.groups || []) {
      const key = g.id; if (!C.asset(key)) continue;
      const st = C.stat(key, rangeKey, unit);
      if (st.ret == null || st.partial) continue;
      rows.push({ key, id: g.id, name: g.name, ret: st.ret, cagr: st.cagr, mdd: st.mdd, partial: st.partial });
    }
    rows.sort((x, y) => y.ret - x.ret);
    rows.forEach((r, i) => { r.rank = i + 1; });
    return rows;
  };

  /** بازده ماهانه بر پایه‌ی ارزش در پایان هر ماه میلادی → [[index ماه, بازده], ...]
   *  هر سری (ماهانه‌شمسی شاخص‌ها، ماهانه‌میلادی نمادها/جهانی) روی یک تقویم واحد نمونه‌برداری می‌شود
   *  تا همبستگی دو دارایی دقیقاً روی ماه‌های یکسان حساب شود. */
  C._monthlyRets = key => {
    const ck = 'mr|' + key;
    if (C._mr && C._mr[ck]) return C._mr[ck];
    C._mr = C._mr || {};
    const s = C.merged(key);
    if (s.length < 2) return (C._mr[ck] = []);
    const endIso = C.asOf();
    let [y, m] = s[0][0].split('-').map(Number);
    const [ey, em] = endIso.split('-').map(Number);
    const out = [];
    let prev = null;
    while (y < ey || (y === ey && m <= em)) {
      const ym = y + '-' + pad2(m);
      const last = C.msIso(Date.UTC(y, m, 0));     // آخرین روز ماه میلادی
      const p = C.at(s, last);
      if (p && p[0].slice(0, 7) === ym) {          // داده‌ی تازه در همین ماه داریم
        if (prev != null && prev > 0 && p[1] > 0) out.push([y * 12 + m, p[1] / prev - 1]);
        prev = p[1];
      }
      m++; if (m > 12) { m = 1; y++; }
    }
    return (C._mr[ck] = out);
  };
  /** همبستگی بازده ماهانه‌ی دو دارایی در بازه */
  C.corr = (aKey, bKey, rangeKey) => {
    const ck = aKey + '|' + bKey + '|' + rangeKey;
    if (C._corr[ck] != null) return C._corr[ck];
    const idxOf = iso => { const p = iso.split('-').map(Number); return p[0] * 12 + p[1]; };
    const endIso = C.asOf();
    let startMs = C.isoMs(endIso) - C.range(rangeKey).days * DAY;
    if (C._baseStart) startMs = Math.max(startMs, C.isoMs(C._baseStart));
    const startIso = C.msIso(startMs);
    const from = idxOf(startIso), to = idxOf(endIso);
    const A = C._monthlyRets(aKey).filter(p => p[0] > from && p[0] <= to);
    const B = C._monthlyRets(bKey).filter(p => p[0] > from && p[0] <= to);
    const bmap = new Map(B); const pairs = [];
    for (const [m, r] of A) if (bmap.has(m)) pairs.push([r, bmap.get(m)]);
    if (pairs.length < 5) { C._corr[ck] = null; return null; }
    const n = pairs.length;
    const mx = pairs.reduce((s, p) => s + p[0], 0) / n, my = pairs.reduce((s, p) => s + p[1], 0) / n;
    let num = 0, dx = 0, dy = 0;
    for (const [x, y] of pairs) { num += (x - mx) * (y - my); dx += (x - mx) ** 2; dy += (y - my) ** 2; }
    const r = dx > 0 && dy > 0 ? num / Math.sqrt(dx * dy) : null;
    C._corr[ck] = r == null ? null : Math.round(r * 100) / 100;
    return C._corr[ck];
  };

  /** بازده معادل ریالی یک دارایی دلاری: (1+بازده دلاری)×(1+رشد دلار)−1 */
  C.rialEquiv = (key, rangeKey) => {
    const a = C.asset(key); if (!a) return null;
    if (a.t !== 'glo') return C.stat(key, rangeKey, 'rial').ret;
    const st = C.stat(key, rangeKey, 'rial');
    return st.ret;
  };

  C.exported = C;
  if (typeof module !== 'undefined' && module.exports) module.exports = C;
  root.MC = root.MC || {}; root.MC.core = C;
})(typeof window !== 'undefined' ? window : globalThis);
