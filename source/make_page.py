# Folds the page, its code, data, picture and typefaces into one file: ../index.html. Run from this folder: python3 make_page.py
import base64, os, re, json
os.chdir(os.path.dirname(os.path.abspath(__file__)))
b64 = lambda p: base64.b64encode(open(p, 'rb').read()).decode()
def face(name, p, w): return "@font-face{font-family:'%s';font-style:normal;font-weight:%s;font-display:block;src:url(data:font/woff2;base64,%s) format('woff2')}" % (name, w, b64('fonts/' + p))
def sub(s, a, b):
    assert s.count(a) == 1, a[:70]
    return s.replace(a, b)
def fonts(s, css):
    s, n = re.subn(r'<link rel="stylesheet" href="https://fonts\.googleapis[^>]*>', lambda m: '<style>' + css + '</style>', s)
    assert n == 1
    return s
js = lambda t: t.replace('</script', '<\\/script')
data = lambda i, text: f'<script type="application/json" id="{i}">' + text.replace('</', '<\\/') + '</script>'
def finish(s, name):
    s = sub(s, '<!DOCTYPE html>\n', f'<!DOCTYPE html>\n<!-- {name} | v1 | 12_24_2026 | self-contained copy, works offline -->\n')
    open('../index.html', 'w').write(s)
    print('wrote ../index.html', round(len(s) / 1e6, 2), 'MB')

s = fonts(open('site/index.html').read(), face('Jost', 'jost-latin-wght-normal.woff2', '100 900') + face('Newsreader', 'newsreader-latin-opsz-normal.woff2', '200 800'))
s = sub(s, 'url(still.jpg)', 'url(data:image/jpeg;base64,' + b64('site/still.jpg') + ')')
# one family tree per lens becomes one block per world
trees = {}
for f in sorted(os.listdir('site/lines')): trees.setdefault(f[:2], {})[f[:-5]] = json.load(open('site/lines/' + f))
p = open('site/page.js').read()
p = sub(p, "(await (await fetch('lines/' + key + '.json')).json())", "(await ancestors(key.slice(0, 2)))[key]")
p = sub(p, "async function load(key, jump) {", "const kept = {}, ancestors = w => kept[w] || (kept[w] = Promise.resolve(JSON.parse(document.getElementById('d-' + w).textContent)));\nasync function load(key, jump) {")
p = sub(p, "await (await fetch('data.json')).json()", "JSON.parse(document.getElementById('d-data').textContent)")
blocks = data('d-data', open('site/data.json').read()) + ''.join(data('d-' + w, json.dumps(trees[w], separators=(',', ':'))) for w in ('i3', 'i4', 'i6', 'f6'))
s = sub(s, '<script src="optics.js"></script><script src="camera.js"></script><script src="page.js"></script>', blocks + ''.join('<script>' + js(t) + '</script>' for t in (open('site/optics.js').read(), open('site/camera.js').read(), p)))
finish(s, 'The blind lensmaker')
