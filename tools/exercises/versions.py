#!/usr/bin/env python3
"""Exercise versions (0.24.0, owner: "flat bar pushdown ... there's also a V-bar pushdown, and so on").

Reads tools/exercises/versions-research/fam-*.json (one file per body area, written by researcher agents and checked by a
second agent each: families of the same movement with a short version label per member, common versions that were missing
with steps + a source, and duplicates) plus the translations versions-i18n-da.json / -fa.json, and writes:
  data/exercises/versions.json     {families: [{key, name, da, fa, members: [{id, v, da, fa}]}], dup: {dropped id: kept id}}
  data/exercises/exercises-more.json  the added versions [{id 'm:<slug>', name, equipment, primary, secondary, steps, tips,
                                    from (id whose drawing it borrows, or null = muscle picture), why}]
  data/i18n/exercises-da.json / -fa.json  get {n, s, t} for every m: id (other ids untouched).
Run: python3 tools/exercises/versions.py
"""
import glob, json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
R = os.path.join(ROOT, 'tools/exercises/versions-research')
EX = os.path.join(ROOT, 'data/exercises')
I18N = os.path.join(ROOT, 'data/i18n')

def slug(name): return 'm:' + re.sub(r'[^a-z0-9]+', '-', name.lower()).strip('-')

def load(p, d=None):
    try: return json.load(open(p, encoding='utf-8'))
    except FileNotFoundError: return d

tr = {l: load(os.path.join(ROOT, f'tools/exercises/versions-i18n-{l}.json'), {'adds': {}, 'families': {}, 'versions': {}}) for l in ('da', 'fa')}
known = set('d:' + e['id'] for e in load(os.path.join(EX, 'exercises-drawn.json'), [])) | set('x:' + e['id'] for e in load(os.path.join(EX, 'exercises-extra.json'), []))

fams, more, dup, errs, used = [], [], {}, [], {}
for f in sorted(glob.glob(os.path.join(R, 'fam-*.json'))):
    d = load(f)
    for x in d['families']:
        mem = []
        for m in x['members']:
            if m['id'] not in known: errs.append(f"{x['key']}: unknown member {m['id']}")
            mem.append(m)
        for a in x.get('add', []):
            i = slug(a['name'])
            if i in used: errs.append(f'{i} twice'); continue
            used[i] = 1
            if a.get('picture_from') and a['picture_from'] not in known: errs.append(f"{i}: picture_from {a['picture_from']} unknown")
            more.append({'id': i, 'name': a['name'], 'equipment': a['equipment'], 'primary': a['primary'], 'secondary': a['secondary'],
                         'steps': a['steps'], 'tips': a['tips'], 'from': a.get('picture_from'), 'why': a.get('why', '')})
            mem.append({'id': i, 'version': a['version']})
        ids = [m['id'] for m in mem]
        if len(set(ids)) != len(ids): errs.append(f"{x['key']}: member twice")
        fams.append({'key': x['key'], 'name': x['name'],
                     'da': tr['da']['families'].get(x['key'], ''), 'fa': tr['fa']['families'].get(x['key'], ''),
                     'members': [{'id': m['id'], 'v': m['version'], 'da': tr['da']['versions'].get(m['version'], ''), 'fa': tr['fa']['versions'].get(m['version'], '')} for m in mem]})
    for u in d.get('duplicates', []):
        if u['drop'] not in known or u['keep'] not in known: errs.append(f"duplicate {u} unknown id")
        dup[u['drop']] = u['keep']

# a dropped duplicate must not stay a family member (the kept one is shown instead)
for fa in fams:
    fa['members'] = [m for m in fa['members'] if m['id'] not in dup]
missing = {l: [m['id'] for m in more if m['id'] not in tr[l]['adds']] for l in tr}
for l, ms in missing.items():
    if ms: print(f'WARNING: {len(ms)} added exercises without {l} translation (shown in English)')
for l in tr:
    for m in more:
        t = tr[l]['adds'].get(m['id'])
        if t and (len(t.get('s', [])) != len(m['steps']) or len(t.get('t', [])) != len(m['tips'])): errs.append(f'{l} {m["id"]}: step/tip count differs')
if errs:
    print('\n'.join(errs)); sys.exit(1)

json.dump({'families': fams, 'dup': dup}, open(os.path.join(EX, 'versions.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
json.dump(more, open(os.path.join(EX, 'exercises-more.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
for l in tr:
    p = os.path.join(I18N, f'exercises-{l}.json'); cur = load(p, {})
    for k in [k for k in cur if k.startswith('m:')]: del cur[k]
    for m in more:
        t = tr[l]['adds'].get(m['id'])
        if t: cur[m['id']] = {'n': t['n'], 's': t['s'], 't': t['t']}
    raw = open(p, encoding='utf-8').read()
    json.dump(cur, open(p, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':') if '\n' not in raw.strip() else None, indent=None if '\n' not in raw.strip() else 1)
print(f'{len(fams)} families, {sum(len(f["members"]) for f in fams)} members, {len(more)} added versions, {len(dup)} duplicates hidden')
