/* analysis.js — موتور تحلیل «رصد بازار»: رتبه‌بندی صنایع و نمادها با چند الگوریتم
   (شبکه عصبی کوچک + رگرسیون لجستیک + چند قاعده‌ی ساده)، بک‌تست گذشته، و پیوند کالاهای جهانی به صنایع ایران.
   بدون DOM و بدون کتابخانه؛ در Node هم قابل تست است.  MC_ANALYSIS */
(function (root) {
  'use strict';
  const A = {};
  const C = root.MC && root.MC.core;

  // ---------------------------------------------------------------- ابزار
  const dayMs = 86400000;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const ymOf = iso => { const p = String(iso).split('-').map(Number); return p[0] * 12 + (p[1] - 1); };
  const isoOfYm = ym => { const y = Math.floor(ym / 12), m = ym % 12 + 1; return y + '-' + String(m).padStart(2, '0') + '-01'; };

  function indexOfAsset(a) {
    const map = new Map();
    for (const p of (a.m || [])) {
      if (!(p[1] > 0)) continue;
      const ym = ymOf(p[0]);
      map.set(ym, { v: p[1], iso: p[0] });
    }
    return map;
  }
  function retMap(map, n) { // بازده n ماهه‌ی هر ماه از روی سری ماهانه
    const out = new Map();
    for (const [ym, p] of map) {
      const q = map.get(ym - n);
      if (q && q.v > 0) out.set(ym, p.v / q.v - 1);
    }
    return out;
  }
  function corrPairs(pairs) {
    const n = pairs.length;
    if (n < 6) return null;
    let mx = 0, my = 0;
    for (const p of pairs) { mx += p[0]; my += p[1]; }
    mx /= n; my /= n;
    let num = 0, dx = 0, dy = 0;
    for (const p of pairs) { num += (p[0] - mx) * (p[1] - my); dx += (p[0] - mx) ** 2; dy += (p[1] - my) ** 2; }
    return dx > 0 && dy > 0 ? num / Math.sqrt(dx * dy) : null;
  }
  function rankArr(arr) {
    const idx = arr.map((v, i) => i).sort((a, b) => arr[a] - arr[b]);
    const r = new Array(arr.length);
    for (let i = 0; i < idx.length; i++) r[idx[i]] = i + 1;
    return r;
  }
  function spearman(xs, ys) {
    if (xs.length < 8) return null;
    const rx = rankArr(xs), ry = rankArr(ys), pairs = rx.map((v, i) => [v, ry[i]]);
    return corrPairs(pairs);
  }

  // ---------------------------------------------------------------- ویژگی‌ها
  A.FEAT_NAMES = ['r1', 'r3', 'r6', 'r12', 'mom12_1', 'vol12', 'dd12', 'rs6', 'rs12', 'corr_usd', 'grp6', 'mcap'];
  A.FEAT_FA = {
    r1: 'بازده ۱ ماه', r3: 'بازده ۳ ماه', r6: 'بازده ۶ ماه', r12: 'بازده ۱۲ ماه', mom12_1: 'مومنتوم ۱۲ منهای ۱ ماه',
    vol12: 'نوسان ۱۲ ماه', dd12: 'افت از سقف ۱۲ ماه', rs6: 'قدرت نسبی ۶ ماه به شاخص کل', rs12: 'قدرت نسبی ۱۲ ماه به شاخص کل',
    corr_usd: 'همبستگی با دلار', grp6: 'روند ۶ ماه صنعت', mcap: 'ارزش بازار (لگاریتمی)',
  };

  /** ویژگی خام یک دارایی در ماه t (ym). برمی‌گرداند {raw:[...12], r6, r12, r1, nxt} یا null */
  function rawFeatures(I, t, ctx) {
    const p = I.get(t);
    if (!p || !(p.v > 0)) return null;
    const at = k => { const q = I.get(t - k); return q && q.v > 0 ? q.v : null; };
    const v0 = p.v, v1 = at(1), v3 = at(3), v6 = at(6), v12 = at(12);
    if (!v1 || !v6 || !v12) return null;
    // بازده ماهانه‌ی ۱۲ ماه اخیر برای نوسان و همبستگی
    const rets = [];
    for (let k = 1; k <= 12; k++) {
      const a = I.get(t - k + 1), b = I.get(t - k);
      if (a && b && a.v > 0 && b.v > 0) rets.push([t - k + 1, a.v / b.v - 1]);
    }
    let vol = null;
    if (rets.length >= 8) {
      const mean = rets.reduce((s, r) => s + r[1], 0) / rets.length;
      vol = Math.sqrt(rets.reduce((s, r) => s + (r[1] - mean) ** 2, 0) / (rets.length - 1));
    }
    let hi = 0;
    for (let k = 0; k < 12; k++) { const q = I.get(t - k); if (q && q.v > hi) hi = q.v; }
    const dd = hi > 0 ? v0 / hi - 1 : 0;
    let cu = null;
    if (rets.length >= 8) {
      const pairs = [];
      for (const [ym, r] of rets) { const u = ctx.usdRet.get(ym); if (u != null) pairs.push([r, u]); }
      cu = corrPairs(pairs);
    }
    const r1 = v0 / v1 - 1, r3 = v0 / v3 - 1, r6 = v0 / v6 - 1, r12 = v0 / v12 - 1;
    const mom12_1 = v1 / v12 - 1;
    // قدرت نسبی به شاخص کل
    const ix = ctx.idx;
    const ip = ix.get(t), ip6 = ix.get(t - 6), ip12 = ix.get(t - 12);
    const ir6 = ip && ip6 ? ip.v / ip6.v - 1 : null;
    const ir12 = ip && ip12 ? ip.v / ip12.v - 1 : null;
    // روند صنعت
    let grp6 = null;
    if (ctx.grpI && ctx.grpKey) {
      const G = ctx.grpIdx.get(ctx.grpKey);
      const gp = G && G.get(t), gp6 = G && G.get(t - 6);
      if (gp && gp6) grp6 = gp.v / gp6.v - 1;
    }
    const mcap = ctx.mcap > 0 ? Math.log(ctx.mcap) : null;
    const raw = [r1, r3, r6, r12, mom12_1, vol, dd, ir6 != null ? r6 - ir6 : null, ir12 != null ? r12 - ir12 : null, cu, grp6, mcap];
    const pn = I.get(t + 1);
    const nxt = pn && pn.v > 0 ? pn.v / v0 - 1 : null;
    return { raw, r1, r3, r6, r12, vol, dd, nxt, v: v0 };
  }

  /** استانداردسازی z در مقطع یک ماه: هر ویژگی منهای میانگین تقسیم بر انحراف معیار (مقادیر خالی = ۰) */
  function crossZ(rows) {
    const n = rows.length, k = A.FEAT_NAMES.length;
    const mean = new Array(k).fill(0), cnt = new Array(k).fill(0), sd = new Array(k).fill(0);
    for (const r of rows) for (let j = 0; j < k; j++) { const x = r.raw[j]; if (x != null && isFinite(x)) { mean[j] += x; cnt[j]++; } }
    for (let j = 0; j < k; j++) mean[j] = cnt[j] ? mean[j] / cnt[j] : 0;
    for (const r of rows) for (let j = 0; j < k; j++) { const x = r.raw[j]; if (x != null && isFinite(x)) sd[j] += (x - mean[j]) ** 2; }
    for (let j = 0; j < k; j++) sd[j] = cnt[j] > 1 ? Math.sqrt(sd[j] / (cnt[j] - 1)) : 0;
    for (const r of rows) {
      r.z = new Array(k);
      for (let j = 0; j < k; j++) {
        const x = r.raw[j];
        r.z[j] = (x != null && isFinite(x) && sd[j] > 1e-12) ? clamp((x - mean[j]) / sd[j], -3.5, 3.5) : 0;
      }
    }
    return rows;
  }

  // ---------------------------------------------------------------- مدل‌ها
  // هر مدل: {id, name, desc, w?}  — weight‌ها روی z特征的؛ مدل شبکه عصبی وزن‌های آموزش‌دیده دارد
  const RULES = {
    momentum: { w: [0, 0, 0.4, 0, 0.4, 0, 0, 0, 0.2, 0, 0, 0] },
    reversal: { w: [-0.7, 0, 0, 0.3, 0, 0, 0, 0, 0, 0, 0, 0] },
    lowvol: { w: [0, 0, 0, 0, 0, -0.8, 0, 0.2, 0, 0, 0, 0] },
    sector: { w: [0, 0, 0, 0, 0, 0, 0, 0, 0.3, 0, 0.7, 0] },
  };
  const MODEL_DEFS = [
    { id: 'nn', name: 'شبکه عصبی (MLP)', desc: 'شبکه‌ی ۱۲ ویژگی ← ۸ نورون ← ۱ خروجی که احتمال برتری یک سهم نسبت به میانه‌ی بازار در ماه بعد را یاد می‌گیرد.' },
    { id: 'logit', name: 'رگرسیون لجستیک', desc: 'وزن خطی برای هر ویژگی؛ ساده و شفاف‌تر از شبکه عصبی.' },
    { id: 'momentum', name: 'مومنتوم (روند)', desc: 'سهم‌هایی که ۶ و ۱۲ ماه گذشته قوی‌تر از بازار بودند و قدرت نسبی دارند.' },
    { id: 'sector', name: 'رهبری صنعت', desc: 'روند ۶ ماه صنعت + قدرت نسبی سهم به شاخص کل.' },
    { id: 'lowvol', name: 'کم‌نوسان', desc: 'نوسان کمتر و قدرت نسبی بیشتر؛ بازده آرام‌تر.' },
    { id: 'reversal', name: 'بازگشت کوتاه‌مدت', desc: 'خرید سهم‌هایی که در ماه اخیر بیشتر از حد افت کرده‌اند.' },
  ];
  const ENSEMBLE_W = { nn: 0.32, logit: 0.23, momentum: 0.17, sector: 0.13, lowvol: 0.08, reversal: 0.07 };

  function rngMake(seed) {
    let s = seed >>> 0 || 1;
    return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  }
  function trainLogit(samples, epochs, lr, w0) {
    const k = A.FEAT_NAMES.length;
    const w = w0 || new Float64Array(k), b = [0];
    const g = new Float64Array(k), gb = [0];
    for (let e = 0; e < epochs; e++) {
      g.fill(0); gb[0] = 0;
      for (const s of samples) {
        let z = b[0]; for (let j = 0; j < k; j++) z += w[j] * s.z[j];
        const p = 1 / (1 + Math.exp(-clamp(z, -30, 30))), d = p - s.y;
        for (let j = 0; j < k; j++) g[j] += d * s.z[j];
        gb[0] += d;
      }
      const n = samples.length;
      for (let j = 0; j < k; j++) w[j] -= lr * (g[j] / n + 1e-4 * w[j]);
      b[0] -= lr * gb[0] / n;
    }
    return { w: Array.from(w), b: b[0] };
  }
  function scoreLogit(m, z) { let s = m.b; for (let j = 0; j < z.length; j++) s += m.w[j] * z[j]; return s; }

  // شبکه عصبی کوچک: ۱۲ ← ۸ (tanh) ← ۱ (سیگموید)، آموزش با گرادیان دسته‌ای
  function trainMLP(samples, opts) {
    const k = A.FEAT_NAMES.length, H = opts.hidden || 8, epochs = opts.epochs || 45, lr = opts.lr || 0.25, batch = 64, l2 = 1e-4;
    const rnd = rngMake(opts.seed || 20261226);
    const W1 = new Float64Array(k * H), b1 = new Float64Array(H), W2 = new Float64Array(H), b2 = [0];
    const sc = Math.sqrt(2 / (k + H));
    for (let i = 0; i < W1.length; i++) W1[i] = (rnd() * 2 - 1) * sc;
    for (let i = 0; i < H; i++) W2[i] = (rnd() * 2 - 1) * 0.3;
    const vW1 = new Float64Array(k * H), vb1 = new Float64Array(H), vW2 = new Float64Array(H), vb2 = [0];
    const gW1 = new Float64Array(k * H), gb1 = new Float64Array(H), gW2 = new Float64Array(H), gb2 = [0];
    const hid = new Float64Array(H);
    const n = samples.length, order = samples.map((_, i) => i), mom = 0.85;
    for (let e = 0; e < epochs; e++) {
      // بُر زدن ترتیب نمونه‌ها (قطعی با بذر ثابت)
      for (let i = n - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const t = order[i]; order[i] = order[j]; order[j] = t; }
      for (let start = 0; start < n; start += batch) {
        const end = Math.min(n, start + batch), cnt = end - start;
        gW1.fill(0); gb1.fill(0); gW2.fill(0); gb2[0] = 0;
        for (let ii = start; ii < end; ii++) {
          const s = samples[order[ii]], z = s.z;
          for (let h = 0; h < H; h++) {
            let a = b1[h];
            for (let j = 0; j < k; j++) a += W1[j * H + h] * z[j];
            hid[h] = Math.tanh(a);
          }
          let o = b2[0]; for (let h = 0; h < H; h++) o += W2[h] * hid[h];
          const p = 1 / (1 + Math.exp(-clamp(o, -30, 30))), d = p - s.y;
          for (let h = 0; h < H; h++) {
            gW2[h] += d * hid[h];
            const dh = d * W2[h] * (1 - hid[h] * hid[h]);
            gb1[h] += dh;
            for (let j = 0; j < k; j++) gW1[j * H + h] += dh * z[j];
          }
          gb2[0] += d;
        }
        const step = lr / cnt;
        for (let i = 0; i < W1.length; i++) { const g = gW1[i] / cnt + l2 * W1[i]; vW1[i] = mom * vW1[i] - lr * g; W1[i] += vW1[i]; }
        for (let h = 0; h < H; h++) {
          const g = gb1[h] / cnt; vb1[h] = mom * vb1[h] - lr * g; b1[h] += vb1[h];
          const g2 = gW2[h] / cnt + l2 * W2[h]; vW2[h] = mom * vW2[h] - lr * g2; W2[h] += vW2[h];
        }
        vb2[0] = mom * vb2[0] - lr * gb2[0] / cnt; b2[0] += vb2[0];
        void step;
      }
    }
    return { k, H, W1: Array.from(W1), b1: Array.from(b1), W2: Array.from(W2), b2: b2[0] };
  }
  function scoreMLP(m, z) {
    const { k, H, W1, b1, W2, b2 } = m;
    let o = b2;
    for (let h = 0; h < H; h++) {
      let a = b1[h];
      for (let j = 0; j < k; j++) a += W1[j * H + h] * z[j];
      o += W2[h] * Math.tanh(a);
    }
    return o;
  }
  function scoreRule(id, z) { const w = RULES[id].w; let s = 0; for (let j = 0; j < z.length; j++) s += w[j] * z[j]; return s; }

  // ---------------------------------------------------------------- اجرای کامل تحلیل
  const cache = { key: '', val: null };

  /**
   * D = داده‌ی MC_DATA. خروجی:
   *  { asOf, latest, models:[{id,name,desc,ic,acc,topExcess,topHit}], stocks:[...], sectors:[...], backtest:{equity, months} }
   */
  A.run = function (D) {
    if (!C) return { ok: false, error: 'core بارگذاری نشده' };
    const key = (D && D.meta && (D.meta.built + '|' + D.meta.as_of)) || '';
    if (cache.key === key && cache.val) return cache.val;
    C.init(D);
    const assets = D.assets || {};
    const idxMap = indexOfAsset(assets.idx_1450);
    if (!idxMap.size) return { ok: false, error: 'شاخص کل در داده نیست' };
    const usdMap = indexOfAsset(assets.mac_usd);
    const usdRet = retMap(usdMap, 1);

    // سری ماهانه‌ی همه‌ی صنایع
    const grpSeries = new Map();
    for (const g of (D.groups || [])) { if (assets[g.id]) grpSeries.set(g.id, indexOfAsset(assets[g.id])); }
    const syms = Object.keys(assets).filter(k => assets[k].t === 'sym' && assets[k].m && assets[k].m.length >= 16);
    const S = { index: {}, grpIdx: grpSeries, idx: idxMap, usdRet };

    // ---------- ۱) ساخت نمونه‌های ماهانه و ویژگی‌ها
    const rawByMonth = new Map();     // ym → [{key, raw, nxt}]
    const infoByKey = new Map();       // key → {I, asset, grp}
    const latestYm = { v: 0 };
    for (const key of syms) {
      const a = assets[key];
      const I = indexOfAsset(a); S.index[key] = I;
      infoByKey.set(key, { I, a, grp: a.grp || '' });
      const lastYm = Math.max(...I.keys());
      if (lastYm > latestYm.v) latestYm.v = lastYm;
    }
    // بازه‌ی ماه‌های اخیر (حداکثر ۶۰ ماه قبل از آخرین ماه)
    const firstYm = latestYm.v - 60;
    for (const [key, info] of infoByKey) {
      const { I, a } = info;
      S.grpKey = info.grp; S.mcap = a.mcap;
      for (const ym of I.keys()) {
        if (ym < firstYm || ym > latestYm.v) continue;
        const f = rawFeatures(I, ym, S);
        if (!f) continue;
        let arr = rawByMonth.get(ym);
        if (!arr) rawByMonth.set(ym, (arr = []));
        arr.push({ key, raw: f.raw, nxt: f.nxt, rawObj: f });
      }
    }
    const ymList = Array.from(rawByMonth.keys()).sort((a, b) => a - b);
    // میانگین بازار در ماه بعد (برای برچسب «بهتر از میانه»)
    const nextMean = new Map();
    for (const ym of ymList) {
      const arr = rawByMonth.get(ym);
      const nx = arr.filter(r => r.nxt != null && isFinite(r.nxt));
      if (nx.length >= 20) nextMean.set(ym, nx.reduce((s, r) => s + r.nxt, 0) / nx.length);
    }
    crossZForMonths(ymList, rawByMonth, nextMean);

    // برچسب‌ها
    const labeled = [];   // {ym, key, z, y, yex, nxt}
    for (const ym of ymList) {
      const mean = nextMean.get(ym);
      const arr = rawByMonth.get(ym);
      for (const r of arr) {
        if (r.nxt == null || mean == null || !isFinite(r.nxt)) continue;
        labeled.push({ ym, key: r.key, z: r.z, y: r.nxt > mean ? 1 : 0, yex: r.nxt - mean, nxt: r.nxt });
      }
    }
    const labelMonths = Array.from(new Set(labeled.map(s => s.ym))).sort((a, b) => a - b);
    if (labelMonths.length < 14) return { ok: false, error: 'سابقه‌ی کافی برای تحلیل نیست' };
    const testMonths = new Set(labelMonths.slice(-12));
    let train = labeled.filter(s => !testMonths.has(s.ym));
    const test = labeled.filter(s => testMonths.has(s.ym));

    // نمونه‌برداری ثابت برای آموزش (سرعت روی گوشی): حداکثر ۱۲٬۰۰۰ نمونه
    const MAX_TRAIN = 8000;
    if (train.length > MAX_TRAIN) {
      const step = train.length / MAX_TRAIN, sub = [];
      for (let i = 0; i < MAX_TRAIN; i++) sub.push(train[Math.floor(i * step)]);
      train = sub;
    }

    // ---------- ۲) آموزش مدل‌ها
    const logit = trainLogit(train, 60, 0.35);
    const nn = trainMLP(train, { hidden: 8, epochs: 38, lr: 0.35, seed: 20261226 });
    const modelFns = {
      nn: z => scoreMLP(nn, z),
      logit: z => scoreLogit(logit, z),
      momentum: z => scoreRule('momentum', z),
      sector: z => scoreRule('sector', z),
      lowvol: z => scoreRule('lowvol', z),
      reversal: z => scoreRule('reversal', z),
    };
    const scoreAll = z => {
      const per = {}; let ens = 0;
      for (const m of MODEL_DEFS) { const s = modelFns[m.id](z); per[m.id] = s; ens += ENSEMBLE_W[m.id] * s; }
      return { per, ens };
    };

    // ---------- ۳) ارزیابی روی ۱۲ ماه اخیر (خارج از نمونه‌ی آموزش)
    const testByMonth = new Map();
    for (const s of test) {
      if (!testByMonth.has(s.ym)) testByMonth.set(s.ym, []);
      testByMonth.get(s.ym).push(s);
    }
    const sc = new Map();   // sample → scores
    for (const s of test) sc.set(s, scoreAll(s.z));
    const metricsByModel = {};
    for (const m of MODEL_DEFS.concat([{ id: '_ens', name: 'ترکیب مدل‌ها (نهایی)' }])) {
      const get = s => m.id === '_ens' ? sc.get(s).ens : sc.get(s).per[m.id];
      const ic = spearman(test.map(get), test.map(s => s.yex));
      let correct = 0, tot = 0, topSum = 0, topHit = 0, topN = 0;
      for (const [, arr] of testByMonth) {
        const sorted = arr.slice().sort((a, b) => get(b) - get(a));
        const k = Math.max(3, Math.floor(sorted.length * 0.1));
        let ts = 0, th = 0;
        for (let i = 0; i < k; i++) { ts += sorted[i].yex; if (sorted[i].yex > 0) th++; }
        topSum += ts / k; topHit += th / k; topN++;
        // دقت جهت: نیمه‌ی بالا در برابر نیمه‌ی پایین
        const half = Math.floor(sorted.length / 2);
        for (let i = 0; i < half; i++) if (sorted[i].yex > 0) correct++;
        for (let i = half; i < sorted.length; i++) if (sorted[i].yex <= 0) correct++;
        tot += sorted.length;
      }
      metricsByModel[m.id] = {
        id: m.id, name: m.name, desc: m.desc || '',
        ic: ic == null ? null : Math.round(ic * 100) / 100,
        acc: tot ? correct / tot : null,
        topExcess: topN ? topSum / topN : null,
        topHit: topN ? topHit / topN : null,
      };
    }
    // منحنی سرمایه‌گذاری: هر ماه ۱۰ سهم برتر ترکیب مدل‌ها با وزن مساوی در برابر شاخص کل
    let eq = 1, eix = 1;
    const equity = [];
    let prevIso = '';
    for (const ym of labelMonths.filter(m => testMonths.has(m))) {
      const arr = testByMonth.get(ym).slice().sort((a, b) => sc.get(b).ens - sc.get(a).ens);
      const k = Math.min(10, Math.max(3, Math.floor(arr.length * 0.05)));
      const r = arr.slice(0, k).reduce((s, x) => s + x.nxt, 0) / k;
      const pi = idxMap.get(ym + 1), pi0 = idxMap.get(ym);
      const ri = pi && pi0 ? pi.v / pi0.v - 1 : 0;
      eq *= 1 + r; eix *= 1 + ri;
      const iso = (pi && pi.iso) || (pi0 && pi0.iso) || prevIso;
      prevIso = iso;
      equity.push({ ym, iso, strat: eq, idx: eix, ret: r, idxRet: ri });
    }

    // ---------- ۴) رتبه‌بندی آخرین ماه
    const tLast = latestYm.v;
    const latestRows = rawByMonth.get(tLast) || [];
    crossZ(latestRows.filter(r => r.z == null));
    // مدل روی شاخص‌های صنایع (استانداردسازی بین گروه‌ها)
    const grpRows = [];
    for (const g of (D.groups || [])) {
      const I = grpSeries.get(g.id); if (!I) continue;
      S.grpKey = g.id; S.mcap = null;
      const f = rawFeatures(I, tLast, S);
      if (f) grpRows.push({ key: g.id, name: g.name, raw: f.raw, rawObj: f });
    }
    S.grpKey = null;
    crossZ(grpRows);
    const grpScore = new Map();
    for (const r of grpRows) {
      const s = scoreAll(r.z);
      grpScore.set(r.key, { ens: s.ens, per: s.per, raw: r.rawObj });
    }
    // امتیاز هر نماد: ترکیب مدل‌ها روی ویژگی‌های خودش
    const latestByKey = new Map();
    for (const r of latestRows) latestByKey.set(r.key, r);
    const stocks = [];
    for (const [key, r] of latestByKey) {
      const a = assets[key]; if (!a) continue;
      const s = scoreAll(r.z);
      const f = r.rawObj;
      stocks.push({
        key, sym: a.sym, name: a.name, grp: a.grp || '', grpName: (D.groups || []).find(g => g.id === a.grp) ? (D.groups.find(g => g.id === a.grp)).name : '',
        mcap: a.mcap || 0, price: a.price, score: s.ens, per: s.per, z: r.z,
        r1: f.r1, r3: f.r3, r6: f.r6, r12: f.r12, vol: f.vol, dd: f.dd,
      });
    }
    stocks.sort((x, y) => y.score - x.score);
    stocks.forEach((s, i) => { s.rank = i + 1; });
    // دلیل هر سهم (ویژگی‌های قوی)
    for (const s of stocks) s.reasons = reasonsFor(s.z, s);

    // امتیاز صنایع: نیمی میانگین امتیاز نمادهای عضو (z شده) + نیمی مدل روی شاخص صنعت
    const memberScores = new Map();
    for (const s of stocks) {
      if (!s.grp) continue;
      if (!memberScores.has(s.grp)) memberScores.set(s.grp, []);
      memberScores.get(s.grp).push(s.score);
    }
    const rawSector = [];
    for (const g of (D.groups || [])) {
      const gs = grpScore.get(g.id); if (!gs) continue;
      const mem = memberScores.get(g.id) || [];
      const memAvg = mem.length ? mem.reduce((a, b) => a + b, 0) / mem.length : null;
      rawSector.push({ key: g.id, name: g.name, idxKey: assets[g.id] ? g.id : (g.idx || ''), memAvg, grpEns: gs.ens, raw: gs.raw, per: gs.per, n: mem.length, mcap: (g.syms || []).reduce((s, sym) => { const aa = assets['sym_' + sym]; return s + ((aa && aa.mcap) || 0); }, 0) });
    }
    // z کردن دو جزء امتیاز صنعت بین صنایع
    zCol(rawSector, 'memAvg'); zCol(rawSector, 'grpEns'); zCol(rawSector, 'mcapLog', r => Math.log(1 + r.mcap));
    for (const s of rawSector) {
      const a = s.memAvg != null ? s.memAvg : s.grpEns;
      s.score = 0.5 * a + 0.5 * s.grpEns;
    }
    zCol(rawSector, 'score');
    rawSector.forEach(s => { s.composite = s.score; s.score = s.scoreZ; });
    rawSector.sort((a, b) => b.score - a.score);
    rawSector.forEach((s, i) => { s.rank = i + 1; });
    const sectors = rawSector;

    // سهم‌های برتر هر صنعت (برای نمایش در تب صنایع)
    for (const s of sectors) {
      s.top = stocks.filter(x => x.grp === s.key).slice(0, 5).map(x => ({ key: x.key, sym: x.sym, score: x.score, r6: x.r6, r12: x.r12 }));
    }

    const out = {
      ok: true, asOf: C.asOf(), latest: isoOfYm(tLast), latestYm: tLast,
      nStocks: stocks.length, nMonths: labelMonths.length,
      trainN: train.length, testN: test.length,
      testFrom: labelMonths.slice(-12)[0], testTo: labelMonths[labelMonths.length - 1],
      models: MODEL_DEFS.map(m => metricsByModel[m.id]).concat([metricsByModel._ens]),
      ensembleW: ENSEMBLE_W,
      stocks, sectors, equity,
      testMonths: Array.from(testMonths).sort((a, b) => a - b),
    };
    cache.key = key; cache.val = out;
    return out;
  };

  function crossZForMonths(ymList, rawByMonth, nextMean) {
    for (const ym of ymList) {
      const arr = rawByMonth.get(ym);
      const rows = arr.filter(r => r.z == null);
      crossZ(rows);
    }
  }
  function zCol(rows, name, fn) {
    const vals = rows.map(r => (fn ? fn(r) : r[name])).filter(v => v != null && isFinite(v));
    if (vals.length < 2) { rows.forEach(r => { r[name + 'Z'] = 0; }); return; }
    const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
    const sd = Math.sqrt(vals.reduce((a, b) => a + (b - mean) ** 2, 0) / (vals.length - 1)) || 1;
    rows.forEach(r => { const v = fn ? fn(r) : r[name]; r[name + 'Z'] = v == null || !isFinite(v) ? 0 : clamp((v - mean) / sd, -3.5, 3.5); });
  }
  function reasonsFor(z, s) {
    const bits = [];
    const nm = A.FEAT_NAMES;
    const zr = {}; nm.forEach((n, i) => { zr[n] = z[i]; });
    if (zr.r6 > 0.6) bits.push('مومنتوم ۶ ماهه قوی (' + C.fmtPct(s.r6, 0) + ')');
    if (zr.r12 > 0.6) bits.push('بازده ۱۲ ماهه بالا (' + C.fmtPct(s.r12, 0) + ')');
    if (zr.rs6 > 0.5) bits.push('قوی‌تر از شاخص کل');
    if (zr.mom12_1 > 0.5) bits.push('روند ۱۲ ماهه بدون افت ماه اخیر');
    if (zr.grp6 > 0.5) bits.push('صنعتش در ۶ ماه اخیر صعودی بوده');
    if (zr.vol12 < -0.4) bits.push('نوسان کم‌تر از بازار');
    if (zr.dd12 < -0.5) bits.push('افت زیادی از سقف ۱۲ ماهه داشته');
    if (zr.corr_usd > 0.5) bits.push('همبستگی بالا با دلار');
    if (zr.r1 < -0.6) bits.push('افت ماه اخیر (کاندید بازگشت)');
    return bits.slice(0, 4);
  }

  // ---------------------------------------------------------------- پیوند کالاهای جهانی به صنایع ایران
  // dir = +1 یعنی قیمت بالاتر آن کالای جهانی به نفع صنعت است؛ −1 یعنی ضرر (هزینه‌ی ماده‌ی اولیه)
  A.LINKS = [
    {
      id: 'copper', kind: 'commodity', key: 'glo_copper', icon: '🟠', name: 'مس', unit: 'دلار/تن',
      groups: [
        { key: 'grp_1451', dir: 1, note: 'فولاد و فلزات اساسی؛ قیمت جهانی محصول و مس تعیین‌کننده‌ی درآمد است' },
        { key: 'grp_1431', dir: 1, note: 'معدنی‌ها و کانی‌های فلزی؛ فروشنده‌ی ماده‌ی معدنی' },
        { key: 'grp_1427', dir: -1, note: 'ساخت محصولات فلزی؛ مس ماده‌ی اولیه‌ی گران‌تر' },
      ],
      story: 'مس معیار سلامت صنعت جهانی است. وقتی قیمت مس بالا می‌رود و نزدیک سقف چندساله است، یعنی تقاضا از عرضه بیشتر است. شرکت‌های معدنی و فلزات اساسی ایران که محصولشان را با قیمت جهانی می‌فروشند، معمولاً از این شرایط سود می‌برند. صنایع مصرف‌کننده‌ی فلز (ساخت محصولات فلزی) برعکس، هزینه‌ی بالاتری می‌پردازند.',
    },
    {
      id: 'aluminum', kind: 'commodity', key: 'glo_aluminum', icon: '⚪', name: 'آلومینیوم', unit: 'دلار/تن',
      groups: [
        { key: 'grp_1451', dir: 1, note: 'تولیدکنندگان آلومینیوم و فلزات اساسی' },
        { key: 'grp_1431', dir: 1, note: 'معدنی‌ها' },
        { key: 'grp_1427', dir: -1, note: 'مصرف‌کننده‌ی آلومینیوم' },
        { key: 'grp_1438', dir: -1, note: 'خودرو و قطعات؛ آلومینیوم ماده‌ی اولیه است' },
      ],
      story: 'آلومینیوم انرژی‌بر است و عرضه‌اش به گاز و برق وابسته. کمبود جهانی و قیمت بالاتر به نفع تولیدکنندگان فلز و به ضرر صنایع مصرف‌کننده مثل قطعه‌سازان است.',
    },
    {
      id: 'silver', kind: 'commodity', key: 'glo_silver', icon: '🥈', name: 'نقره', unit: 'دلار/اونس',
      groups: [
        { key: 'grp_1431', dir: 1, note: 'معدنی‌های فلزی (نقره و سرب و روی)' },
        { key: 'grp_1451', dir: 1, note: 'فلزات اساسی' },
      ],
      story: 'نقره هم فلز صنعتی است و هم دارایی امن. رشد آن معمولاً با رشد فلزات پایه و تقاضای صنعتی همراه است.',
    },
    {
      id: 'gold_oz', kind: 'commodity', key: 'glo_gold_oz', icon: '🥇', name: 'انس طلا', unit: 'دلار/اونس',
      groups: [
        { key: 'grp_1431', dir: 1, note: 'معدنی‌ها؛ طلا و مس استخراج می‌کنند' },
        { key: 'grp_1451', dir: 1, note: 'فلزات اساسی' },
      ],
      story: 'انس طلا لنگر قیمت طلای داخلی و صندوق‌های طلاست. بالا رفتن انس، درآمد معدنی‌های طلا و ارزش موجودی شرکت‌های فلزی را بالا می‌برد و هم‌زمان جذابیت فلزات گران‌بها را بیشتر می‌کند.',
    },
    {
      id: 'brent', kind: 'commodity', key: 'glo_brent', icon: '🛢️', name: 'نفت برنت', unit: 'دلار/بشکه',
      groups: [
        { key: 'grp_1430', dir: 1, note: 'فرآورده‌های نفتی؛ پالایشگاه‌ها با قیمت جهانی محصول می‌فروشند' },
        { key: 'grp_1486', dir: 1, note: 'استخراج نفت و گاز' },
        { key: 'grp_1452', dir: 1, note: 'پتروشیمی؛ معمولاً هم‌جهت با نفت' },
        { key: 'grp_1440', dir: -1, note: 'حمل‌ونقل؛ سوخت گران‌تر' },
        { key: 'grp_1492', dir: -1, note: 'سیمان؛ انرژی و حمل‌ونقل بخش بزرگ هزینه است' },
        { key: 'grp_1473', dir: -1, note: 'کاشی و سرامیک؛ هزینه‌ی گاز و حمل' },
      ],
      story: 'قیمت نفت درآمد پالایشگاه‌ها و پتروشیمی‌ها را جابه‌جا می‌کند. نفت گران برای صنایع انرژی‌بر (سیمان، کاشی، حمل‌ونقل) هزینه‌ساز است و برای صادرات‌محورها (پتروشیمی و پالایش) معمولاً مطلوب.',
    },
    {
      id: 'natgas', kind: 'commodity', key: 'glo_natgas', icon: '🔥', name: 'گاز طبیعی', unit: 'دلار/MMBtu',
      groups: [
        { key: 'grp_1452', dir: 1, note: 'پتروشیمی؛ خوراک گازی و قیمت جهانی محصول' },
        { key: 'grp_1492', dir: -1, note: 'سیمان؛ سوخت کوره' },
        { key: 'grp_1473', dir: -1, note: 'کاشی و سرامیک؛ سوخت کوره' },
        { key: 'grp_1451', dir: -1, note: 'فولاد؛ مصرف انرژی بالا' },
      ],
      story: 'گاز سوخت و خوراک صنایع انرژی‌بر است. کمبود گاز در زمستان و قیمت بالاتر آن هزینه‌ی سیمان، کاشی و فولاد را بالا می‌برد، ولی درآمد پتروشیمی‌های خوراک‌گازی را بهبود می‌دهد.',
    },
    {
      id: 'corn', kind: 'commodity', key: 'glo_corn', icon: '🌽', name: 'ذرت', unit: 'سنت/بوشل',
      groups: [
        { key: 'grp_1433', dir: -1, note: 'محصولات غذایی؛ خوراک دام و طیور و روغن از ذرت و کنجاله درست می‌شود' },
        { key: 'grp_1455', dir: -1, note: 'زراعت؛ هزینه‌ی خوراک دام' },
      ],
      story: 'ذرت ماده‌ی اولیه‌ی خوراک دام و طیور و روغن است. وقتی قیمت جهانی ذرت پایین است (عرضه‌ی زیاد، محصول خوب در آمریکا و برزیل)، صنایع غذایی و دام و طیور هزینه‌ی کمتری می‌دهند و حاشیه‌ی سودشان معمولاً بهتر می‌شود. برعکس، اگر قیمت ذرت بالا برود، این صنایع تحت فشار قرار می‌گیرند.',
    },
    {
      id: 'wheat', kind: 'commodity', key: 'glo_wheat', icon: '🌾', name: 'گندم', unit: 'سنت/بوشل',
      groups: [
        { key: 'grp_1455', dir: 1, note: 'زراعت؛ کشت گندم و فروش با قیمت تضمینی/بازار' },
        { key: 'grp_1433', dir: -1, note: 'محصولات غذایی؛ آرد و ماکارونی و نان صنعتی' },
      ],
      story: 'گندم خوراک اصلی دهان مردم و صنعت آرد و ماکارونی است. قیمت جهانی بالاتر به نفع کشت‌کنندگان داخلی و به ضرر صنایع غذایی است. در ایران قیمت گندم تا حد زیادی دستوری است، پس این رابطه ضعیف‌تر از بازارهای آزاد است.',
    },
    {
      id: 'soybean', kind: 'commodity', key: 'glo_soybean', icon: '🫘', name: 'سویا', unit: 'سنت/بوشل',
      groups: [
        { key: 'grp_1433', dir: -1, note: 'محصولات غذایی و روغن نباتی' },
        { key: 'grp_1455', dir: -1, note: 'زراعت؛ خوراک دام' },
      ],
      story: 'سویا و کنجاله‌اش پایه‌ی روغن نباتی و خوراک دام‌اند. فراوانی و قیمت پایین‌تر سویا در جهان یعنی هزینه‌ی کمتر برای صنایع غذایی و دام و طیور.',
    },
    {
      id: 'soymeal', kind: 'commodity', key: 'glo_soymeal', icon: '🥣', name: 'کنجاله سویا', unit: 'سنت/بوشل',
      groups: [
        { key: 'grp_1433', dir: -1, note: 'خوراک دام و طیور' },
        { key: 'grp_1455', dir: -1, note: 'زراعت و دام' },
      ],
      story: 'کنجاله سویا مهم‌ترین خوراک پروتئینی دام و طیور است. هر تغییری در قیمت جهانی آن مستقیم روی حاشیه‌ی سود مرغ‌داران و دامداران و صنایع غذایی اثر می‌گذارد.',
    },
    {
      id: 'sugar', kind: 'commodity', key: 'glo_sugar', icon: '🍬', name: 'شکر', unit: 'سنت/پوند',
      groups: [
        { key: 'grp_1439', dir: 1, note: 'قند و شکر؛ فروشنده‌ی محصول' },
        { key: 'grp_1433', dir: -1, note: 'محصولات غذایی و نوشیدنی؛ شکر ماده‌ی اولیه' },
      ],
      story: 'شکر جهانی سقف قیمت داخلی و جذابیت تولید را تعیین می‌کند. قیمت بالاتر به نفع شرکت‌های قند و شکر و به ضرر صنایع غذایی و آشامیدنی است.',
    },
    {
      id: 'cotton', kind: 'commodity', key: 'glo_cotton', icon: '🧵', name: 'پنبه', unit: 'سنت/پوند',
      groups: [
        { key: 'grp_1478', dir: -1, note: 'منسوجات؛ پنبه ماده‌ی اولیه است' },
      ],
      story: 'پنبه ماده‌ی اولیه‌ی نساجی است. قیمت پایین‌تر جهانی پنبه برای نساجی‌ها خبر خوبی است و بالا رفتنش حاشیه‌ی سود را می‌فشارد.',
    },
    {
      id: 'usd', kind: 'macro', key: 'mac_usd', icon: '💵', name: 'دلار آزاد', unit: 'تومان', groups: [
        { key: 'grp_1451', dir: 1, note: 'صادرات‌محور؛ فروش با دلار' },
        { key: 'grp_1452', dir: 1, note: 'پتروشیمی صادراتی' },
        { key: 'grp_1430', dir: 1, note: 'فرآورده‌های نفتی' },
        { key: 'grp_1431', dir: 1, note: 'معدنی‌های صادراتی' },
        { key: 'grp_1438', dir: -1, note: 'خودرو؛ قطعات و مواد اولیه‌ی وارداتی' },
        { key: 'grp_1458', dir: -1, note: 'دارویی؛ مواد اولیه‌ی وارداتی' },
        { key: 'grp_1433', dir: -1, note: 'غذایی؛ مواد اولیه و بسته‌بندی وارداتی' },
        { key: 'grp_1467', dir: 1, note: 'املاک و مستغلات؛ دارایی ریالی' },
      ],
      story: 'دلار ستون بازار ایران است. رشد دلار درآمد صادرات‌محورها (فلزات، پتروشیمی، پالایش) و دارایی‌های ثابت مثل ملک را بالا می‌برد و برای صنایع واردات‌محور (خودرو، دارو، غذایی) هزینه‌ساز است.',
    },
    {
      id: 'dxy', kind: 'macro', key: 'glo_dxy', icon: '💱', name: 'شاخص دلار', unit: '',
      groups: [
        { key: 'grp_1431', dir: -1, note: 'کالا و فلزات گران‌بها؛ دلار قوی‌تر کالا را برای بقیه‌ی دنیا گران می‌کند' },
        { key: 'grp_1451', dir: -1, note: 'فلزات اساسی' },
      ],
      story: 'دلار جهانی قوی‌تر قیمت کالاها را برای خریداران غیرآمریکایی بالا می‌برد و تقاضا را کم می‌کند؛ معمولاً فشار بر فلزات و کالاها.',
    },
    {
      id: 'sp500', kind: 'macro', key: 'glo_sp500', icon: '🌐', name: 'S&P 500', unit: '',
      groups: [
        { key: 'grp_1452', dir: 1, note: 'پتروشیمی و کالاهای صادراتی؛ هم‌جهت با تقاضای جهانی' },
        { key: 'grp_1451', dir: 1, note: 'فلزات؛ هم‌جهت با چرخه‌ی اقتصاد جهان' },
      ],
      story: 'بازار سهام آمریکا معیار ریسک‌پذیری جهانی است. رشد آن با تقاضای کالا و صادرات ایران همراه است و نزول آن ریسک‌گریزی می‌آورد.',
    },
  ];

  /** وضعیت یک کالا/شاخص جهانی و رابطه‌اش با صنایع ایران */
  A.drivers = function (D) {
    if (!C) return [];
    C.init(D);
    const assets = D.assets || {};
    const out = [];
    for (const L of A.LINKS) {
      const a = assets[L.key]; if (!a || !a.m || a.m.length < 12) continue;
      const st = k => C.stat(L.key, k, a.t === 'glo' ? 'usd' : 'rial');
      const s6 = st('6m'), s12 = st('1y'), s3 = st('3m'), s1 = st('1m');
      const m = a.m.slice(-60).map(p => p[1]);
      const last = m[m.length - 1];
      let pct = null;
      if (m.length >= 12) { let below = 0; for (const v of m) if (v <= last) below++; pct = below / m.length; }
      const ret = s6.ret;
      let state, stateTone;
      const isCmd = L.kind === 'commodity';
      if (isCmd) {
        if (pct != null && pct >= 0.8 && (ret > 0.03 || (s12.ret || 0) > 0.15)) { state = 'قیمت نزدیک سقف ۵ ساله — نشانه‌ی کمبود عرضه / تقاضای قوی'; stateTone = 'tight'; }
        else if (pct != null && pct <= 0.25 && (ret < -0.03 || (s12.ret || 0) < -0.15)) { state = 'قیمت نزدیک کف ۵ ساله — نشانه‌ی فراوانی عرضه'; stateTone = 'glut'; }
        else if (ret > 0.08) { state = 'روند صعودی'; stateTone = 'up'; }
        else if (ret < -0.08) { state = 'روند نزولی'; stateTone = 'dn'; }
        else { state = 'متعادل در محدوده‌ی ۵ ساله'; stateTone = 'mid'; }
      } else {
        if (pct != null && pct >= 0.85) { state = 'نزدیک سقف ۵ ساله'; stateTone = 'tight'; }
        else if (pct != null && pct <= 0.2) { state = 'نزدیک کف ۵ ساله'; stateTone = 'glut'; }
        else if (ret > 0.08) { state = 'روند صعودی'; stateTone = 'up'; }
        else if (ret < -0.08) { state = 'روند نزولی'; stateTone = 'dn'; }
        else { state = 'متعادل'; stateTone = 'mid'; }
      }
      const groups = [];
      for (const g of L.groups) {
        const ga = assets[g.key]; if (!ga) continue;
        const gs = (r) => C.stat(g.key, r, 'rial');
        groups.push({
          key: g.key, name: ga.name.replace(/^شاخص /, ''), dir: g.dir, note: g.note,
          corr: C.corr(g.key, L.key, '3y') ?? C.corr(g.key, L.key, '1y'),
          r3: gs('3m').ret, r6: gs('6m').ret, r12: gs('1y').ret, partial: gs('1y').partial,
        });
      }
      groups.sort((x, y) => {
        const cs = Math.abs(x.corr || 0) * (x.dir === 1 ? 1 : 0.8), cy = Math.abs(y.corr || 0) * (y.dir === 1 ? 1 : 0.8);
        return cy - cs;
      });
      out.push({
        id: L.id, kind: L.kind, key: L.key, icon: L.icon, name: L.name, afname: a.name, unitLabel: a.unitLabel || '', isUsd: a.t === 'glo',
        price: last, pct5y: pct, state, stateTone,
        r1: s1.ret, r3: s3.ret, r6: s6.ret, r12: s12.ret, mdd: a.t === 'glo' ? s12.mdd : s12.mdd,
        startIso: s12.startIso, story: L.story, groups,
      });
    }
    return out;
  };

  A.ymOf = ymOf;
  A.isoOfYm = isoOfYm;
  A._internal = { indexOfAsset, rawFeatures, trainMLP, scoreMLP };
  root.MC_ANALYSIS = A;
  if (typeof module !== 'undefined' && module.exports) module.exports = A;
})(typeof window !== 'undefined' ? window : globalThis);
