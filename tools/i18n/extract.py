"""Collect every English UI text that goes through t() / tn() (0.16.0, languages English / Dansk / فارسی).

Reads js/*.js for t('...') and tn(n, '...', '...') literals, plus lists of texts that reach t() through a variable
(tools/i18n/dynamic.json: meal names, sport names, body parts, categories...). Writes tools/i18n/keys.json (sorted) and
reports, per language, which keys data/i18n/<lang>.json is still missing and which translations are no longer used.
Run: python3 tools/i18n/extract.py            (add --check to exit with an error when anything is missing)
"""
import json, os, re, sys, glob
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
LIT = r"'((?:[^'\\]|\\.)*)'"
pat_t = re.compile(r"(?<![\w.$])tr?\(\s*" + LIT)
pat_tn = re.compile(r"(?<![\w.$])tn\([^,]+,\s*" + LIT + r"\s*,\s*" + LIT)
unesc = lambda s: s.encode('utf-8').decode('unicode_escape').encode('latin-1').decode('utf-8') if '\\' in s else s
keys = set()
for fn in glob.glob(os.path.join(ROOT, 'js', '*.js')):
    src = open(fn, encoding='utf-8').read()
    for m in pat_t.finditer(src): keys.add(unesc(m.group(1)))
    for m in pat_tn.finditer(src): keys.update([unesc(m.group(1)), unesc(m.group(2))])
dyn = os.path.join(ROOT, 'tools', 'i18n', 'dynamic.json')
if os.path.exists(dyn): keys.update(json.load(open(dyn, encoding='utf-8')))
wk = os.path.join(ROOT, 'tools', 'i18n', 'widget-keys.json')  # texts of the Android widgets (sent in the snapshot)
if os.path.exists(wk): keys.update(json.load(open(wk, encoding='utf-8')))
pk = os.path.join(ROOT, 'tools', 'i18n', 'portion-keys.json')  # portion labels of foods (shown with t() via portionText)
if os.path.exists(pk): keys.update(json.load(open(pk, encoding='utf-8')))
# food categories (shown with t() in the Persian UI; Danish has its own names in everyday.json)
ev = json.load(open(os.path.join(ROOT, 'data', 'foods', 'everyday.json'), encoding='utf-8'))
keys.update(c['en'] for c in ev.get('categories', []))
keys.update(['Takeaway & fast food', 'Persian food'])
keys = sorted(k for k in keys if k.strip())
json.dump(keys, open(os.path.join(ROOT, 'tools', 'i18n', 'keys.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
print(len(keys), 'texts')
bad = False
for lang in ('da', 'fa'):
    p = os.path.join(ROOT, 'data', 'i18n', lang + '.json')
    d = json.load(open(p, encoding='utf-8')) if os.path.exists(p) else {}
    missing = [k for k in keys if not d.get(k)]
    unused = [k for k in d if k not in keys]
    ph = [k for k in keys if d.get(k) and sorted(re.findall(r'\{\w+\}', k)) != sorted(re.findall(r'\{\w+\}', d[k]))]
    print(f'{lang}: {len(keys) - len(missing)} translated, {len(missing)} missing, {len(unused)} unused, {len(ph)} with wrong {{placeholders}}')
    for k in ph[:10]: print('   placeholder mismatch:', k, '→', d[k])
    if missing or ph: bad = True
if '--check' in sys.argv and bad: sys.exit(1)
