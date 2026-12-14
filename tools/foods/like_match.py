"""Find a "like" food in Frida (the Danish food database) for any food that lacks fibre or vitamins & minerals (0.22.0, owner:
"every food in our database should have fibers and the vitamins besides the 3 big ones").

The like food's vitamins and minerals are later scaled by energy (kcal ratio, clamped ½-2×) by the app, the same way the takeaway
dishes and the photo-AI estimates get theirs. This module only PICKS the like food:
  score = name match (Frida words found in the food's name, weighted by how rare the word is; Danish compounds count:
          "jordbærsyltetøj" contains "jordbær" and "syltetøj") − macro distance (energy split protein/carbs/fat + energy density).
A food with no usable name match takes the Frida food with the closest macros (flagged rough = True).
Only Frida foods with a (nearly) full vitamin & mineral set can be a like food.
"""
import json, math, os, re, unicodedata
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
MICRO = ['vitA', 'vitD', 'vitE', 'vitK', 'vitB1', 'vitB2', 'niacin', 'vitB6', 'folate', 'vitB12', 'vitC',
         'potassium', 'calcium', 'magnesium', 'iron', 'zinc', 'selenium', 'iodine', 'phosphorus']
STOP = set('og med i af uden til fra for paa på the and with of in for from a an en et den det de som el eller ca pr per stk g kg ml cl l '
           'øko økologisk organic bio dansk danish frisk fresh classic original naturel natural ny new mini maxi stor lille light let '
           'gennemsnit average values all types alle typer raw rå tilberedt prepared industrially produced industrielt fremstillet '
           'without uden added tilsat brand mærke pakke pack box variant'.split())


# shop words → the words Frida uses (Frida: "Svinekød", "Ost, fast, 45+", "Pasta", "Is, flødeis"...)
SYN = {'gris': 'svinekød', 'svin': 'svinekød', 'pork': 'svinekød', 'kalv': 'kalvekød', 'okse': 'oksekød', 'beef': 'oksekød',
       'chicken': 'kylling', 'kyllingebryst': 'kylling bryst', 'kotelet': 'kotelet', 'koteletter': 'kotelet',
       'penne': 'pasta', 'pappardelle': 'pasta', 'spaghetti': 'pasta', 'fusilli': 'pasta', 'tagliatelle': 'pasta', 'lasagne': 'lasagne',
       'omelet': 'æg', 'kartoffelomelet': 'æg kartoffel', 'tortilla': 'tortilla', 'vla': 'budding', 'gele': 'gelé',
       'flødebolle': 'flødebolle', 'cultura': 'yoghurt', 'skyr': 'skyr', 'goujon': 'kylling paneret', 'nuggets': 'nuggets',
       'cheese': 'ost', 'chips': 'chips', 'crisps': 'chips', 'cookies': 'småkager', 'cookie': 'småkager', 'biscuits': 'kiks',
       'juice': 'juice', 'saft': 'saft', 'sodavand': 'sodavand', 'cola': 'sodavand', 'lemonade': 'sodavand', 'kondi': 'sodavand',
       'icetea': 'sodavand', 'smoothie': 'smoothie', 'müsli': 'müsli', 'granola': 'müsli', 'havregryn': 'havregryn',
       'rugbrød': 'rugbrød', 'toast': 'franskbrød', 'bread': 'brød', 'pølse': 'pølse', 'pølser': 'pølse', 'bacon': 'bacon',
       'leverpostej': 'leverpostej', 'salami': 'salami', 'hummus': 'hummus', 'pesto': 'pesto', 'ketchup': 'ketchup',
       'remoulade': 'remoulade', 'dressing': 'dressing', 'mayo': 'mayonnaise', 'nutella': 'nøddepasta cacao', 'nougatcreme': 'nøddepasta cacao', 'lasagne': 'pasta oksekød', 'lasagna': 'pasta oksekød', 'mustard': 'sennep', 'brownie': 'kage chokolade', 'gnocchi': 'kartoffel',
       'mortadella': 'pølse', 'daim': 'chokolade', 'comté': 'ost', 'raclette': 'ost', 'mantequilla': 'smør', 'is': 'flødeis', 'ice': 'flødeis'}


def words(s):
    s = unicodedata.normalize('NFC', (s or '').lower())
    s = re.sub(r'\b\d{2}\s*\+', ' ost ', s)       # "45+" = a Danish cheese fat class
    out = []
    for w in re.split(r'[^a-zæøåäöüé]+', s):
        if w in SYN: out += SYN[w].split()
        elif len(w) >= 3 and w not in STOP: out.append(w)
    return out


def shares(k, p, c, f):
    e = 4 * (p or 0) + 4 * (c or 0) + 9 * (f or 0)
    if e <= 0: return (0, 0, 0)
    return (4 * (p or 0) / e, 4 * (c or 0) / e, 9 * (f or 0) / e)


def dist(a, b):
    """a, b = (kcal, protein, carbs, fat)."""
    sa, sb = shares(*a), shares(*b)
    d = sum(abs(x - y) for x, y in zip(sa, sb))
    d += 0.5 * abs(math.log((a[0] + 15) / (b[0] + 15)))
    return d


# never a like food by macros alone (only when the name says so): infant milk for noodles, dried egg for hemp seeds...
BAD_GROUPS = {'Breast milk and  infant formula', 'Infant food', 'Dried egg', 'Offal and other organs', 'Offal and fish eggs',
              'Marine mammals', 'Yeast and baking powder', 'Bouillon, extracts and the like', 'Spices', 'Herbs', 'Salt',
              'Seaweed and seaweed products', 'Whey and lactose', 'Other aquatic animal products', 'Game', 'Game birds'}


class Matcher:
    def __init__(self, min_micros=15):
        F = json.load(open(os.path.join(ROOT, 'data', 'foods', 'foods.json'), encoding='utf-8'))['foods']
        self.foods = [f for f in F if sum(f['per100g'].get(k) is not None for k in MICRO) >= min_micros
                      and f['per100g'].get('kcal') is not None and f['per100g'].get('fibre') is not None]
        self.byid = {f['id']: f for f in self.foods}
        df = {}
        self.fw = []
        self.da = set()                      # Danish words: may sit inside a shop compound ("jordbærsyltetøj")
        for f in self.foods:
            self.da.update(w for w in words(f['da']) if len(w) >= 5)
            ws = set(words(f['da']) + words(f['en']))
            self.fw.append(ws)
            for w in ws: df[w] = df.get(w, 0) + 1
        n = len(self.foods)
        self.idf = {w: math.log(n / c) for w, c in df.items()}
        self.mac = [(f['per100g']['kcal'], f['per100g'].get('protein') or 0, f['per100g'].get('carbs') or 0, f['per100g'].get('fat') or 0) for f in self.foods]
        self.byword = {}
        for i, ws in enumerate(self.fw):
            for w in ws: self.byword.setdefault(w, []).append(i)
        self.vocab = sorted(self.byword, key=len, reverse=True)
        self.fallback = [i for i, f in enumerate(self.foods) if f['group'] not in BAD_GROUPS and f.get('common', True)]

    def ok(self, i, exclude, alcohol):
        f = self.foods[i]
        if exclude is not None and f['id'] == exclude: return False
        return alcohol or not (f['per100g'].get('alcohol') or 0) > 0.5   # no wine/gin as the like food of a juice

    def match(self, name, kcal, p, c, f, exclude=None, alcohol=False):
        """→ (frida food dict, score, rough)."""
        pw = words(name)
        hit = {}
        joined = ' '.join(pw)
        for w in self.vocab:
            if len(w) < 4 and w not in pw: continue
            if w in pw or (w in self.da and w in joined):
                for i in self.byword[w]: hit[i] = hit.get(i, 0) + self.idf[w]
        me = (kcal, p, c, f)
        best, bs = None, -1e9
        for i, s in hit.items():
            if not self.ok(i, exclude, alcohol): continue
            d = dist(me, self.mac[i])
            if d > 0.6 or not 0.5 <= (kcal + 15) / (self.mac[i][0] + 15) <= 2: continue
            # name match counts most; a Frida name with many unmatched words is a worse fit
            extra = sum(self.idf[w] for w in self.fw[i]) - s
            sc = s - 0.4 * extra - 5 * d
            if sc > bs: best, bs = i, sc
        if best is not None and hit.get(best, 0) >= 2.0:
            return self.foods[best], round(bs, 2), False
        # fallback: closest macros
        i = min((j for j in self.fallback if self.ok(j, exclude, alcohol)), key=lambda j: dist(me, self.mac[j]))
        return self.foods[i], -99, True
