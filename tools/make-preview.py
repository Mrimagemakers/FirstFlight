# Builds preview/: a test copy of the new home page and game that runs from the main site's shared files.
# Only the pages, scripts and styles that changed are copied; images, models, textures and three.js are
# loaded from the live site (a <base href="../"> plus window.FF_ROOT). Delete preview/ when going live.
import os, re, shutil
OUT = 'preview'
if os.path.isdir(OUT): shutil.rmtree(OUT)
os.makedirs(OUT)
for f in ['hub.js', 'hub.css', 'hub-data.js']: shutil.copy(f, os.path.join(OUT, f))
for root, dirs, files in os.walk('xr'):
    dirs[:] = [d for d in dirs if d != 'assets']
    for f in files:
        if f.endswith(('.js', '.css', '.wasm')) or ('tex-hd' in root and f.endswith(('.jpg', '.glb'))):
            dst = os.path.join(OUT, root, f); os.makedirs(os.path.dirname(dst), exist_ok=True); shutil.copy(os.path.join(root, f), dst)
BANNER = '<div style="position:fixed;z-index:9999;left:50%;bottom:10px;transform:translateX(-50%);background:#c5a36a;color:#14212b;font:600 12px system-ui;padding:6px 12px;border-radius:99px;pointer-events:none;opacity:.92">PREVIEW · not live yet</div>'
s = open('index.html').read()
s = s.replace('<head><meta charset="utf-8">', '<head><meta charset="utf-8"><base href="../"><script>window.FF_LAB="preview/lab.html"</script>', 1)
for f in ['hub.css', 'hub.js', 'hub-data.js']: s = s.replace(f'"{f}"', f'"preview/{f}"')
s = re.sub(r"<script>if \('serviceWorker'.*?</script>", '', s)
s = s.replace('</body>', BANNER + '</body>')
open(os.path.join(OUT, 'index.html'), 'w').write(s)
s = open('lab.html').read()
s = s.replace('<meta charset="utf-8">', '<meta charset="utf-8">\n<base href="../">\n<script>window.FF_ROOT = new URL(".", document.baseURI).href</script>', 1)
s = s.replace('href="xr/lab.css"', 'href="preview/xr/lab.css"').replace('src="xr/main.js"', 'src="preview/xr/main.js"')
s = re.sub(r"<script>if \('serviceWorker'.*?</script>", '', s)
s = s.replace('href="index.html"', 'href="preview/index.html"')
s = s.replace('</body>', BANNER + '</body>')
open(os.path.join(OUT, 'lab.html'), 'w').write(s)
# the in-game "Careers hub" links should come back to the preview home page
p = os.path.join(OUT, 'xr', 'shell.js'); t = open(p).read().replace('href="index.html"', 'href="preview/index.html"'); open(p, 'w').write(t)
print('preview built:', sum(len(f) for _, _, f in os.walk(OUT)), 'files')
