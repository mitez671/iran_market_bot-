#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""ساخت داده‌ی برنامه‌ی «مقایسه‌ی تاریخچه‌ی بازارها» (فایل data.js) بدون نیاز به سرور.

منابع (همه در زمان ساخت دانلود و داخل data.js ذخیره می‌شوند تا برنامه آفلاین کار کند):
  - bourseeye.com : سابقه‌ی روزانه‌ی نمادهای بورس/فرابورس (CSV تعدیل‌شده)، شاخص‌های صنایع و شاخص‌های اصلی (صفحه‌های HTML)،
                    سابقه‌ی دلار و یورو (CSV)
  - api.tgju.org : سابقه‌ی طلای ۱۸ عیار، سکه‌ی امامی، مثقال، تتر
  - query1.finance.yahoo.com : بازارهای جهانی (شاخص‌ها، کالاها، رمزارزها، انس، نفت، شاخص دلار)

اجرا:  python3 build_data.py        (خروجی: data.js در همین پوشه)
"""
import csv, gzip, html, io, json, os, re, sys, time, urllib.request, urllib.parse
from concurrent.futures import ThreadPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.environ.get('MC_CACHE', '/tmp/mc_cache')
OUT = os.path.join(HERE, 'data.js')
UA = 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/124 Safari/537.36'
os.makedirs(CACHE, exist_ok=True)

# ---------------------------------------------------------------- ابزار دانلود با کش
def cache_path(url, ext='txt'):
    import hashlib
    return os.path.join(CACHE, hashlib.sha1(url.encode()).hexdigest() + '.' + ext)

def fetch(url, timeout=45, tries=4, kind=None):
    cp = cache_path(url, 'html' if url.startswith('https://bourseeye.com') else 'dat')
    def bad(txt):
        # پاسخ HTML به‌جای CSV (مثلاً صفحه‌ی محدودیت یا خطا) نباید کش یا استفاده شود
        return kind == 'csv' and txt.lstrip()[:1] == '<'
    if os.path.exists(cp) and os.path.getsize(cp) > 0:
        txt = open(cp, 'rb').read().decode('utf-8', 'replace')
        if not bad(txt): return txt
        try: os.remove(cp)
        except OSError: pass
    ascii_url = urllib.parse.quote(url, safe=':/?&=%#,+@')
    last = None
    for i in range(tries):
        try:
            req = urllib.request.Request(ascii_url, headers={'User-Agent': UA, 'Accept': '*/*', 'Accept-Encoding': 'gzip'})
            with urllib.request.urlopen(req, timeout=timeout) as r:
                raw = r.read()
                if r.headers.get('Content-Encoding') == 'gzip':
                    raw = gzip.decompress(raw)
                txt = raw.decode('utf-8-sig', 'replace')
                if bad(txt):
                    raise RuntimeError('پاسخ HTML به‌جای CSV (محدودیت یا خطای سایت)')
                open(cp, 'wb').write(txt.encode('utf-8'))
                return txt
        except Exception as e:
            last = e
            time.sleep((3 if kind == 'csv' else 1.5) * (i + 1))
    raise RuntimeError(f'دانلود ناموفق {url}: {last}')

# ---------------------------------------------------------------- تبدیل تاریخ
def fa_digits(s):
    return str(s).translate(str.maketrans('۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩', '01234567890123456789'))

def num(s):
    if s is None: return None
    s = fa_digits(str(s)).replace(',', '').replace('٬', '').replace('٫', '.')
    m = re.search(r'-?\d+(?:\.\d+)?', s)
    return float(m.group(0)) if m else None

def jalali_to_gregorian(jy, jm, jd):
    jy += 1595
    days = -355668 + (365 * jy) + ((jy // 33) * 8) + (((jy % 33) + 3) // 4) + jd
    if jm < 7: days += (jm - 1) * 31
    else: days += ((jm - 7) * 30) + 186
    gy = 400 * (days // 146097); days %= 146097
    if days > 36524:
        days -= 1; gy += 100 * (days // 36524); days %= 36524
        if days >= 365: days += 1
    gy += 4 * (days // 1461); days %= 1461
    if days > 365:
        gy += (days - 1) // 365; days = (days - 1) % 365
    gd = days + 1
    leap = (gy % 4 == 0 and gy % 100 != 0) or (gy % 400 == 0)
    sal = [0, 31, 29 if leap else 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
    gm = 0
    while gm < 13 and gd > sal[gm]: gd -= sal[gm]; gm += 1
    return gy, gm, gd

def gregorian_to_jalali(gy, gm, gd):
    gdm = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334]
    gy2 = gy + 1 if gm > 2 else gy
    days = 355666 + (365 * gy) + ((gy2 + 3) // 4) - ((gy2 + 99) // 100) + ((gy2 + 399) // 400) + gd + gdm[gm - 1]
    jy = -1595 + (33 * (days // 12053)); days %= 12053
    jy += 4 * (days // 1461); days %= 1461
    if days > 365: jy += (days - 1) // 365; days = (days - 1) % 365
    if days < 186: jm = 1 + (days // 31); jd = 1 + (days % 31)
    else: jm = 7 + ((days - 186) // 30); jd = 1 + ((days - 186) % 30)
    return jy, jm, jd

def iso_to_jalali(iso):
    y, m, d = map(int, iso.split('-'))
    return gregorian_to_jalali(y, m, d)

MONTHS_FA = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند']
MONTHS_FA_IDX = {m: i + 1 for i, m in enumerate(MONTHS_FA)}

def jalali_month_iso(jy, jm):
    """اولین روز ماه شمسی به میلادی (برای مرتب‌سازی و هم‌ترازی)."""
    y, m, d = jalali_to_gregorian(jy, jm, 1)
    return f'{y:04d}-{m:02d}-{d:02d}'

def parse_fa_date(txt, default_year=None):
    """'۲۸ اسفند ۱۴۰۳' → '2025-03-18'"""
    t = fa_digits(txt).strip()
    m = re.match(r'(\d{1,2})\s+(\S+)\s+(\d{4})', t)
    if not m:
        if default_year and re.match(r'^\d{1,2}$', t):
            return None
        return None
    d, mon, y = int(m.group(1)), MONTHS_FA_IDX.get(m.group(2)), int(m.group(3))
    if not mon: return None
    gy, gm, gd = jalali_to_gregorian(y, mon, d)
    return f'{gy:04d}-{gm:02d}-{gd:02d}'

def rnd(v, sig=4):
    if v is None: return None
    if v == 0: return 0
    import math
    d = math.floor(math.log10(abs(v)))
    return round(v, max(0, sig - 1 - d)) if d < sig else round(v, -(d - sig + 1))

# ---------------------------------------------------------------- پارس جدول‌های HTML
def strip_tags(s): return html.unescape(re.sub(r'<[^>]+>', '', s)).strip()

def html_tables(h):
    out = []
    for tm in re.finditer(r'<table\b[\s\S]*?</table>', h):
        t = tm.group(0)
        cap = re.search(r'<caption[^>]*>([\s\S]*?)</caption>', t)
        cap = strip_tags(cap.group(1)) if cap else ''
        rows = []
        for rm in re.finditer(r'<tr\b[^>]*>([\s\S]*?)</tr>', t):
            cells = [re.sub(r'\s+', ' ', strip_tags(c)) for c in re.findall(r'<t[dh]\b[^>]*>([\s\S]*?)</t[dh]>', rm.group(1))]
            cells = [c for c in cells if c != '']
            if cells: rows.append(cells)
        out.append((cap, rows))
    return out

# ---------------------------------------------------------------- فهرست صنایع و نمادها
def parse_symbols_list(h):
    row_re = re.compile(r'<tr><th scope="row"><a href="(\d+)/([^"]+)">([^<]+)</a></th><td>([^<]*)</td><td data-b="([^"]+)">([^<]*)</td><td>([^<]*)</td><td>([^<]*)</td><td>(\d+)</td><td>([^<]*)</td>')
    ga = [(m.start(), m.group(1), m.group(2)) for m in re.finditer(r'<a[^>]*href="/indices/(\d+)/([^"]+)"[^>]*>([^<]+)</a>', h)]
    groups = []
    for i, (pos, gid, slug) in enumerate(ga):
        end = ga[i + 1][0] if i + 1 < len(ga) else len(h)
        seg = h[pos:end]
        m = re.search(r'<a[^>]*href="/indices/\d+/[^"]+"[^>]*>([^<]+)</a>', seg)
        name = re.sub(r'،(?=\S)', '، ', html.unescape(m.group(1)).strip()) if m else slug
        name = re.sub(r'\s+', ' ', name)
        syms = []
        for r in row_re.findall(seg):
            syms.append({'be_id': r[0], 'slug': r[1], 'sym': html.unescape(r[2]).strip(), 'name': html.unescape(r[3]).strip(),
                         'market': r[5], 'activity': html.unescape(r[6]).strip(), 'mcap': html.unescape(r[7]).strip(),
                         'ins': r[8], 'inst': html.unescape(r[9]).strip()})
        groups.append({'id': gid, 'slug': slug, 'name': name, 'syms': syms})
    return groups

def parse_indices_list(h):
    seen = {}
    for m in re.finditer(r'<a[^>]*href="/indices/(\d+)/([^"]+)"[^>]*>([^<]+)</a>', h):
        seen.setdefault(m.group(1), {'id': m.group(1), 'slug': m.group(2), 'name': html.unescape(m.group(3)).strip()})
    return seen

def mcap_toman(txt):
    """'۷٬۷۱۹ همت' → تومان؛ '۳۰۰ میلیون تومان' → تومان"""
    t = fa_digits(txt or '')
    v = num(t)
    if v is None: return None
    if 'همت' in t: return int(v * 1e12)
    if 'میلیارد' in t: return int(v * 1e9)
    if 'میلیون' in t: return int(v * 1e6)
    if 'هزار' in t: return int(v * 1e3)
    return int(v)

# ---------------------------------------------------------------- شاخص‌ها (صفحه‌های bourseeye)
def index_history(idx):
    """خروجی: {'m': [[iso, close], ...], 'd': [[iso, close], ...]} — ماهانه از ابتدا + روزانه‌ی اخیر"""
    base = f"https://bourseeye.com/indices/{idx['id']}/{idx['slug']}/history"
    try:
        main = fetch(base)
    except Exception:
        # نامک صفحه ممکن است عوض شده باشد؛ از فهرست شاخص‌ها امتحان کن
        alt = IDX_LIST.get(idx['id'])
        if not alt: raise
        base = f"https://bourseeye.com/indices/{idx['id']}/{alt}/history"
        main = fetch(base)
    yearly, months = [], {}
    for cap, rows in html_tables(main):
        if 'در هر سال' in cap:
            for r in rows[1:]:
                y = num(fa_digits(r[0]))
                if y and 1300 <= y <= 1500: yearly.append(int(y))
        elif 'در ماه‌های' in cap:
            for r in rows[1:]:
                add_index_month(months, r)
    if not yearly:
        # از خود صفحه‌ی سال‌ها پیدا کن
        yearly = [int(num(x)) for x in set(re.findall(r'year=(\d{4})', main)) if num(x)]
    daily = {}
    # صفحه‌ی سال‌های اخیر برای داده‌ی روزانه + صفحه‌ی هر سال برای داده‌ی ماهانه
    for y in sorted(set(yearly)):
        try:
            h = fetch(f'{base}?year={y}')
        except Exception as e:
            print('  ! سال', y, idx['name'], e, file=sys.stderr); continue
        for cap, rows in html_tables(h):
            if 'در ماه‌های' in cap:
                for r in rows[1:]: add_index_month(months, r)
            elif 'مقدار روزانه' in cap:
                for r in rows[1:]:
                    iso = parse_fa_date(r[0], y)
                    c = num(r[4]) if len(r) > 4 else None
                    if iso and c and c > 0: daily[iso] = c
    return finish_series(months, daily)

def add_index_month(months, r):
    # r = [ماه سال, آغاز, بیشترین, کمترین, پایانی, ...]
    if len(r) < 5: return
    m = re.match(r'(\S+)\s+(\d{4})', fa_digits(r[0]))
    if not m: return
    jm = MONTHS_FA_IDX.get(m.group(1)); jy = int(m.group(2))
    if not jm: return
    close = num(r[4])
    if close and close > 0:
        months[jalali_month_end_iso(jy, jm)] = close

def finish_series(monthly, daily, last_n=140):
    m = sorted(monthly.items())
    d = sorted(daily.items())[-last_n:]
    return {'m': [[k, rnd(v)] for k, v in m], 'd': [[k, rnd(v)] for k, v in d]}

def month_end_iso(ym):
    import calendar
    y, m = map(int, ym.split('-'))
    return f'{y:04d}-{m:02d}-{calendar.monthrange(y, m)[1]:02d}'

def jalali_month_end_iso(jy, jm):
    if jm <= 6: jd = 31
    elif jm <= 11: jd = 30
    else:
        g = jalali_to_gregorian(jy, 12, 30)
        jd = 30 if gregorian_to_jalali(*g) == (jy, 12, 30) else 29
    gy, gm, gd = jalali_to_gregorian(jy, jm, jd)
    return f'{gy:04d}-{gm:02d}-{gd:02d}'

# ---------------------------------------------------------------- نمادها (bourseeye)
def read_cached_csv(url):
    """اگر CSV کامل در کش باشد برمی‌گرداند؛ دانلود CSV نمادها الان نیاز به ورود دارد."""
    cp = cache_path(url, 'html')
    if os.path.exists(cp) and os.path.getsize(cp) > 0:
        txt = open(cp, 'rb').read().decode('utf-8', 'replace')
        if txt.lstrip()[:1] != '<': return txt
    return None

def parse_pct(txt):
    t = fa_digits(txt).split('تا')[0]
    t = t.replace('٪', '').replace('%', '').replace('٫', '.').replace('−', '-').replace('–', '-').replace(' ', '')
    m = re.match(r'[+-]?\d+(?:\.\d+)?', t)
    return float(m.group(0)) if m else None

def parse_monthly_returns(h):
    """جدول «بازده ماهانه» صفحه‌ی نماد → (سطح ماهانه‌ی مرکب، سطح و تاریخ ماه ناقص جاری)"""
    for tm in re.finditer(r'<table\b[\s\S]*?</table>', h):
        t = tm.group(0)
        cap = re.search(r'<caption[^>]*>([\s\S]*?)</caption>', t)
        if not cap or 'بازده ماهانه' not in strip_tags(cap.group(1)): continue
        rows = []
        for rm in re.finditer(r'<tr\b[^>]*>([\s\S]*?)</tr>', t):
            cells = [re.sub(r'\s+', ' ', strip_tags(c)).strip() for c in re.findall(r'<t[dh]\b[^>]*>([\s\S]*?)</t[dh]>', rm.group(1))]
            rows.append(cells)
        if not rows or 'سال' not in rows[0][0]: continue
        ys = []
        partial_ret = None
        for cells in rows[1:]:
            if not cells: continue
            ytxt = fa_digits(cells[0]).strip()
            if not re.match(r'^\d{4}$', ytxt): continue      # میانگین، سال‌های مثبت و...
            y = int(ytxt)
            if not (1300 <= y <= 1500): continue
            mon = cells[1:13]
            for mi, c in enumerate(mon):
                if not c or '—' in c: continue
                r = parse_pct(c)
                if r is None: continue
                if 'تا' in c:
                    partial_ret = r          # ماه ناقص جاری؛ بعد از همه‌ی ماه‌های کامل اعمال می‌شود
                    continue
                ys.append((y, mi + 1, r))
        ys.sort()
        months, level = {}, 1.0
        for y, jm, r in ys:
            level *= 1 + r / 100.0
            months[jalali_month_end_iso(y, jm)] = level
        partial_level = level * (1 + partial_ret / 100.0) if partial_ret is not None else None
        return months, partial_level
    return {}, None

def symbol_series(s, last_n=140):
    bid = s['be_id']
    txt = read_cached_csv(f'https://bourseeye.com/stocks/{bid}/download/history.csv')
    if txt:
        return symbol_from_csv(s, txt, last_n)
    # صفحه‌ی نماد: بازده‌های ماهانه‌ی ۵ سال اخیر (تعدیل‌شده) + معاملات ۳۰ روز اخیر
    h = fetch(f"https://bourseeye.com/stocks/{bid}/{s['slug']}")
    daily = {}
    for cap, trs in html_tables(h):
        if 'قیمت پایانی واقعی' not in cap: continue
        for tr in trs[1:]:
            if len(tr) < 2: continue
            iso = parse_fa_date(tr[0])
            p = num(tr[1])
            if iso and p and p > 0: daily[iso] = p / 10.0      # تومان
    months, partial_level = parse_monthly_returns(h)
    if not months and not daily:
        raise RuntimeError('داده‌ای در صفحه‌ی نماد نبود')
    last_daily = daily[max(daily)] if daily else None
    last_m = months[max(months)] if months else None
    if last_daily and last_m:
        base_level = partial_level if partial_level else last_m
        scale = last_daily / base_level if base_level else 1.0
    else:
        scale = 1.0
    monthly = {d: v * scale for d, v in months.items()}
    out = finish_series(monthly, daily, last_n)
    out['price'] = rnd(last_daily if last_daily is not None else (last_m * scale if last_m else None), 5)
    dates = sorted(set(monthly) | set(daily))
    out['last'] = (max(daily) if daily else max(monthly)) if dates else None
    out['from'] = min(dates) if dates else None
    return out

def symbol_from_csv(s, txt, last_n=140):
    bid = s['be_id']
    rd = csv.reader(io.StringIO(txt))
    head = next(rd, None)
    rows = {}
    for r in rd:
        if len(r) < 17: continue
        try:
            adj = float(r[16] or 0)
            raw = float(r[7] or 0)
        except ValueError:
            continue
        date = r[1].strip()
        if not re.match(r'^\d{4}-\d{2}-\d{2}$', date) or adj <= 0: continue
        rows[date] = (adj / 10.0, raw / 10.0)   # ریال → تومان
    last_csv = max(rows) if rows else ''
    # CSV عمومی چند هفته عقب‌تر است؛ ۳۰ روز آخر از جدول «قیمت پایانی واقعی» صفحه‌ی نماد می‌آید
    try:
        h = fetch(f"https://bourseeye.com/stocks/{bid}/{s['slug']}")
        for cap, trs in html_tables(h):
            if 'قیمت پایانی واقعی' not in cap: continue
            for tr in trs[1:]:
                if len(tr) < 2: continue
                iso = parse_fa_date(tr[0])
                p = num(tr[1])
                if iso and p and p > 0 and iso > last_csv:
                    rows[iso] = (p, p)
    except Exception as e:
        print('  ! روزهای اخیر', s['sym'], e, file=sys.stderr)
    ordered = sorted(rows.items())
    monthly, daily = {}, {}
    for date, (adj, raw) in ordered:
        monthly[date[:7]] = (date, adj)          # آخرین معامله‌ی هر ماه میلادی با تاریخ واقعی
        daily[date] = adj
    monthly = {d: v for d, v in monthly.values()}
    out = finish_series(monthly, daily, last_n)
    out['price'] = rnd(ordered[-1][1][1], 5) if ordered else None      # آخرین قیمت پایانی واقعی (تومان)
    out['last'] = ordered[-1][0] if ordered else None
    out['from'] = ordered[0][0] if ordered else None
    return out

# ---------------------------------------------------------------- tgju (طلا، سکه، مثقال، تتر)
TGJU_KEYS = {'gold18': 'geram18', 'coin': 'sekee', 'mesghal': 'mesghal', 'tether': 'crypto-tether-irr'}
IDX_LIST = {}
def tgju_rows(key, length=6000):
    """تاریخچه‌ی tgju → {تاریخ میلادی: قیمت به تومان}"""
    url = f'https://api.tgju.org/v1/market/indicator/summary-table-data/{key}?lang=fa&order_dir=desc&start=0&length={length}&convert_to_ad=1'
    d = json.loads(fetch(url))
    out = {}
    for r in d.get('data') or []:
        if not isinstance(r, list) or len(r) < 7: continue
        cells = [strip_tags(x) for x in r]
        iso = None
        for c in (cells[6], cells[7] if len(cells) > 7 else ''):
            m = re.match(r'^(\d{4})[/-](\d{1,2})[/-](\d{1,2})', fa_digits(c or ''))
            if m:
                iso = f'{int(m.group(1)):04d}-{int(m.group(2)):02d}-{int(m.group(3)):02d}'; break
        close = num(cells[3])
        if iso and close and close > 0: out[iso] = close / 10.0     # ریال → تومان
    return out

def dict_to_series(rows, last_n=140):
    monthly, daily = {}, {}
    for iso in sorted(rows):
        v = rows[iso]
        monthly[iso[:7]] = (iso, v)        # آخرین مقدار هر ماه با تاریخ واقعی
        daily[iso] = v
    monthly = {d: v for d, v in monthly.values()}
    return finish_series(monthly, daily, last_n)

def tgju_series(key, length=6000):
    return dict_to_series(tgju_rows(key, length))

# ---------------------------------------------------------------- bourseeye ارز (دلار، یورو) + روزهای اخیر tgju
def currency_series(cid, tgju_key=None):
    rows = {}
    # CSV ارز bourseeye هنوز قابل دانلود است؛ اگر نبود (ورود لازم شد) از tgju استفاده می‌شود
    txt = read_cached_csv(f'https://bourseeye.com/currencies/{cid}/download/history.csv')
    if txt is None:
        try: txt = fetch(f'https://bourseeye.com/currencies/{cid}/download/history.csv', kind='csv')
        except Exception as e: print('  ! CSV ارز', cid, e, file=sys.stderr)
    if txt:
        rd = csv.reader(io.StringIO(txt))
        next(rd, None)
        for r in rd:
            if len(r) < 7: continue
            date = r[1].strip()
            if not re.match(r'^\d{4}-\d{2}-\d{2}$', date): continue
            try: close = float(r[6] or 0) / 10.0
            except ValueError: continue
            if close > 0: rows[date] = close
    if tgju_key:
        try: rows.update(tgju_rows(tgju_key))   # tgju تا امروز به‌روز است؛ تاریخ‌های تکراری را به‌روز می‌کند
        except Exception as e: print('  ! tgju', tgju_key, e, file=sys.stderr)
    if not rows: raise RuntimeError('داده‌ی ارز نبود')
    return dict_to_series(rows)

# ---------------------------------------------------------------- Yahoo (بازار جهانی)
GLOBAL = [
    ('sp500', 'S&P 500', '^GSPC', 'index'), ('nasdaq', 'نزدک', '^IXIC', 'index'), ('dow', 'داو جونز', '^DJI', 'index'),
    ('dax', 'دکس آلمان', '^GDAXI', 'index'), ('ftse', 'فوتسی ۱۰۰', '^FTSE', 'index'), ('nikkei', 'نیککی ۲۲۵', '^N225', 'index'),
    ('hangseng', 'هنگ‌سنگ', '^HSI', 'index'), ('shanghai', 'شانگهای', '000001.SS', 'index'), ('kospi', 'کاسپی', '^KS11', 'index'),
    ('bovespa', 'بورس برزیل', '^BVSP', 'index'), ('stoxx', 'یورو استاکس ۵۰', '^STOXX50E', 'index'),
    ('gold_oz', 'انس طلا', 'GC=F', 'usd'), ('silver', 'نقره', 'SI=F', 'usd'),
    ('brent', 'نفت برنت', 'BZ=F', 'usd'), ('wti', 'نفت WTI', 'CL=F', 'usd'), ('copper', 'مس', 'HG=F', 'usd'),
    ('natgas', 'گاز طبیعی', 'NG=F', 'usd'), ('dxy', 'شاخص دلار', 'DX-Y.NYB', 'index'), ('btc', 'بیت‌کوین', 'BTC-USD', 'usd'),
    ('eth', 'اتریوم', 'ETH-USD', 'usd'), ('eurusd', 'یورو/دلار', 'EURUSD=X', 'usd'),
    # کالاهای کشاورزی و فلزی (برای تحلیل پیوند جهانی به صنایع ایران) — قیمت این قراردادها به سنت است
    ('corn', 'ذرت', 'ZC=F', 'index', ' سنت'), ('wheat', 'گندم', 'ZW=F', 'index', ' سنت'),
    ('soybean', 'سویا', 'ZS=F', 'index', ' سنت'), ('soymeal', 'کنجاله سویا', 'ZM=F', 'index', ' سنت'),
    ('sugar', 'شکر', 'SB=F', 'index', ' سنت'), ('coffee', 'قهوه', 'KC=F', 'index', ' سنت'),
    ('cocoa', 'کاکائو', 'CC=F', 'index', ' دلار/تن'), ('cotton', 'پنبه', 'CT=F', 'index', ' سنت'),
    ('aluminum', 'آلومینیوم', 'ALI=F', 'usd'), ('platinum', 'پلاتین', 'PL=F', 'usd'),
]
def curl_text(url, timeout=30):
    import subprocess
    yua = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36'
    p = subprocess.run(['curl', '-sS', '-m', str(timeout), '--compressed', '-H', 'User-Agent: ' + yua, '-H', 'Accept: application/json', url],
                       capture_output=True)
    if p.returncode != 0: raise RuntimeError(p.stderr.decode('utf-8', 'replace')[:200])
    return p.stdout.decode('utf-8', 'replace')

def yahoo(sym, rng, interval, tries=5):
    q = rng if rng.startswith('period1=') else f'range={rng}'
    url = f'https://query1.finance.yahoo.com/v8/finance/chart/{urllib.parse.quote(sym)}?{q}&interval={interval}'
    cp = cache_path(url, 'json')
    last = None
    for i in range(tries):
        try:
            fetched = False
            if os.path.exists(cp) and os.path.getsize(cp) > 0:
                txt = open(cp, encoding='utf-8').read()
            else:
                txt = curl_text(url, 30)
                json.loads(txt)
                open(cp, 'w', encoding='utf-8').write(txt)
                fetched = True
            d = json.loads(txt)
            if 'chart' not in d or d['chart'].get('error'):
                raise RuntimeError('پاسخ Yahoo: ' + json.dumps(d)[:120])
            r = d['chart']['result'][0]
            ts = r.get('timestamp') or []
            q = r['indicators']['quote'][0]
            adj = None
            if 'adjclose' in r['indicators']: adj = r['indicators']['adjclose'][0].get('adjclose')
            out = []
            for j, t in enumerate(ts):
                v = None
                if adj and adj[j] is not None: v = adj[j]
                elif q['close'][j] is not None: v = q['close'][j]
                if v is None: continue
                iso = time.strftime('%Y-%m-%d', time.gmtime(t))
                out.append([iso, v])
            if fetched: time.sleep(2.5)
            return out
        except Exception as e:
            last = e
            wait = 20 + 10 * i if ('429' in str(e) or 'Too Many' in str(e) or 'Expecting value' in str(e)) else 3 * (i + 1)
            time.sleep(wait)
    raise RuntimeError(str(last))

def global_series(sym):
    mon = yahoo(sym, f'period1=0&period2={int(time.time())}', '1mo')
    mm = {}
    for iso, v in mon: mm[iso[:7]] = v
    monthly = {month_end_iso(ym): v for ym, v in mm.items()}
    # ماه جاری ممکن است ناقص باشد؛ از داده‌ی روزانه آخرین مقدار را بگذار
    try:
        day = yahoo(sym, '6mo', '1d')
        daily = {}
        for iso, v in day: daily[iso] = v
        last_iso = max(daily)
        monthly[month_end_iso(last_iso[:7])] = daily[last_iso]
    except Exception as e:
        daily = {iso: v for iso, v in mon[-30:]}
        print('  ! روزانه', sym, e, file=sys.stderr)
    return finish_series(monthly, daily)

# ---------------------------------------------------------------- صندوق‌ها و اوراق (منابع عمومی)
FUND_CATS = [
    ('gold', 'طلا'), ('silver', 'نقره'), ('fixed-income', 'درآمد ثابت'), ('equity', 'سهامی'),
    ('leveraged', 'اهرمی'), ('mixed', 'مختلط'), ('sector', 'بخشی'), ('index', 'شاخصی'),
]
_FUND_COLS = {
    'قیمت': 'price', 'حباب': 'bubble', 'NAV ابطال': 'nav', 'دارایی ↓': 'assets',
    '۱ ماه': 'r1m', '۳ ماه': 'r3m', '۶ ماه': 'r6m', '۱ سال': 'r1y', 'از ابتدای سال': 'rytd',
    'سود سالانه‌شده ۳۰ روز': 'y30', 'سود سالانه‌شده ۹۰ روز': 'y90',
    'نوسان ۱ سال': 'vol', 'بتا': 'beta', 'بیشترین افت ۱ سال': 'maxdd', 'ورود پول ۳۰ روز': 'inflow',
    'صنعت هدف': 'target', 'شاخص مبنا': 'target', 'مدیر': 'mgr', 'نوع': 'trade',
}

def _plain(x):
    return html.unescape(re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', x))).strip()

def html_tables(h):
    out = []
    for m in re.finditer(r'<table[^>]*>', h):
        seg = h[m.start():]
        e = seg.find('</table>')
        if e >= 0: seg = seg[:e]
        head, _, body = seg.partition('</thead>')
        ths = [html.unescape(re.sub(r'<[^>]+>', '', x)).strip() for x in re.findall(r'<th[^>]*>(.*?)</th>', head, re.S)]
        rows = []
        for r in re.findall(r'<tr[^>]*>(.*?)</tr>', body, re.S):
            cells = [_plain(c) for c in re.findall(r'<t[hd][^>]*>(.*?)</t[hd]>', r, re.S)]
            if cells: rows.append(cells)
        out.append((ths, rows))
    return out

def pct_in(txt):
    """'کاهش −۱٫۳۹٪' → -1.39 ؛ 'بدون تغییر ۰٫۰۰٪' → 0.0"""
    if not txt: return None
    m = re.search(r'([+\-−]?)\s*(\d[\d\u066b\u066c,.]*)\s*٪', fa_digits(txt))
    if not m: return None
    v = num(m.group(2))
    if v is None: return None
    neg = m.group(1) in ('-', '−') or 'کاهش' in txt
    return -v if neg else v

def toman_trillion(txt):
    """مقدار بر حسب همت (تریلیون تومان): '۳۵۳ همت' → 353 ؛ '۸۲۱ میلیارد تومان' → 0.821"""
    if not txt: return None
    v = num(txt)
    if v is None: return None
    if 'هزار میلیارد' in txt: return v
    if 'میلیارد' in txt: return v / 1000.0
    return v

def value_bn(txt):
    """ارزش معاملات به میلیارد: '۱۲۸٫۴۷۷ میلیارد' → 128.477 ؛ '۹۷٫۷ هزار میلیارد' → 97700 ؛ '۴۷۷ میلیون' → 0.477"""
    if not txt: return None
    v = num(txt)
    if v is None: return None
    if 'هزار میلیارد' in txt: return v * 1000.0
    if 'میلیارد' in txt: return v
    if 'میلیون' in txt: return v / 1000.0
    return v

def signed_txt(txt):
    """'−۲ همت' → -2 ؛ '+ ۱٫۵ همت' → 1.5 ؛ '−۷۸۵ میلیارد تومان' → -0.785"""
    if not txt: return None
    v = toman_trillion(txt)
    if v is None: return None
    return -v if ('-' in txt or '−' in txt) else v

def fetch_funds():
    """صندوق‌های سرمایه‌گذاری از صفحه‌های عمومی bourseeye (۸ دسته)."""
    def one(cat):
        cid, label = cat
        h = fetch('https://bourseeye.com/funds/' + cid)
        ts = html_tables(h)
        if not ts: return []
        ths, rows = ts[0]
        cols = {i: _FUND_COLS.get(t) for i, t in enumerate(ths)}
        out = []
        for r in rows:
            if len(r) < 2 or not r[0]: continue
            f = {'name': r[0], 'cat': cid, 'type': label}
            for i, c in enumerate(r):
                key = cols.get(i)
                if not key: continue
                if key == 'price':
                    f['price'] = num(c); f['chg'] = pct_in(c)
                elif key == 'bubble':
                    f['bubble'] = pct_in(c)
                elif key == 'assets':
                    f['assets'] = toman_trillion(c)
                elif key == 'inflow':
                    f['inflow'] = signed_txt(c)
                elif key in ('r1m', 'r3m', 'r6m', 'r1y', 'rytd', 'maxdd'):
                    f[key] = pct_in(c)
                elif key in ('y30', 'y90', 'vol'):
                    f[key] = pct_in(c)
                elif key == 'beta':
                    f[key] = num(c)
                elif key in ('target', 'mgr', 'trade'):
                    if c and c != '-' and c != '—': f[key] = c
                elif key == 'nav':
                    f[key] = num(c)
            if f.get('nav') is None and f.get('price') is None and f.get('assets') is None: continue
            out.append(f)
        return out
    merged = {}
    order = []
    with ThreadPoolExecutor(4) as ex:
        for lst in ex.map(one, FUND_CATS):
            for f in lst:
                k = f['name']
                if k not in merged:
                    merged[k] = f; order.append(k)
                else:
                    old = merged[k]
                    for kk, vv in f.items():
                        if old.get(kk) is None and vv is not None: old[kk] = vv
                    if len(f) > len(old): old.update({kk: vv for kk, vv in f.items() if vv is not None})
    items = [merged[k] for k in order]
    items.sort(key=lambda x: -(x.get('assets') or 0))
    return {'built': time.strftime('%Y-%m-%d %H:%M'), 'items': items}

def bond_cat(sym, name):
    s = (sym or '').replace(' ', ''); n = name or ''
    if s.startswith('اخزا') or ('اسناد' in n and 'خزانه' in n): return 'اخزا'
    if s.startswith('گام') or 'گام' in n or 'اعتبار مولد' in n: return 'گام'
    if any(k in n for k in ('مرابحه', 'اجاره', 'منفعت', 'مشارکت', 'صکوک', 'سلف', 'استصناع', 'رهنی', 'خرید دین', 'مضاربه', 'جعاله', 'مزارعه', 'مساقات')): return 'صکوک'
    return 'سایر'

def fetch_bonds():
    """اوراق بدهی (اخزا، گام، صکوک) از جدول عمومی شاخص‌بان."""
    h = fetch('https://www.shakhesban.com/markets/bond')
    rows = None
    for ths, rr in reversed(html_tables(h)):
        good = [r for r in rr if len(r) >= 19 and r[0] and r[0] != 'نماد' and num(r[4]) is not None]
        if len(good) >= 3:
            rows = good; break
    if not rows: raise RuntimeError('جدول اوراق پیدا نشد')
    def jm(s):
        m = re.match(r'^(\d{4})/(\d{1,2})/(\d{1,2})', fa_digits(s or ''))
        if not m: return None
        gy, gm, gd = jalali_to_gregorian(int(m.group(1)), int(m.group(2)), int(m.group(3)))
        import datetime
        return datetime.date(gy, gm, gd)
    items = []
    as_of = ''
    for r in rows:
        sym, name = r[0], r[1]
        b = {
            'sym': sym, 'name': name, 'cat': bond_cat(sym, name), 'market': r[3],
            'last': num(r[4]), 'chg': num(r[6]), 'close': num(r[7]), 'close_chg': num(r[9]),
            'date': r[10], 'trades': num(r[11]), 'vol': num(r[12]),
            'val': value_bn(r[13]) if len(r) > 13 else None,
            'avg': num(r[14]), 'yesterday': num(r[15]), 'first': num(r[16]),
            'ytm': num(r[17]), 'mat': r[18],
            'pay': r[19] if len(r) > 19 and r[19] not in ('', '-') else '',
        }
        # روز تا سررسید از تاریخ معامله
        try:
            d1 = jm(r[10]); d2 = jm(r[18])
            if d1 and d2: b['days'] = (d2 - d1).days
        except Exception:
            pass
        if len(r) > 21:
            b['min'] = num(r[20]); b['max'] = num(r[21])
        if r[10] and r[10] > as_of: as_of = r[10]
        if b['last'] is None and b['close'] is None: continue
        items.append(b)
    items.sort(key=lambda x: (-(x.get('ytm') or -999), -(x.get('val') or 0)))
    return {'as_of': as_of, 'built': time.strftime('%Y-%m-%d %H:%M'), 'items': items}

# ---------------------------------------------------------------- ساخت کلی
def main():
    t0 = time.time()
    print('۱) فهرست صنایع و نمادها...')
    sym_html = fetch('https://bourseeye.com/stocks/symbols')
    idx_html = fetch('https://bourseeye.com/indices')
    groups = parse_symbols_list(sym_html)
    idx_list = parse_indices_list(idx_html)
    IDX_LIST.clear(); IDX_LIST.update({k: v['slug'] for k, v in idx_list.items()})
    print(f'   {len(groups)} صنعت، {sum(len(g["syms"]) for g in groups)} ردیف نماد')

    # یکتا کردن نمادها بر اساس شناسه‌ی bourseeye
    uniq = {}
    for g in groups:
        for s in g['syms']:
            if s['be_id'] not in uniq: uniq[s['be_id']] = s
    print(f'   {len(uniq)} نماد یکتا')
    # تکراری‌های هم‌نام (تغییر نماد): فقط اولی (بزرگ‌ترین ارزش بازار در فهرست اولیه) می‌ماند
    by_sym = {}
    for bid, s in uniq.items():
        if s['sym'] not in by_sym: by_sym[s['sym']] = bid

    # شاخص‌های صنعت (۴۵) + شاخص‌های اصلی
    COMPOSITES = ['1450', '1488', '1464', '1456', '1470', '1484', '1493']
    idx_meta = {}
    jobs = []
    for g in groups:
        idx_meta[g['id']] = {'id': g['id'], 'slug': g['slug'], 'name': g['name'], 'kind': 'industry'}
        jobs.append(idx_meta[g['id']])
    for cid in COMPOSITES:
        if cid in idx_list:
            idx_meta[cid] = {'id': cid, 'slug': idx_list[cid]['slug'], 'name': idx_list[cid]['name'], 'kind': 'main'}
            jobs.append(idx_meta[cid])
    print(f'۲) سابقه‌ی {len(jobs)} شاخص (ماهانه از ۱۳۸۷ + روزانه‌ی اخیر)...')
    idx_data = {}
    def do_idx(ix):
        try:
            idx_data[ix['id']] = index_history(ix)
            if len(idx_data) % 5 == 0: print(f'   شاخص {len(idx_data)}/{len(jobs)}', flush=True)
        except Exception as e:
            print('  ! شاخص', ix['id'], ix['name'], e, file=sys.stderr)
    with ThreadPoolExecutor(8) as ex: list(ex.map(do_idx, jobs))
    print(f'۳) دانلود CSV {len(uniq)} نماد...')
    sym_data = {}
    def do_sym(bid):
        try:
            sym_data[bid] = symbol_series(uniq[bid])
            n = len(sym_data)
            if n % 25 == 0: print(f'   نماد {n}/{len(uniq)}', flush=True)
        except Exception as e:
            print('  ! نماد', bid, uniq[bid]['sym'], e, file=sys.stderr)
    with ThreadPoolExecutor(4) as ex: list(ex.map(do_sym, list(uniq.keys())))

    print('۴) طلا، سکه، مثقال، تتر (tgju) و دلار و یورو (bourseeye)...')
    macro = {}
    def add_macro(name, fn):
        try: macro[name] = fn(); print('   ✓', name)
        except Exception as e: print('  !', name, e, file=sys.stderr)
    with ThreadPoolExecutor(4) as ex:
        fs = [ex.submit(add_macro, k, (lambda kk: lambda: tgju_series(kk))(v)) for k, v in TGJU_KEYS.items()]
        fs += [               ex.submit(add_macro, 'usd', lambda: currency_series('1502', 'price_dollar_rl')),
               ex.submit(add_macro, 'eur', lambda: currency_series('1499', 'price_eur'))]
        for f in fs: f.result()

    print('۵) بازار جهانی (Yahoo)...')
    glob = {}
    for row in GLOBAL:
        name, label, sym, unit = row[:4]
        try:
            glob[name] = global_series(sym); glob[name]['label'] = label; glob[name]['unit'] = unit
            if len(row) > 4: glob[name]['unitLabel'] = row[4]
            print('   ✓', name, len(glob[name]['m']), 'ماه', flush=True)
        except Exception as e:
            print('  !', name, sym, e, file=sys.stderr)

    print('۵.۵) صندوق‌ها (bourseeye) و اوراق (شاخص‌بان)...')
    funds = None; bonds = None
    try: funds = fetch_funds(); print(f"   ✓ صندوق‌ها: {len(funds['items'])} صندوق")
    except Exception as e: print('  ! صندوق‌ها', e, file=sys.stderr)
    try: bonds = fetch_bonds(); print(f"   ✓ اوراق: {len(bonds['items'])} ورقه")
    except Exception as e: print('  ! اوراق', e, file=sys.stderr)

    # ---------------------------------------------------------------- بسته‌بندی خروجی
    print('۶) ساخت data.js...')
    assets = {}
    out_groups = []
    for g in groups:
        gid = 'grp_' + g['id']
        out_groups.append({'id': gid, 'name': g['name'], 'idx': 'idx_' + g['id'],
                           'syms': [s['sym'] for s in g['syms'] if by_sym.get(s['sym']) in sym_data]})
        if g['id'] in idx_data:
            assets[gid] = {'t': 'grp', 'name': g['name'], 'idx': 'idx_' + g['id'], **idx_data[g['id']]}
    for cid, ix in idx_meta.items():
        if cid in idx_data:
            name = ix['name']
            assets['idx_' + cid] = {'t': 'idx', 'name': name, **idx_data[cid]}
    for bid, s in uniq.items():
        if bid not in sym_data: continue
        grp = next((g for g in groups if any(x['be_id'] == bid for x in g['syms'])), None)
        d = sym_data[bid]
        assets['sym_' + s['sym']] = {'t': 'sym', 'sym': s['sym'], 'name': s['name'], 'grp': 'grp_' + grp['id'] if grp else '',
                                     'market': s['market'], 'mcap': mcap_toman(s['mcap']), 'ins': s['ins'],
                                     'price': d.get('price'), 'from': d.get('from'), 'm': d['m'], 'd': d['d']}
    for k, v in macro.items():
        assets['mac_' + k] = {'t': 'mac', 'name': {'usd': 'دلار آمریکا', 'eur': 'یورو', 'gold18': 'طلای ۱۸ عیار (گرم)', 'coin': 'سکه امامی',
                                                   'mesghal': 'مثقال طلا', 'tether': 'تتر'}.get(k, k), **v}
    for k, v in glob.items():
        assets['glo_' + k] = {'t': 'glo', 'name': v.get('label', k), 'unit': v.get('unit', 'usd'), **({'unitLabel': v['unitLabel']} if v.get('unitLabel') else {}), **{kk: v[kk] for kk in ('m', 'd')}}

    # تاریخ آخرین داده
    def last_date(a):
        xs = [p[0] for p in (a.get('d') or [])] or [p[0] for p in (a.get('m') or [])]
        return max(xs) if xs else ''
    as_of = max((last_date(a) for k, a in assets.items() if k.startswith(('sym_', 'grp_', 'idx_'))), default='')
    data = {'meta': {'built': time.strftime('%Y-%m-%d %H:%M'), 'as_of': as_of, 'source': 'bourseeye.com، tgju.org، shakhesban.com، Yahoo Finance'},
            'groups': out_groups, 'assets': assets}
    if funds: data['funds'] = funds
    if bonds: data['bonds'] = bonds
    js = 'window.MC_DATA = ' + json.dumps(data, ensure_ascii=False, separators=(',', ':')) + ';\n'
    open(OUT, 'w', encoding='utf-8').write(js)
    print(f'   ✓ {OUT} — {len(js)/1e6:.2f} MB — {len(assets)} دارایی — آخرین داده: {as_of} — {time.time()-t0:.0f} ثانیه')

if __name__ == '__main__':
    main()
