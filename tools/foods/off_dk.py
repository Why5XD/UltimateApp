"""Danish shop products from Open Food Facts (owner, 0.11.0): everything OFF lists as sold in Denmark (Netto, Føtex,
Bilka, Rema 1000, Lidl, Coop...), with barcode, name, brand, package size and per-100 g nutrition. The app searches
them (shown with their brand) and the barcode scanner finds them offline before asking the internet.

Data: Open Food Facts, https://world.openfoodfacts.org — Open Database License (ODbL); the app credits it.
Only products with a name, a barcode and kcal + protein + carbs + fat are kept, and only if the label adds up
(4 kcal/g protein and carbs, 9 kcal/g fat, 2 kcal/g fibre, 7 kcal/g alcohol, within a tolerance) — OFF is filled in
by volunteers and has typos.

Run:  python3 tools/foods/off_dk.py   -> writes data/foods/off-dk.json   (takes a few minutes, polite to OFF)
When OFF's search is overloaded (HTTP 503, happens often), use the full data export instead, filtered while it
downloads (1.5 GB gzip, nothing big is stored):
  curl -sL https://static.openfoodfacts.org/data/en.openfoodfacts.org.products.csv.gz | gunzip \
    | awk 'NR==1 || index($0, "en:denmark")' | python3 tools/foods/off_dk.py --dump
"""
import json, os, re, sys, time, urllib.request, urllib.parse

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
OUT = os.path.join(ROOT, 'data', 'foods', 'off-dk.json')
URL = 'https://world.openfoodfacts.org/cgi/search.pl'
UA = 'LifeStyle-calorie-app/1.0 (personal, non-commercial; github.com/Why5XD/UltimateApp)'
FIELDS = 'code,product_name,product_name_da,product_name_en,brands,quantity,product_quantity,serving_quantity,nutriments,stores_tags,unique_scans_n'
PAGE = 1000
STORES = {  # OFF store tags -> short names that become search words
    'netto': 'Netto', 'fotex': 'Føtex', 'føtex': 'Føtex', 'bilka': 'Bilka', 'rema-1000': 'Rema 1000', 'lidl': 'Lidl',
    'coop': 'Coop', 'kvickly': 'Kvickly', 'superbrugsen': 'SuperBrugsen', 'brugsen': 'Brugsen', 'irma': 'Irma',
    '365discount': '365discount', 'meny': 'Meny', 'spar': 'Spar', 'aldi': 'Aldi', 'lovbjerg': 'Løvbjerg',
    'salling': 'Salling', 'nemlig-com': 'Nemlig.com', '7-eleven': '7-Eleven', 'circle-k': 'Circle K', 'normal': 'Normal',
}


OWN_BRANDS = [('salling', ['Netto', 'Føtex', 'Bilka']), ('netto', ['Netto']), ('føtex', ['Føtex']), ('fotex', ['Føtex']),
              ('bilka', ['Bilka']), ('rema', ['Rema 1000']), ('coop', ['Coop']), ('365', ['Coop']), ('änglamark', ['Coop']),
              ('xtra', ['Coop']), ('lidl', ['Lidl']), ('lovbjerg', ['Løvbjerg']), ('løvbjerg', ['Løvbjerg'])]
BRAND_FIX = {'rema1000': 'Rema 1000', 'salling': 'Salling', 'coop': 'Coop', 'kims': 'KiMs'}


def get(page):
    q = urllib.parse.urlencode({'action': 'process', 'tagtype_0': 'countries', 'tag_contains_0': 'contains', 'tag_0': 'denmark',
                                'json': 1, 'page_size': PAGE, 'page': page, 'sort_by': 'unique_scans_n', 'fields': FIELDS})
    for attempt in range(5):
        try:
            req = urllib.request.Request(URL + '?' + q, headers={'User-Agent': UA})
            with urllib.request.urlopen(req, timeout=120) as r:
                return json.load(r)
        except Exception as e:
            print('  retry', page, e, file=sys.stderr); time.sleep(15 * (attempt + 1))
    raise SystemExit(f'page {page} failed')


def num(v):
    try:
        f = float(v)
        return f if f == f and f >= 0 else None
    except (TypeError, ValueError):
        return None


def clean_name(s):
    s = re.sub(r'\s+', ' ', (s or '').strip())
    return s[:80]


def keep(p):
    code = re.sub(r'\D', '', str(p.get('code') or ''))
    if not (8 <= len(code) <= 14): return None
    name = clean_name(p.get('product_name_da') or p.get('product_name') or p.get('product_name_en'))
    if len(name) < 2: return None
    n = p.get('nutriments') or {}
    kcal = num(n.get('energy-kcal_100g'))
    if kcal is None:
        kj = num(n.get('energy-kj_100g')) or num(n.get('energy_100g'))
        kcal = kj / 4.184 if kj is not None else None
    pr, cb, ft = num(n.get('proteins_100g')), num(n.get('carbohydrates_100g')), num(n.get('fat_100g'))
    if None in (kcal, pr, cb, ft) or kcal > 900 or max(pr, cb, ft) > 100 or pr + cb + ft > 105: return None
    fi, al = num(n.get('fiber_100g')) or 0, num(n.get('alcohol_100g')) or 0
    calc = 4 * pr + 4 * cb + 9 * ft + 2 * fi + 7 * al * 0.789
    if abs(calc - kcal) > max(40, 0.25 * kcal): return None   # the label does not add up: typo somewhere
    row = {'c': code, 'n': name, 'k': round(kcal), 'p': round(pr, 1), 'cb': round(cb, 1), 'f': round(ft, 1)}
    b = clean_name((p.get('brands') or '').split(',')[0])
    b = BRAND_FIX.get(re.sub(r'[^a-z0-9]', '', b.lower()), b)
    if b and b.lower() not in name.lower(): row['b'] = b[:30]
    for key, src in (('su', 'sugars_100g'), ('sf', 'saturated-fat_100g'), ('fi', 'fiber_100g'), ('sa', 'salt_100g')):
        v = num(n.get(src))
        if v is not None and v <= 100: row[key] = round(v, 2 if key == 'sa' else 1)
    pq = num(p.get('product_quantity'))
    if pq and 5 <= pq <= 5000: row['pq'] = round(pq)            # package size in g/ml -> "1 package" button
    sq = num(p.get('serving_quantity'))
    if sq and 5 <= sq < 400 and (not pq or sq < pq): row['sq'] = round(sq)  # 500 g crème fraîche is a pack, not a serving
    st = {STORES[t] for t in (p.get('stores_tags') or []) if t in STORES}
    # supermarket own brands: searching "Netto" or "Rema" should find them
    bl = (p.get('brands') or '').lower()
    for word, shops in OWN_BRANDS:
        if word in bl: st.update(shops)
    st = sorted(st)
    if st: row['st'] = st
    return row


def from_dump(lines):
    """Rows of OFF's tab-separated export (header first) -> the same dicts the search API gives."""
    import csv
    csv.field_size_limit(10 ** 8)
    rd = csv.reader(lines, delimiter='\t', quoting=csv.QUOTE_NONE)
    head = next(rd); ix = {k: i for i, k in enumerate(head)}
    get_ = lambda r, k: r[ix[k]] if k in ix and ix[k] < len(r) else ''
    nut = [k for k in head if k.endswith('_100g')]
    for r in rd:
        if 'en:denmark' not in get_(r, 'countries_tags').split(','): continue
        yield {'code': get_(r, 'code'), 'product_name': get_(r, 'product_name'), 'brands': get_(r, 'brands'),
               'product_quantity': get_(r, 'product_quantity'), 'serving_quantity': get_(r, 'serving_quantity'),
               'stores_tags': [re.sub(r'[^a-z0-9æøå]+', '-', t.strip().lower()).strip('-') for t in (get_(r, 'stores_tags') or get_(r, 'stores') or '').split(',') if t.strip()],
               'unique_scans_n': get_(r, 'unique_scans_n'), 'nutriments': {k: get_(r, k) for k in nut if get_(r, k) != ''}}


def write(out):
    json.dump({'source': 'Open Food Facts (openfoodfacts.org), Open Database License (ODbL). Products sold in Denmark.',
               'fetched': time.strftime('%Y-%m-%d'), 'count': len(out), 'products': out},
              open(OUT, 'w'), ensure_ascii=False, separators=(',', ':'))
    print(f'wrote {OUT}: {len(out)} products, {os.path.getsize(OUT) // 1024} KB')


def main():
    if '--dump' in sys.argv:
        rows = sorted(from_dump(sys.stdin), key=lambda p: -(num(p.get('unique_scans_n')) or 0))  # most scanned first
        out, seen = [], set()
        for p in rows:
            r = keep(p)
            if r and r['c'] not in seen: seen.add(r['c']); out.append(r)
        print(f'{len(rows)} Danish rows in the export, kept {len(out)}')
        return write(out)
    first = get(1)
    total = int(first.get('count') or 0)
    pages = (total + PAGE - 1) // PAGE
    print(f'{total} products listed for Denmark, {pages} pages')
    out, seen, raw = [], set(), 0
    for page in range(1, pages + 1):
        data = first if page == 1 else get(page)
        prods = data.get('products') or []
        raw += len(prods)
        for p in prods:
            r = keep(p)
            if r and r['c'] not in seen: seen.add(r['c']); out.append(r)
        print(f'  page {page}/{pages}: kept {len(out)} of {raw}')
        if not prods: break
        time.sleep(7)   # OFF asks for at most ~10 search requests a minute
    write(out)


if __name__ == '__main__':
    main()
