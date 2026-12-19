#!/usr/bin/env python3
"""Build SI's UI three ways:
   prototype/index.html  one self-contained page (styles, scripts and a folder snapshot inlined) for the artifact
   app/ui/               the same files for the Electron app, which reads the real disk instead of a snapshot
   phone/assets/ui/      the app's page for the phone app, which reaches the computer's SI over SSH (phone/)
   The app also gets app/starter/, the starter pack SI offers on its first look (starter/)."""
import json, os, re, shutil, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
UI = os.path.join(ROOT, 'ui')
def read(p): return open(os.path.join(UI, p), encoding='utf-8').read()
def artifact():
    # the preview's sample sessions (ui/data.js) are made from a real home folder, so they aren't in the public repository
    if not os.path.exists(os.path.join(UI, 'data.js')): print('artifact skipped: ui/data.js is not here'); return
    h = read('index.html')
    h = re.sub(r'<!--APP-->.*?<!--/APP-->\n?', '', h, flags=re.S).replace('<!--DEMO-->', '').replace('<!--/DEMO-->', '')
    h = h.replace('<link rel="stylesheet" href="style.css">', '<style>\n' + read('style.css') + '</style>')
    h = h.replace('<link rel="stylesheet" href="auto.css">', '<style>\n' + read('auto.css') + '</style>')
    snap = os.path.join(ROOT, 'build', 'snapshot.json')
    data = json.dumps(json.load(open(snap, encoding='utf-8')), separators=(',', ':'), ensure_ascii=False) if os.path.exists(snap) else '[]'
    # the snapshot is a real file tree: keep the builder's login name out of a page that gets published
    import getpass; me = getpass.getuser()
    if len(me) > 2: data = re.sub(re.escape(me), 'me', data, flags=re.I)
    h = h.replace('<!--SNAP-->', '<script>const SNAP=' + data.replace('</', '<\\/') + ';</script>')
    for js in re.findall(r'<script src="([\w./-]+\.js)"></script>', h):
        code = read(js)
        assert '</script' not in code, js
        h = h.replace(f'<script src="{js}"></script>', '<script>\n' + code + '</script>')
    # the mascot is an ES module; the preview loads three.js from jsDelivr instead of the vendored copy
    m = read('mascot.js').replace("'./vendor/three.module.min.js'", "'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.min.js'")
    assert '</script' not in m and 'cdn.jsdelivr' in m
    h = h.replace('<script type="module" src="mascot.js"></script>', '<script type="module">\n' + m + '</script>')
    p = read('paint.js'); assert '</script' not in p
    h = h.replace('<script type="module" src="paint.js"></script>', '<script type="module">\n' + p + '</script>')
    out = os.path.join(ROOT, 'prototype', 'index.html')
    os.makedirs(os.path.dirname(out), exist_ok=True)
    open(out, 'w', encoding='utf-8').write(h)
    print('artifact', out, len(h.encode()) // 1024, 'KiB')
def app():
    dst = os.path.join(ROOT, 'app', 'ui')
    os.makedirs(dst, exist_ok=True)
    if os.path.exists(os.path.join(dst, 'data.js')): os.remove(os.path.join(dst, 'data.js'))
    os.makedirs(os.path.join(dst, 'vendor'), exist_ok=True)
    for f in os.listdir(os.path.join(UI, 'vendor')):
        shutil.copy(os.path.join(UI, 'vendor', f), os.path.join(dst, 'vendor', f))
    for f in ('index.html', 'buddy.html', 'spot.html', 'spot.js', 'shade.html', 'shade.js', 'style.css', 'pace.js', 'motion.js', 'mascot.js', 'paint.js', 'icons.js', 'base.js', 'fm.js', 'mention.js', 'auto.js', 'auto.css', 'ai.js', 'setup.js', 'web.js', 'pend.js', 'ask.js', 'app.js'):
        h = read(f)
        if f == 'index.html':
            h = re.sub(r'<!--DEMO-->.*?<!--/DEMO-->\n?', '', h)
            h = h.replace('<!--SNAP-->\n', '').replace('<!--APP-->', '').replace('<!--/APP-->', '')
            h = re.sub(r'<link rel="preconnect"[^>]*>\n', '', h)
            h = re.sub(r'<link rel="stylesheet" href="https://fonts.googleapis.com[^>]*>', '<link rel="stylesheet" href="vendor/fonts.css">', h)
            h = h.replace('<meta charset="utf-8">', '<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="default-src \'self\'; script-src \'self\'; style-src \'self\' \'unsafe-inline\'; img-src \'self\' file: blob: data:; font-src \'self\'; connect-src \'self\'">')
        open(os.path.join(dst, f), 'w', encoding='utf-8').write(h)
    os.makedirs(os.path.join(dst, 'vendor'), exist_ok=True)
    open(os.path.join(dst, 'vendor', 'fonts.css'), 'w').write(
        "@font-face{font-family:Figtree;src:url(Figtree-Variable.woff2) format('woff2');font-weight:300 900;font-display:swap}\n"
        "@font-face{font-family:'JetBrains Mono';src:url(JetBrainsMono-Variable.woff2) format('woff2');font-weight:100 800;font-display:swap}\n")
    # the starter pack, as the installed app has it (/usr/lib/si/starter)
    st = os.path.join(ROOT, 'app', 'starter')
    if os.path.isdir(st): shutil.rmtree(st)
    src = os.path.join(ROOT, 'starter')
    shutil.copytree(src, st, ignore=lambda d, names: [n for n in names if n in ('__pycache__', '.pytest_cache') or n.endswith('.pyc') or (d == src and n == 'README.md')])
    print('app ui', dst)
def phone():
    """The app's page as the phone shows it: html.phone, the sidebar always a drawer (the narrow layout at any width),
    and phone/page/bridge.js first, which runs the window's own preload.js over the phone's line to the computer and
    then loads the rest of the scripts in their order."""
    src, dst = os.path.join(ROOT, 'app', 'ui'), os.path.join(ROOT, 'phone', 'assets', 'ui')
    if os.path.isdir(dst): shutil.rmtree(dst)
    shutil.copytree(src, dst, ignore=shutil.ignore_patterns('buddy.html', 'spot.html', 'spot.js', 'shade.html', 'shade.js'))
    h = open(os.path.join(dst, 'index.html'), encoding='utf-8').read()
    h = h.replace('<html lang="en">', '<html lang="en" class="phone">', 1)
    load = []
    def take(m):
        load.append(('m:' if m.group(1) else '') + m.group(2)); return ''
    h = re.sub(r'<script( type="module")? src="([\w./-]+\.js)"></script>\n?', take, h)
    assert load and load[-1].startswith('m:') and 'app.js' in load, load
    h = h.replace('</body>', f'<script src="bridge.js" data-load="{" ".join(load)}"></script>\n</body>')
    open(os.path.join(dst, 'index.html'), 'w', encoding='utf-8').write(h)
    css = open(os.path.join(dst, 'style.css'), encoding='utf-8').read()
    n = css.count('(max-width:760px)'); assert n >= 2 and css.count('(min-width:761px)') == 1
    css = css.replace('(max-width:760px)', '(min-width:0px)').replace('(min-width:761px)', '(max-width:0px)')
    open(os.path.join(dst, 'style.css'), 'w', encoding='utf-8').write(css)
    pre = open(os.path.join(ROOT, 'app', 'preload.js'), encoding='utf-8').read()
    open(os.path.join(dst, 'preload.js'), 'w', encoding='utf-8').write('window.__siPreload = function (require) {\n' + pre + '\n};\n')
    shutil.copy(os.path.join(ROOT, 'phone', 'page', 'bridge.js'), os.path.join(dst, 'bridge.js'))
    shutil.copy(os.path.join(ROOT, 'packaging', 'si.svg'), os.path.join(dst, 'si.svg'))
    print('phone ui', dst, len(load), 'scripts')
if __name__ == '__main__':
    which = sys.argv[1:] or ['artifact', 'app']
    if 'artifact' in which: artifact()
    if 'app' in which or 'phone' in which: app()
    if 'phone' in which: phone()
