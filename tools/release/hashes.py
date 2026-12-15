"""Fingerprints of the big offline files, written into sw.js (0.25.0: smaller update downloads).
An update only downloads a data file / font / icon / library again when its fingerprint changed; unchanged ones are copied
from the copy already on the phone. Code (js, css, html) is always downloaded fresh.
RUN BEFORE EVERY RELEASE (after the last data change):   python3 tools/release/hashes.py
Check only (exit 1 when sw.js is out of date):            python3 tools/release/hashes.py --check"""
import hashlib, json, os, re, sys
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
SW = os.path.join(ROOT, 'sw.js')
src = open(SW, encoding='utf-8').read()
core = re.findall(r"'([^']+)'", src[src.index('const CORE'):src.index('];', src.index('const CORE'))])
reuse = lambda p: not re.search(r'\.(js|mjs|css|html|webmanifest)$', p) or p.startswith('js/lib/')
hashes = {}
for p in core:
    if p == './' or not reuse(p): continue
    hashes[p] = hashlib.sha256(open(os.path.join(ROOT, p), 'rb').read()).hexdigest()[:16]
line = 'const HASH = ' + json.dumps(hashes, separators=(',', ':')) + ';'
new = re.sub(r'^const HASH = .*;$', lambda m: line, src, count=1, flags=re.M)
if new == src and line not in src: sys.exit('sw.js has no "const HASH = ...;" line')
if '--check' in sys.argv:
    if line not in src: sys.exit('sw.js fingerprints are OUT OF DATE: run python3 tools/release/hashes.py')
    print('sw.js fingerprints OK (%d files)' % len(hashes))
else:
    open(SW, 'w', encoding='utf-8').write(new); print('wrote %d fingerprints into sw.js' % len(hashes))
