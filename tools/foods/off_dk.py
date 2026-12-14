"""Danish shop products from Open Food Facts (owner, 0.11.0): everything OFF lists as sold in Denmark (Netto, Føtex,
Bilka, Rema 1000, Lidl, Coop...), with barcode, name, brand, package size and per-100 g nutrition. The app searches
them (shown with their brand) and the barcode scanner finds them offline before asking the internet.

Data: Open Food Facts, https://world.openfoodfacts.org — Open Database License (ODbL); the app credits it.
Only products with a name, a barcode and kcal + protein + carbs + fat are kept (see 'Missing fields'), and only if the label adds up
(4 kcal/g protein and carbs, 9 kcal/g fat, 2 kcal/g fibre, 7 kcal/g alcohol, within a tolerance) — OFF is filled in
by volunteers and has typos.

Run:  python3 tools/foods/off_dk.py   -> writes data/foods/off-dk.json   (takes a few minutes, polite to OFF)
When OFF's search is overloaded (HTTP 503, happens often), use the full data export instead, filtered while it
downloads (1.5 GB gzip, nothing big is stored):
  curl -sL https://static.openfoodfacts.org/data/en.openfoodfacts.org.products.csv.gz | gunzip \
    | python3 tools/foods/off_dk.py --dump
(The whole export goes through the filter; awk-prefiltering on "en:denmark" would drop the extra rules below.)

Which products count as "sold in Denmark" (--dump mode, 0.17.x; `dk_reason()`), one is enough:
  1. countries_tags has en:denmark (OFF's own field; the only rule before).
  2. stores names a chain that only exists in Denmark (Føtex, Bilka, Kvickly, SuperBrugsen, Dagli'Brugsen, Irma,
     365discount, Løvbjerg, Salling, nemlig.com, Fakta) or says "Danmark"/"Denmark".
  3. purchase_places names Denmark or a Danish town (someone bought it here).
  4. The label is Danish: name / generic name / ingredients hold 2+ different words only Danish uses (mælk, fløde,
     hvede, indeholder, vand, rapsolie, æg, gær, heraf, mættede, kulhydrat...; Norwegian/Swedish/Dutch spell them
     differently; a word family counts once), so the pack with this EAN is made for the Danish market (often a Nordic
     or DE/DK multi-language pack).
  5. stores names a chain that also exists abroad (Netto, Rema 1000, Coop, Lidl, Aldi, Spar, Meny, 7-Eleven,
     Circle K) AND the label has at least 1 Danish-only word (German Netto / Norwegian Rema products stay out).
  6. popularity_tags has "top-...-dk-scans-..." (people scanned it in Denmark with the OFF app) AND one more sign:
     a Danish barcode (GS1 Denmark, EAN-13 starting 57), a Danish-only word, a shop chain from rule 5, or OFF lists it
     in 3+ countries including Sweden, Norway or Germany (one pan-European pack: Lidl's own brands, Barilla, Alpro,
     Nutella...). A scan alone is not enough: Danes also scan food brought home from holidays (French Auchan ham), and
     a pack listed only in Norway or Sweden (Coop Norge, ICA, Maarud) is a Norwegian/Swedish pack.
  7. Danish barcode (57...) AND at least 1 Danish-only word.
Not used: emb codes "DK-..." alone (Danish factory, often export-only packs), a Danish barcode alone (export packs),
and a Swedish/Norwegian/German country list without a Danish sign.
Missing fields (rule for the kcal/macro check unchanged): a missing protein, carbs or fat value counts as 0 only when the
other numbers already explain the kcal within 8 % (or 5 kcal) — soft drinks, sugar, honey, shrimps, burger patties.
Name: product_name, else the abbreviated or generic name (rule for kcal/protein/carbs/fat unchanged). For rules 2-7 the
name must be in Latin letters (a Greek or Ukrainian name means an export pack or a name nobody here can search for).
Same barcode written with/without leading zeros = one product (the app also matches it that way).
Order: products OFF lists for Denmark first (rule 1, most scanned first), then the rest by scans; MAX caps the list
so the file stays ~4 MB.
"""
import html, json, os, re, sys, time, urllib.request, urllib.parse

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
OUT = os.path.join(ROOT, 'data', 'foods', 'off-dk.json')
URL = 'https://world.openfoodfacts.org/cgi/search.pl'
UA = 'LifeStyle-calorie-app/1.0 (personal, non-commercial; github.com/Why5XD/UltimateApp)'
FIELDS = 'code,product_name,product_name_da,product_name_en,brands,quantity,product_quantity,serving_quantity,nutriments,stores_tags,unique_scans_n'
PAGE = 1000
MAX = 32000   # products kept at most (~4 MB file, ~1.2 MB gzip)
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
    s = html.unescape(html.unescape(s or ''))  # OFF has double-escaped names ("hot &amp;amp; spicy")
    s = re.sub(r'\s+', ' ', s.strip())
    return s[:80].strip()


# vitamins & minerals printed on the label (0.23.0): OFF columns in grams per 100 g -> the app's units (Frida's).
# A product with (almost) every vitamin AND mineral filled in was computed from its ingredients by a contributor's tool
# (long decimals, sometimes 1000x off: a shrimp cheese with 5.7 g iodine) -> skipped; the similar Frida food is better.
# Fortified products print a few (plant drinks: calcium, D, B12; cereals: iron, B vitamins; juices: C) -> kept, if believable.
MICRO_COLS = {'vitamin-a_100g': ('vitA', 1e6), 'vitamin-d_100g': ('vitD', 1e6), 'vitamin-e_100g': ('vitE', 1e3),
              'vitamin-k_100g': ('vitK', 1e6), 'vitamin-c_100g': ('vitC', 1e3), 'vitamin-b1_100g': ('vitB1', 1e3),
              'vitamin-b2_100g': ('vitB2', 1e3), 'vitamin-pp_100g': ('niacin', 1e3), 'vitamin-b6_100g': ('vitB6', 1e3),
              'vitamin-b9_100g': ('folate', 1e6), 'folates_100g': ('folate', 1e6), 'vitamin-b12_100g': ('vitB12', 1e6),
              'potassium_100g': ('potassium', 1e3), 'calcium_100g': ('calcium', 1e3), 'phosphorus_100g': ('phosphorus', 1e3),
              'iron_100g': ('iron', 1e3), 'magnesium_100g': ('magnesium', 1e3), 'zinc_100g': ('zinc', 1e3),
              'selenium_100g': ('selenium', 1e6), 'iodine_100g': ('iodine', 1e6)}
_CAP = None


def micro_caps():
    """Highest believable = 3 x the highest value in Frida (liver, cod liver oil, yeast...)."""
    global _CAP
    if _CAP is None:
        F = json.load(open(os.path.join(os.path.dirname(OUT), 'foods.json'), encoding='utf-8'))['foods']
        vals = {}
        for f in F:
            for k, v in f['per100g'].items():
                if isinstance(v, (int, float)) and v > 0: vals.setdefault(k, []).append(v)
        # (lowest believable, highest believable): below 1/20 of Frida's middle value is a unit mistake (calcium 0.16 mg
        # in naan bread, potassium 0.17 mg in minced beef, vitamin B2 0.00014 mg in milk)
        _CAP = {k: (sorted(v)[len(v) // 2] / 20, 3 * max(v)) for k, v in vals.items()}
    return _CAP


def label_micros(n):
    have = {c: num(n.get(c)) for c in MICRO_COLS if n.get(c) not in (None, '')}
    if len(have) >= 14: return None          # computed from the ingredients, not printed
    cap, out = micro_caps(), {}
    for c, v in have.items():
        k, mul = MICRO_COLS[c]
        if v is None or v <= 0: continue     # 0 = typed by habit, not a measured zero
        x = v * mul
        lo, hi = cap.get(k, (0, 0))
        if not lo <= x <= hi: continue
        out[k] = float('%.3g' % x)
    return out or None


def keep(p):
    code = re.sub(r'\D', '', str(p.get('code') or ''))
    if not (8 <= len(code) <= 14): return None
    name = clean_name(p.get('product_name_da') or p.get('product_name') or p.get('product_name_en'))
    if len(name) < 2: return None
    n = p.get('nutriments') or {}
    # energy: the kcal field, else kJ / 4.184. (Taking kJ when the kcal field does not add up was tried and rejected:
    # sugar-free sweets have a right low kcal and a kJ that was typed/computed from the carbs; can't tell which is right.)
    kcal = num(n.get('energy-kcal_100g'))
    if kcal is None:
        kj = num(n.get('energy-kj_100g')) or num(n.get('energy_100g'))
        kcal = kj / 4.184 if kj is not None else None
    tries = [kcal] if kcal is not None else []
    pr, cb, ft = num(n.get('proteins_100g')), num(n.get('carbohydrates_100g')), num(n.get('fat_100g'))
    fi, al = num(n.get('fiber_100g')) or 0, num(n.get('alcohol_100g')) or 0
    if al > 60: return None  # % vol typed as grams or a typo (a white wine at 94 g alcohol = 660 kcal); spirits are ~32 g
    if not tries: return None
    miss = [v is None for v in (pr, cb, ft)]
    if all(miss): return None
    if any(miss):
        # one or two of protein/carbs/fat not typed in: they count as 0 ONLY when the typed ones already explain the
        # kcal tightly (soft drink: kcal = 4 x carbs, so its protein and fat really are ~0); else the product is dropped
        pr, cb, ft = pr or 0, cb or 0, ft or 0
        calc = 4 * pr + 4 * cb + 9 * ft + 2 * fi + 7 * al * 0.789
        tries = [k for k in tries if abs(calc - k) <= max(5, 0.08 * k)]
    if max(pr, cb, ft) > 100 or pr + cb + ft > 100.5: return None  # more than 100 g in 100 g: a typo (0.19.0; was 105)
    calc = 4 * pr + 4 * cb + 9 * ft + 2 * fi + 7 * al * 0.789
    # tolerance: 25 % (fibre/polyol rules differ between labels), but at least 15 kcal — 40 let wrong low-kcal labels through
    # (a drinking yoghurt typed as 22 kcal whose macros and kJ say 55)
    kcal = next((k for k in tries if k <= 900 and abs(calc - k) <= max(15, 0.25 * k)), None)
    if kcal is None: return None   # the label does not add up: typo somewhere
    row = {'c': code, 'n': name, 'k': round(kcal), 'p': round(pr, 1), 'cb': round(cb, 1), 'f': round(ft, 1)}
    b = clean_name((p.get('brands') or '').split(',')[0])
    b = BRAND_FIX.get(re.sub(r'[^a-z0-9]', '', b.lower()), b)
    if b and b.lower() not in name.lower(): row['b'] = b[:30]
    for key, src in (('su', 'sugars_100g'), ('sf', 'saturated-fat_100g'), ('fi', 'fiber_100g'), ('sa', 'salt_100g')):
        v = num(n.get(src))
        if v is not None and v <= 100: row[key] = round(v, 2 if key == 'sa' else 1)
    if row.get('su', 0) > cb + 0.5: row.pop('su')   # sugars are part of the carbs: a bigger number is a typo
    if row.get('sf', 0) > ft + 0.5: row.pop('sf')   # saturated fat is part of the fat
    v = label_micros(n)
    if v: row['v'] = v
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


DK_ONLY = re.compile(r"f[øo]tex|bilka|kvickly|brugsen|\birma\b|365 ?discount|l[øo]vbjerg|salling|nemlig|\bfakta\b|danmark|denmark", re.I)
SHARED = re.compile(r"netto|rema|\bcoop\b|lidl|aldi|\bspar\b|\bmeny\b|7-eleven|circle ?k", re.I)
DK_PLACE = re.compile(r"danmark|denmark|k[øo]benhavn|copenhagen|aarhus|[åa]rhus|odense|aalborg|esbjerg|randers|kolding|horsens|"
                      r"vejle|roskilde|herning|silkeborg|n[æa]stved|fredericia|viborg|k[øo]ge|holstebro|slagelse|hiller[øo]d|"
                      r"svendborg|frederiksberg|gentofte|lyngby|helsing[øo]r|s[øo]nderborg|haderslev|holb[æa]k|r[øo]dovre|"
                      r"hvidovre|glostrup|ballerup|valby|amager", re.I)
# words only Danish spells this way (Norwegian: melk, fløte, hvete, inneholder, vann, rapsolje, egg, gjær, hvorav, mettede,
# karbohydrat; Swedish: mjölk, grädde, vete, vatten, ägg, jäst, varav; Dutch: olie but raapzaad-/zonnebloem-/olijfolie).
# Each family counts once (rapsolie + solsikkeolie = 1 word), so one repeated word never passes rule 4 alone.
DA_WORDS = [(f, re.compile(r'(?<![a-zæøå])(' + rx + r')(?![a-zæøå])', re.I)) for f, rx in (
    ('mælk', r'\w*mælk\w*'), ('fløde', r'\w*fløde\w*'), ('hvede', r'hvede\w*|\w*hvedemel'), ('indeholder', r'indeholder'),
    ('vand', r'vand'), ('olie', r'(raps|solsikke|oliven|kokos|palme)olie'), ('æg', r'æg|æggeblomme|\w*ægge\w*'), ('gær', r'gær'),
    ('heraf', r'heraf'), ('mættede', r'mættede?'), ('kulhydrat', r'kulhydrat\w*'), ('næringsindhold', r'næringsindhold'),
    ('sødemiddel', r'sødemidl?e?r?|sødestof\w*'), ('surhed', r'surhedsregul\w*'), ('farvestof', r'farvestof\w*'),
    ('spor', r'spor af'))]


def da_words(*texts):
    t = ' '.join(x or '' for x in texts)
    return {f for f, rx in DA_WORDS if rx.search(t)}


NEAR = ('en:sweden', 'en:norway', 'en:germany')   # neighbouring markets that often share packs (and EANs) with Denmark


def dk_reason(g):
    """Why a product counts as sold in Denmark (None = not). g(column) reads a CSV column. See the docstring."""
    countries = g('countries_tags').split(',')
    if 'en:denmark' in countries: return 'country'
    stores, place = g('stores'), DK_PLACE.search(g('purchase_places'))
    if DK_ONLY.search(stores): return 'store'
    if place: return 'place'
    words = da_words(g('product_name'), g('generic_name'), g('ingredients_text'))
    if len(words) >= 2: return 'label'
    if words and SHARED.search(stores): return 'store+label'
    dk_code = re.sub(r'\D', '', g('code')).lstrip('0')[:2] == '57' and len(g('code').lstrip('0')) == 13
    if '-dk-scans' in g('popularity_tags'):
        if dk_code or words or SHARED.search(stores): return 'scans'
        if len([c for c in countries if c]) >= 3 and any(c in countries for c in NEAR): return 'scans+intl'
    if dk_code and words: return 'dk-code+label'
    return None


def LATIN(s):
    """True when most letters are Latin (Danish/German/French... names), not Greek, Cyrillic, Arabic, Thai..."""
    letters = [c for c in s if c.isalpha()]
    return bool(letters) and sum(c < '\u0250' for c in letters) >= 0.8 * len(letters)


def from_dump(lines):
    """Rows of OFF's tab-separated export (header first) -> the same dicts the search API gives (+ 'why', 'pri')."""
    import csv
    csv.field_size_limit(10 ** 8)
    rd = csv.reader(lines, delimiter='\t', quoting=csv.QUOTE_NONE)
    head = next(rd); ix = {k: i for i, k in enumerate(head)}
    nut = [k for k in head if k.endswith('_100g')]
    for r in rd:
        get_ = lambda k: r[ix[k]] if k in ix and ix[k] < len(r) else ''
        why = dk_reason(get_)
        if not why: continue
        names = [n for n in (get_('product_name'), get_('abbreviated_product_name'), get_('generic_name')) if n.strip()]
        if why != 'country': names = [n for n in names if LATIN(n)]
        if not names: continue
        yield {'code': get_('code'), 'product_name': names[0],
               'brands': get_('brands'), 'product_quantity': get_('product_quantity'), 'serving_quantity': get_('serving_quantity'),
               'stores_tags': [re.sub(r'[^a-z0-9æøå]+', '-', t.strip().lower()).strip('-') for t in (get_('stores_tags') or get_('stores') or '').split(',') if t.strip()],
               'unique_scans_n': get_('unique_scans_n'), 'why': why, 'pri': 0 if why == 'country' else 1,
               'nutriments': {k: get_(k) for k in nut if get_(k) != ''}}


def write(out):
    json.dump({'source': 'Open Food Facts (openfoodfacts.org), Open Database License (ODbL). Products sold in Denmark.',
               'fetched': time.strftime('%Y-%m-%d'), 'count': len(out), 'products': out},
              open(OUT, 'w'), ensure_ascii=False, separators=(',', ':'))
    print(f'wrote {OUT}: {len(out)} products, {os.path.getsize(OUT) // 1024} KB')


def main():
    if '--vitamins' in sys.argv:
        # add label vitamins to the existing file from a smaller extract (code + *_100g columns, tab-separated, gzip)
        import csv, gzip
        src = sys.argv[sys.argv.index('--vitamins') + 1]
        V = {}
        for r in csv.DictReader(gzip.open(src, 'rt', encoding='utf-8'), delimiter='\t'):
            v = label_micros(r)
            if v: V[r['code'].lstrip('0')] = v
        d = json.load(open(OUT, encoding='utf-8'))
        n = 0
        for x in d['products']:
            x.pop('v', None)
            if x['c'].lstrip('0') in V: x['v'] = V[x['c'].lstrip('0')]; n += 1
        json.dump(d, open(OUT, 'w'), ensure_ascii=False, separators=(',', ':'))
        return print(f'label vitamins on {n} of {len(d["products"])} products')
    if '--dump' in sys.argv:
        # listed for Denmark first, then the other Danish signs; most scanned first inside each
        rows = sorted(from_dump(sys.stdin), key=lambda p: (p['pri'], -(num(p.get('unique_scans_n')) or 0)))
        out, seen, why = [], set(), {}
        for p in rows:
            r = keep(p)
            if r and r['c'].lstrip('0') not in seen and len(out) < MAX:
                seen.add(r['c'].lstrip('0')); out.append(r); why[p['why']] = why.get(p['why'], 0) + 1
        print(f'{len(rows)} Danish rows in the export, kept {len(out)}: {why}')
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
