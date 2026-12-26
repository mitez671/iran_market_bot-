#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""ساخت index_standalone.html از index.html + style.css + core.js + data.js + app.js + analysis.js + tabs.js + live.js
(همه‌چیز در یک فایل؛ برای باز کردن مستقیم روی گوشی بدون فایل‌های کنارش)

اجرا:  python3 make_standalone.py
"""
import os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
JS_FILES = ('core.js', 'data.js', 'app.js', 'analysis.js', 'tabs.js', 'live.js')

def read(name):
    with open(os.path.join(HERE, name), encoding='utf-8') as f:
        return f.read()

def main():
    html = read('index.html')
    css = read('style.css')
    js = ''.join('/* %s */\n%s\n' % (f, read(f)) for f in JS_FILES)
    for f in JS_FILES:
        if '</script' in read(f):
            sys.exit('خطا: در %s رشته‌ی </script وجود دارد' % f)
    out = html.replace('<link rel="stylesheet" href="style.css">', '<style>\n' + css + '\n</style>')
    tags = '\n'.join('<script src="%s"></script>' % f for f in JS_FILES)
    if tags not in out:
        sys.exit('خطا: تگ‌های script در index.html پیدا نشد')
    out = out.replace(tags, '<script>\n' + js + '\n</script>')
    if '<style>' not in out or 'href="style.css"' in out or 'src="app.js"' in out or 'src="live.js"' in out or '/* live.js */' not in out:
        sys.exit('خطا: جای‌گذاری درون‌خطی کامل نشد')
    dst = os.path.join(HERE, 'index_standalone.html')
    with open(dst, 'w', encoding='utf-8') as f:
        f.write(out)
    print('✓ %s — %.1f KB' % (dst, len(out.encode('utf-8')) / 1024))

if __name__ == '__main__':
    main()
