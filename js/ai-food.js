// 📷 Food photo → AI (owner 0.19.0). Flow: take/choose a photo → Claude Sonnet 5.5 reads the skills it needs, searches the
// app's own food list, asks short questions when unsure, and proposes rows (food + grams). Accept logs them as normal diary
// rows with the app's real nutrients (kcal, macros, vitamins, minerals); "Something's wrong" sends a correction; "New photo"
// starts again. The conversation lives only in this sheet: closing it, accepting or a new photo forgets everything.
import { h, add, db, fmt, num, numK, today } from './core.js';
import { sheet, field, numInput, toast } from './ui.js';
import { data, searchFoods, foodName, portionText, foodIconUrl, iconUrl, loadShop, searchShop, findShopBarcode, findByBarcode, customFoodRow, likeFor, iconNameFor, borrowNutrients, sameCode } from './data.js';
import { lookupBarcode, suggestIcon } from './scan.js';
import { refresh } from './app.js';
import { undoToast } from './meals.js';
import { t, tn, tl } from './i18n.js';
import { FOOD_MODEL, hasAiKey, langRule, runLoop, aiErrorText, Stop, aiKeySheet, AnthropicCls } from './ai.js';
import { FOOD_SKILLS, skillList } from './ai-skills.js';

const SYSTEM = () => `You are the food-photo helper inside LifeStyle, a calorie and gym tracker app.
Your job: work out what food is on the user's photo and roughly how much, then propose it as rows from the app's own food list,
so the app can log exact calories, protein, carbs, fat, fibre, vitamins and minerals.
The photo can show a plate, a PACKAGED product (front of a pack, a bottle, a can) or a NUTRITION LABEL.

How to work:
1. Look at the photo.
2. Read the guides you need with read_skill. They are about FOOD, not language: ALWAYS "food_list" and "portion_sizes";
   also "persian_dishes" when the plate looks Persian, "danish_dishes" when it looks Danish.
3. For every item, work out the grams with the portion_sizes METHOD (plate scale → footprint × height × density, or count
   the pieces) and do its sanity check. Never use a round guess like "150 g".
4. Search the food list (search_foods) for every item you see. Use only keys that search_foods returned.
5. If you are not sure WHAT something is or HOW MUCH there is, ask the user with ask_user: short, one question at a time,
   with 2-5 choices when possible. At most 3 questions in total. Do not ask about things you can see clearly.
6. Only when nothing in the food list fits an item, give it as an estimate (name + estimate_per_100g with fibre, sugar,
   sat_fat and salt when you can) AND a like_food_key: the closest food search_foods returned (e.g. potato for hash
   browns, cream dressing for a white sauce). Its vitamins and minerals are counted for the estimate.
Packages and labels:
- A packaged product: read the brand, the product name and, when you can, the barcode digits (EAN, 8 or 13 digits under the
  bars). Readable barcode → lookup_barcode first. Otherwise search_products with brand + product name (e.g. "Arla skyr
  vanilje", "Kelloggs corn flakes"). Pick the exact product (same flavour, fat %, size) and use its key.
- Not found and no nutrition label on the photo: ask once with ask_photo for a photo of the nutrition label
  ("Næringsindhold" / "Nutrition information" / «ارزش غذایی»). If the user skips, use the closest food from search_foods.
- A nutrition label you can READ (on this photo or the extra one) beats the product list: shop entries can be an older
  recipe or another variant (wholegrain vs plain, light vs full fat). If search_products or lookup_barcode found the
  product, compare its kcal, protein, carbs and fat with the label: use its key only when all four agree (within 5 %, or
  1 g); otherwise propose a "label" item with the label's numbers.
- A nutrition label (on this photo or the extra one): copy the PER 100 g (or per 100 ml) column exactly: energy in kcal
  (NOT kJ), fat, of which saturates, carbohydrate, of which sugars, fibre, protein, salt. Only a per-serving column: divide by
  the serving size × 100. Leave out a value that is not printed (do not guess it). Propose it as a "label" item with the
  product name and brand (from the package; ask once if you cannot see them), pack_g and serving_g when printed, the barcode
  when visible, and the amount eaten: ask "How much did you have?" (whole pack / one serving / half / grams) unless it is
  clear. The app saves it as the user's own food (with a matching picture and the vitamins of a similar food) and logs it.
7. Call propose_meal with all the items and a dish_name: a short, natural name for the whole plate as a person would say
   it, in the user's language (e.g. "Chicken salad with parmesan", "Ghormeh sabzi with rice", "Scrambled eggs with
   bacon"). The foods are saved together under that name. If the user then asks for changes, adjust and call
   propose_meal again.

Rules:
- ${langRule()}
- If the photo shows no food or drink (and no food package or label), say so in one short sentence and stop (no tools).
- Keep any text you write very short. The user sees your questions and the proposal, not explanations.

Available guides (skills):
${skillList(FOOD_SKILLS)}`;

const TOOLS = [
  { name: 'read_skill', description: 'Read one of the helper guides (skills) listed in the system prompt.', input_schema: { type: 'object', properties: { name: { type: 'string', enum: Object.keys(FOOD_SKILLS) } }, required: ['name'] } },
  { name: 'search_foods', description: "Search the app's food list (everyday foods, the full Danish food database, Persian dishes, takeaway, the user's own foods and recipes). Returns up to 8 matches with key, name, kcal and macros per 100 g and a typical portion.", input_schema: { type: 'object', properties: { query: { type: 'string', description: 'A short food name, e.g. "chicken breast", "rugbrød", "ghormeh sabzi".' } }, required: ['query'] } },
  { name: 'search_products', description: "Search packaged products sold in Danish shops (Open Food Facts, about 23,000: brand + product name) and the user's own saved products. Returns up to 8 matches with key, name, brand, kcal and macros per 100 g, pack size and barcode.", input_schema: { type: 'object', properties: { query: { type: 'string', description: 'Brand and product name as printed, e.g. "Arla Protein yoghurt jordbær", "Coca-Cola Zero".' } }, required: ['query'] } },
  { name: 'lookup_barcode', description: 'Find a product by the barcode digits printed on the package (EAN-8 / EAN-13 / UPC). Checks the user\'s own foods, the Danish shop list, then Open Food Facts online (only the number is sent).', input_schema: { type: 'object', properties: { digits: { type: 'string', description: 'The digits under the barcode, no spaces.' } }, required: ['digits'] } },
  { name: 'ask_photo', description: 'Ask the user for ONE more photo, e.g. of the nutrition label on the back of the package. Returns the photo, or that the user skipped. Use at most once.', input_schema: { type: 'object', properties: { question: { type: 'string', description: 'Short request in the user\'s language, e.g. "Can you take a photo of the nutrition label on the back?"' } }, required: ['question'] } },
  { name: 'ask_user', description: 'Ask the user one short question when you are unsure what a food is or how much there is. Returns the answer.', input_schema: { type: 'object', properties: { question: { type: 'string' }, choices: { type: 'array', items: { type: 'string' }, maxItems: 6, description: 'Short answer buttons (optional). The user can also type an answer.' } }, required: ['question'] } },
  { name: 'propose_meal', description: 'Show the user the foods and amounts to log. The user can accept, change the grams, or ask for changes (returned to you).', input_schema: { type: 'object', properties: {
    items: { type: 'array', minItems: 1, items: { type: 'object', properties: {
      food_key: { type: 'string', description: 'A key returned by search_foods.' },
      grams: { type: 'number', description: 'Amount in grams (not for per_portion foods).' },
      portions: { type: 'number', description: 'Number of items for per_portion foods.' },
      name: { type: 'string', description: 'Only for an estimate item (no food_key): what it is.' },
      label: { type: 'object', description: 'Only for a product read from a nutrition label (no food_key): the label values. Give grams too.', properties: {
        name: { type: 'string', description: 'Product name as on the package.' }, brand: { type: 'string' },
        per_100g: { type: 'object', properties: { kcal: { type: 'number' }, protein: { type: 'number' }, carbs: { type: 'number' }, sugar: { type: 'number' }, fat: { type: 'number' }, sat_fat: { type: 'number' }, fibre: { type: 'number' }, salt: { type: 'number' } }, required: ['kcal', 'protein', 'carbs', 'fat'] },
        pack_g: { type: 'number', description: 'Whole package in g (or ml), if printed.' }, serving_g: { type: 'number', description: 'One serving in g, if printed.' },
        barcode: { type: 'string', description: 'Barcode digits, if visible.' } }, required: ['name', 'per_100g'] },
      estimate_per_100g: { type: 'object', description: 'Only when nothing in the food list fits: your own values per 100 g. Give fibre, sugar, sat_fat and salt too when you can.', properties: { kcal: { type: 'number' }, protein: { type: 'number' }, carbs: { type: 'number' }, fat: { type: 'number' }, fibre: { type: 'number' }, sugar: { type: 'number' }, sat_fat: { type: 'number' }, salt: { type: 'number' } }, required: ['kcal'] },
      like_food_key: { type: 'string', description: 'Only for an estimate item: the key (from search_foods) of the most similar food in the list. Its vitamins and minerals are used for the estimate, scaled to your kcal.' },
    } } },
    dish_name: { type: 'string', description: "Short natural name for the whole plate (for one packaged product: its name), in the user's language (2-6 words), e.g. \"Chicken salad with parmesan\"." },
    note: { type: 'string', description: 'One short sentence for the user (optional).' },
  }, required: ['items', 'dish_name'] } },
];

// An AI estimate item (no matching food): the AI's own kcal and macros per 100 g, plus fibre / sugar / saturated fat / salt
// when it gives them. Vitamins, minerals (and those four when missing) come from the most similar food in the list
// (like_food_key), scaled by energy (between ½ and 2×), the same way the takeaway dishes got theirs. Sub-values never
// exceed their parent (sugar ≤ carbs, saturated fat ≤ fat). Exported for test t49.
const MAIN = ['kcal', 'protein', 'carbs', 'fat'];
export function estimateNutrients(e, like) {
  const n = { kcal: num(e.kcal) };
  for (const k of ['protein', 'carbs', 'fat']) if (e[k] != null) n[k] = num(e[k]);
  if (like && like.n) {
    const r = like.n.kcal > 0 && n.kcal > 0 ? Math.min(2, Math.max(0.5, n.kcal / like.n.kcal)) : 1;
    for (const [k, v] of Object.entries(like.n)) if (!MAIN.includes(k) && k !== 'water' && k !== 'alcohol' && typeof v === 'number') n[k] = Math.round(v * r * 1000) / 1000;
  }
  for (const [k, from] of [['fibre', 'fibre'], ['sugar', 'sugar'], ['satFat', 'sat_fat'], ['salt', 'salt']]) if (e[from] != null && num(e[from]) >= 0) n[k] = num(e[from]);
  if (n.sugar != null && n.carbs != null) n.sugar = Math.min(n.sugar, n.carbs);
  if (n.addedSugar != null && n.sugar != null) n.addedSugar = Math.min(n.addedSugar, n.sugar);
  if (n.satFat != null && n.fat != null) n.satFat = Math.min(n.satFat, n.fat);
  return n;
}

// search_foods tool (exported for the photo test rig, tools/ai/)
export function searchTool(query) {
  const r = searchFoods(String(query || ''), 8).filter(f => f.n && f.n.kcal != null);
  // per-portion foods (chain items like a Big Mac): the numbers are for ONE item, not 100 g (0.21.0: they were labelled kcal_100g)
  return r.map(f => (f.perPortion ? { key: f.key, name: foodName(f), english: f.niceEn || f.en, per_portion: true, portion: portionText(f.portion), kcal_per_portion: Math.round(f.n.kcal), protein_per_portion: f.n.protein, carbs_per_portion: f.n.carbs, fat_per_portion: f.n.fat, ...(f.weight ? { weight_g: f.weight } : {}) }
    : { key: f.key, name: foodName(f), english: f.niceEn || f.en, kcal_100g: Math.round(f.n.kcal), protein: f.n.protein, carbs: f.n.carbs, fat: f.n.fat,
      ...(f.portion && f.portion.g ? { typical_portion: `${portionText(f.portion)} = ${f.portion.g} g` } : {}), ...(f.custom ? { own_food: true } : {}) }));
}
// search_products / lookup_barcode (0.22.0): packaged products. Exported for the test rig.
const productOut = f => ({ key: f.key, name: foodName(f), brand: f.brand || '', kcal_100g: Math.round(f.n.kcal), protein: f.n.protein, carbs: f.n.carbs, fat: f.n.fat, ...(f.n.fibre != null && !(f.est || []).includes('fibre') ? { fibre: f.n.fibre } : {}),
  ...(f.pack ? { pack_g: f.pack } : {}), ...(f.portion && f.portion.g ? { serving_g: f.portion.g } : {}), ...(f.barcode ? { barcode: f.barcode } : {}), ...(f.custom ? { own_food: true } : {}) });
export async function productTool(query) {
  await loadShop();
  const find = q => [...searchFoods(q, 40).filter(f => f.custom && f.n && f.n.kcal != null).slice(0, 3), ...searchShop(q, 8).filter(f => f.n && f.n.kcal != null)];
  let hits = find(String(query || '')), loose = false;
  // 0.23.0: every word must match, so one extra word printed on the pack ("Lurpak Dansk Smør saltet") found nothing:
  // then try with one word left out at a time and keep the products found most often (and first)
  const words = String(query || '').split(/\s+/).filter(Boolean);
  if (!hits.length && words.length > 1 && words.length <= 8) {
    const tally = new Map();
    words.forEach((_, i) => find(words.filter((__, j) => j !== i).join(' ')).forEach((f, r) => { const c = tally.get(f) || [0, 0]; c[0]++; c[1] += r; tally.set(f, c); }));
    hits = [...tally].sort((a, b) => b[1][0] - a[1][0] || a[1][1] - b[1][1]).map(x => x[0]); loose = true;
  }
  const r = hits.slice(0, 8).map(productOut);
  return !r.length ? { found: 0, hint: 'Nothing found. Try fewer words (brand + main word), or read the nutrition label.' }
    : loose ? { note: 'No product matches all the words; these match all but one. Check name, flavour and size carefully.', products: r } : r;
}
export async function barcodeTool(digits) {
  const code = String(digits || '').replace(/\D/g, '');
  if (!/^\d{8,14}$/.test(code)) return { error: 'Barcode must be 8-14 digits.' };
  await loadShop();
  const mine = findByBarcode(code) || findShopBarcode(code);
  if (mine) return { found: 'in_app', ...productOut(mine) };
  const r = await lookupBarcode(code);
  if (r.off && r.off.per100g && r.off.per100g.kcal != null) {
    const n = r.off.per100g;
    return { found: 'online', note: 'Not in the app yet. If it is the right product, propose it as a label item with these values (check them against a label on the photo if one is visible).',
      name: r.off.name, brand: r.off.brand, barcode: code, per_100g: { kcal: n.kcal, protein: n.protein, carbs: n.carbs, sugar: n.sugar, fat: n.fat, sat_fat: n.satFat, fibre: n.fibre, salt: n.salt }, ...(r.off.pack ? { pack_g: r.off.pack } : {}) };
  }
  return { found: 0, note: r.offline ? 'The phone is offline.' : 'Barcode not known. Use search_products, or read the nutrition label (ask_photo if needed).' };
}

// a product read from a nutrition label → the label numbers in the app's names (only what was printed)
const LABEL_KEYS = [['kcal', 'kcal'], ['protein', 'protein'], ['carbs', 'carbs'], ['sugar', 'sugar'], ['fat', 'fat'], ['satFat', 'sat_fat'], ['fibre', 'fibre'], ['salt', 'salt']];
export function labelNutrients(p) {
  const n = {};
  // a value that is not a number ("-", "n/a") is missing, not 0 (a missing nutrient can still be borrowed from a similar food)
  for (const [k, from] of LABEL_KEYS) { const v = p && p[from]; if (v != null && (typeof v === 'number' || /^\s*[<≈~]?\s*[\d۰-۹]/.test(String(v))) && num(v) >= 0) n[k] = Math.round(num(v) * 100) / 100; }
  if (!(n.kcal >= 0 && n.kcal <= 900) || ['protein', 'carbs', 'fat'].some(k => !(n[k] >= 0 && n[k] <= 100)) || n.protein + n.carbs + n.fat > 100.5) return null;
  // kcal must fit protein, carbs and fat (kJ copied as kcal, "1.590" read as 1.59): same check idea as the scanner's form
  const calc = 4 * n.protein + 4 * n.carbs + 9 * n.fat + 2 * (n.fibre || 0) + 7 * (num(p.alcohol) || 0);
  if (Math.abs(n.kcal - calc) > Math.max(30, 0.25 * Math.max(n.kcal, calc))) return null;
  if (n.sugar != null) n.sugar = Math.min(n.sugar, n.carbs); if (n.satFat != null) n.satFat = Math.min(n.satFat, n.fat);
  return n;
}
// the pixel picture for a label product: from its name (like the scanner), else the similar food's picture
const iconFor = (name, like) => { const ic = suggestIcon(name); return ic && ic !== (data.icons || {}).default ? ic : like ? iconNameFor(like) : ic; };
// saves a label product as an own food (or updates the one with the same barcode / name + brand) and returns its row.
// Picture: the pixel icon that fits the name (suggestIcon, like the scanner). Fibre/vitamins it lacks: from a similar food.
export async function saveLabelFood(L) {
  const name = String(L.name || '').trim().slice(0, 60) || t('Product'), brand = String(L.brand || '').trim().slice(0, 40), code = String(L.barcode || '').replace(/\D/g, '');
  const same = data.foods.filter(f => f.custom).sort((a, b) => b.id - a.id).find(f => (code && sameCode(f.barcode, code)) || (f.en.toLowerCase() === name.toLowerCase() && (f.brand || '').toLowerCase() === brand.toLowerCase()));
  const old = same ? await db.get('customFoods', same.id) : null;
  const like = likeFor(name + ' ' + brand, L.n);
  const rec = { ...(old || {}), name, brand, per100g: { ...L.n }, pack: Math.round(L.pack || (old && old.pack) || 0), barcode: code || (old && old.barcode) || '', icon: (old && old.icon) || L.icon || iconFor(name, like),
    ...(L.serving >= 1 && L.serving < 400 ? { portion: { da: '1 portion', en: '1 serving', g: Math.round(L.serving) } } : {}), fromLabel: true };
  if (like) rec.like = like.key; else delete rec.like;
  rec.id = await db.put('customFoods', rec);
  const row = customFoodRow(rec);
  const i = data.foods.findIndex(f => f.key === row.key);
  if (i >= 0) data.foods[i] = row; else data.foods.push(row);
  data.foodByKey.set(row.key, row);
  return row;
}
export const foodSystem = () => SYSTEM();

/* ---------- photo → small JPEG (base64) ---------- */
const MAX_SIDE = 1280; // enough detail for food, fewer tokens
function toJpeg(src, w, hgt, max = MAX_SIDE) {
  const k = Math.min(1, max / Math.max(w, hgt)), cv = document.createElement('canvas');
  cv.width = Math.round(w * k); cv.height = Math.round(hgt * k);
  cv.getContext('2d').drawImage(src, 0, 0, cv.width, cv.height);
  const url = cv.toDataURL('image/jpeg', 0.82);
  return { url, b64: url.slice(url.indexOf(',') + 1) };
}
export async function fileToJpeg(file, max = MAX_SIDE) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => null);
  if (bmp) return toJpeg(bmp, bmp.width, bmp.height, max);
  const img = new Image(); img.src = URL.createObjectURL(file); await img.decode();
  return toJpeg(img, img.naturalWidth, img.naturalHeight, max);
}

/* ---------- entry point ---------- */
let stopPhotoCam = () => {};
export function photoFood({ date = today(), meal = 'Lunch' } = {}) {
  if (!hasAiKey()) return aiKeySheet(() => photoFood({ date, meal }));
  sheet(t('Photo of your food'), (b, close) => {
    let stream = null, closed = false;
    const stop = () => { closed = true; if (stream) stream.getTracks().forEach(x => x.stop()); stream = null; };
    stopPhotoCam = stop;
    const video = h('video', { muted: true, autoplay: true, playsInline: true }); video.setAttribute('playsinline', '');
    const box = h('div', { class: 'scanbox photo' }, video);
    const note = h('input', { type: 'text', maxLength: 120, placeholder: t('Anything I should know? (optional, e.g. "fried in butter")'), 'aria-label': t('Note for the AI') });
    const gallery = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async e => {
      const f = e.target.files[0]; e.target.value = ''; if (!f) return; // reset: the same photo can be picked again
      let jpg; try { jpg = await fileToJpeg(f); } catch { return toast(t('This photo could not be opened. Try another one, or take a new photo.'), 'warn'); }
      go(jpg); } });
    const msg = h('p', { class: 'muted center' }, t('Starting the camera…'));
    let busy = false;
    const go = img => { if (busy) return; busy = true; stop(); close(); analyse({ img, date, meal, note: note.value.trim() }); };
    const snap = h('button', { class: 'btn primary block', disabled: true, onclick: () => { if (!video.videoWidth) return; go(toJpeg(video, video.videoWidth, video.videoHeight)); } }, t('📷 Take photo'));
    add(b, box, msg, snap, h('button', { class: 'btn ghost block', onclick: () => gallery.click() }, t('Choose a photo from the gallery')), gallery, field(t('Note for the AI'), note),
      h('p', { class: 'muted small' }, t('The photo is sent to Claude (Anthropic) to be analysed, paid from your own API credit. Nothing is kept after you finish.')));
    (async () => {
      try {
        const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } });
        if (closed) return s.getTracks().forEach(x => x.stop()); // the sheet closed (or a gallery photo was picked) while the camera started
        stream = s; video.srcObject = stream; await video.play().catch(() => {});
        msg.textContent = t('Hold the phone above the plate so the whole meal is in the picture. Packages and nutrition labels work too.'); snap.disabled = false;
      } catch { box.classList.add('off'); msg.textContent = t('The camera could not start. Choose a photo from the gallery instead.'); }
    })();
  }, { full: true, onClose: () => { /* camera stopped in go(); also when closed without a photo */ stopPhotoCam(); document.querySelectorAll('.scanbox.photo video').forEach(v => v.srcObject && v.srcObject.getTracks().forEach(x => x.stop())); } });
}

/* ---------- the conversation ---------- */
function analyse({ img, date, meal, note }) {
  const ctl = new AbortController();
  let messages = [], ended = false;
  const cams = []; // cameras opened for an extra photo: stopped when the sheet closes
  sheet(t('Photo of your food'), (b, close) => {
    const log = h('div', { class: 'ai-log' }), status = h('p', { class: 'ai-status' });
    add(b, h('img', { class: 'ai-photo', src: img.url, alt: '' }), log, status);
    const say = (cls, ...kids) => { const el = h('div', { class: 'ai-msg ' + cls, dir: 'auto' }, ...kids); log.append(el); el.scrollIntoView({ block: 'nearest' }); return el; };
    const setStatus = s => { status.textContent = s; status.hidden = !s; };
    const restart = () => { ended = true; ctl.abort(); messages = []; close(); photoFood({ date, meal }); };
    const STATUS = { read_skill: t('Reading my notes…'), search_foods: t('Searching the food list…'), search_products: t('Searching the shop products…'), lookup_barcode: t('Looking up the barcode…') };

    // ask_photo (0.22.0): one more photo (usually the nutrition label) taken in the card; resolves with the image (or "skipped")
    let photos = 0;
    const askPhoto = ({ question }) => new Promise(res => {
      setStatus('');
      if (photos++) return res('Only one extra photo is allowed. Continue with what you have.');
      let stream = null, done = false;
      const stopCam = () => { if (stream) stream.getTracks().forEach(x => x.stop()); stream = null; };
      cams.push(() => { done = true; stopCam(); }); // sheet closed: a camera that is still starting is stopped when it arrives
      const video = h('video', { muted: true, autoplay: true, playsInline: true }); video.setAttribute('playsinline', '');
      const box = h('div', { class: 'scanbox photo' }, video);
      const finish = (out, mine) => { if (done) return; done = true; stopCam(); card.querySelectorAll('button, input').forEach(x => (x.disabled = true)); box.remove();
        if (mine) say('me', mine.url ? h('img', { class: 'ai-photo small', src: mine.url, alt: '' }) : mine); setStatus(t('Thinking…')); res(out); };
      const send = img => finish({ blocks: [{ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: img.b64 } }, { type: 'text', text: 'Here is the extra photo.' }] }, img);
      const gallery = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async e => {
        const f = e.target.files[0]; e.target.value = ''; if (!f) return;
        try { send(await fileToJpeg(f)); } catch { toast(t('This photo could not be opened. Try another one, or take a new photo.'), 'warn'); } } });
      const snap = h('button', { class: 'btn primary block', disabled: true, onclick: () => { if (video.videoWidth) send(toJpeg(video, video.videoWidth, video.videoHeight)); } }, t('📷 Take photo'));
      const card = say('ai', h('p', {}, String(question || '')), box, snap,
        h('div', { class: 'row gap' }, h('button', { class: 'btn ghost grow', onclick: () => gallery.click() }, t('From the gallery')), h('button', { class: 'btn ghost grow', onclick: () => finish('The user skipped the extra photo.', t('Skip')) }, t('Skip'))), gallery);
      (async () => {
        try {
          stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } });
          if (done) return stopCam();
          video.srcObject = stream; await video.play().catch(() => {}); snap.disabled = false;
        } catch { box.classList.add('off'); }
      })();
    });

    // ask_user: show the question with answer buttons and a text box; resolves with the answer
    const ask = ({ question, choices }) => new Promise(res => {
      setStatus('');
      const inp = h('input', { type: 'text', maxLength: 120, placeholder: t('Or type your answer'), 'aria-label': t('Your answer') });
      let done = false;
      const answer = a => { if (done || !String(a).trim()) return; done = true; card.querySelectorAll('button, input').forEach(x => (x.disabled = true)); say('me', String(a)); res(String(a)); };
      const card = say('ai', h('p', {}, String(question || '')),
        Array.isArray(choices) && choices.length ? h('div', { class: 'chips' }, choices.slice(0, 6).map(c => h('button', { class: 'chip', onclick: () => answer(c) }, String(c)))) : null,
        h('div', { class: 'row gap' }, inp, h('button', { class: 'btn primary', onclick: () => answer(inp.value) }, t('Send'))));
      inp.addEventListener('keydown', e => { if (e.key === 'Enter') answer(inp.value); });
    });

    // propose_meal: editable rows → Accept / tell what's wrong / new photo
    const propose = input => new Promise((res, rej) => {
      setStatus('');
      const rows = [];
      for (const it of input.items || []) {
        const f = it.food_key ? data.foodByKey.get(it.food_key) : null;
        if (it.food_key && !f) return res({ error: `Unknown food_key "${it.food_key}". Use keys returned by search_foods.` });
        if (f) {
          const pp = !!f.perPortion;
          // "2 slices" of a food weighed in grams: use its typical portion instead of asking the model again
          const amount = pp ? num(it.portions) || 1 : num(it.grams) || (num(it.portions) > 0 && f.portion && f.portion.g ? num(it.portions) * f.portion.g : NaN);
          if (!pp && !(amount >= 1 && amount <= 3000)) return res({ error: `grams for ${it.food_key} must be 1-3000.` });
          rows.push({ f, pp, amount: pp ? Math.min(20, Math.max(0.1, amount)) : Math.round(amount) });
        } else if (it.label && typeof it.label === 'object') {
          const L = it.label, n = labelNutrients(L.per_100g), g = num(it.grams) || (num(it.portions) > 0 && num(L.serving_g) > 0 ? num(it.portions) * num(L.serving_g) : NaN);
          if (!n) return res({ error: 'label.per_100g needs kcal 0-900 and protein, carbs, fat 0-100 g that add up to at most 100 g, and the kcal must fit 4 × protein + 4 × carbs + 9 × fat (per 100 g; use the kcal number, not kJ; leave out values the label does not print).' });
          if (!(g >= 1 && g <= 3000)) return res({ error: 'A label item needs grams 1-3000 (how much the user had).' });
          const name = String(L.name || '').trim().slice(0, 60);
          if (!name) return res({ error: 'A label item needs the product name.' });
          const like = likeFor(name + ' ' + (L.brand || ''), n);
          rows.push({ lab: { name, brand: String(L.brand || '').trim().slice(0, 40), n, pack: num(L.pack_g) > 0 && num(L.pack_g) <= 5000 ? num(L.pack_g) : 0, serving: num(L.serving_g) || 0, barcode: String(L.barcode || ''), icon: iconFor(name, like), full: borrowNutrients(n, like).n }, amount: Math.round(g) });
        } else if (it.estimate_per_100g && it.name) {
          const e = it.estimate_per_100g, g = num(it.grams);
          if (!(g >= 1 && g <= 3000) || !(num(e.kcal) >= 0 && num(e.kcal) <= 900)) return res({ error: 'An estimate item needs grams 1-3000 and kcal 0-900 per 100 g.' });
          const like = it.like_food_key ? data.foodByKey.get(it.like_food_key) : null;
          if (it.like_food_key && !like) return res({ error: `Unknown like_food_key "${it.like_food_key}". Use a key returned by search_foods.` });
          rows.push({ est: { name: String(it.name).slice(0, 60), n: estimateNutrients(e, like) }, amount: Math.round(g) });
        } else return res({ error: 'Every item needs a food_key from search_foods, or a name + estimate_per_100g.' });
      }
      if (!rows.length) return res({ error: 'No items.' });
      const per = r => (r.f ? r.f.n : r.lab ? r.lab.full : r.est.n), mult = r => (r.pp ? r.amount : r.amount / 100);
      const tot = h('div', { class: 'preview five ai-total' }); // the same 5 boxes as the normal amount sheet
      const extra = h('p', { class: 'muted small ai-fibre' });
      const sum = () => {
        const s = { kcal: 0, protein: 0, carbs: 0, fat: 0, fibre: 0 };
        for (const r of rows) if (!r.gone && !r.bad) for (const k in s) s[k] += (per(r)[k] || 0) * mult(r);
        tot.replaceChildren(...[['kcal', t('kcal')], ['protein', t('Protein')], ['carbs', t('Carbs')], ['fat', t('Fat')], ['fibre', t('Fibre')]].map(([k, l]) => h('div', {}, h('b', {}, fmt(s[k] || 0, k === 'fibre' ? 1 : 0)), h('small', {}, k === 'kcal' ? l : l + ' (' + t('g') + ')'))));
        // owner 0.19.1: fibre, vitamins and minerals are logged too — say so where the meal is accepted
        extra.textContent = t('Vitamins and minerals are counted too.'); // fibre has its own box (0.20.0)
      };
      const list = rows.map(r => {
        const inp = numInput(String(r.amount), { inputMode: 'decimal', 'aria-label': t('Amount') });
        const kc = h('b', { class: 'num kc' });
        const upd = () => { // the same limits as the normal amount sheet; an empty or wrong box blocks "Add" (no silent old value)
          const v = r.pp ? num(inp.value) : numK(inp.value);
          r.bad = r.pp ? !(v >= 0.1 && v <= 20) : !(v >= 1 && v <= 5000);
          if (!r.bad) r.amount = r.pp ? v : Math.round(v);
          inp.classList.toggle('bad', r.bad); inp.setAttribute('aria-invalid', r.bad ? 'true' : 'false');
          kc.textContent = r.bad ? '–' : t('{kcal} kcal', { kcal: fmt((per(r).kcal || 0) * mult(r)) }); sum(); };
        inp.addEventListener('input', upd); upd();
        // two lines: the name gets the full width (long Persian names), the amount and kcal below it
        const row = h('div', { class: 'ai-item' },
          h('div', { class: 'row' }, r.f ? h('img', { class: 'px', src: foodIconUrl(r.f), alt: '' }) : r.lab ? h('img', { class: 'px', src: iconUrl(r.lab.icon), alt: '' }) : h('span', { class: 'px ph' }, '≈'),
            h('div', { class: 'grow' }, h('div', { class: 'nm' }, r.f ? foodName(r.f) : r.lab ? [r.lab.name, r.lab.brand ? h('span', { class: 'muted' }, ' · ' + r.lab.brand) : null] : r.est.name),
              r.f ? (r.f.shop ? h('div', { class: 'muted small' }, t('Shop product')) : r.f.custom ? h('div', { class: 'muted small' }, t('Your own food')) : null)
                : r.lab ? h('div', { class: 'muted small' }, t('Read from the label · saved to My foods')) : h('div', { class: 'muted small' }, t('AI estimate (not in the food list)'))),
            h('button', { class: 'round small', 'aria-label': t('Remove'), onclick: () => { r.gone = true; row.remove(); sum(); } }, '✕')),
          h('div', { class: 'row ai-amt' }, inp, h('span', { class: 'muted' }, r.pp ? (portionText(r.f.portion) || t('portions')) : t('grams')), h('span', { class: 'grow' }), kc));
        return row;
      });
      // the AI's name for the whole plate (changeable): 2+ foods are saved as ONE dish under it (tap it later to see the parts)
      const dishIn = h('input', { type: 'text', maxLength: 60, value: String(input.dish_name || '').trim().slice(0, 60), placeholder: t('Name of the dish'), 'aria-label': t('Name of the dish') });
      const fix = h('input', { type: 'text', maxLength: 200, placeholder: t('e.g. "the rice was half that" or "it was chicken, not fish"'), 'aria-label': t('What is wrong?') });
      let acted = false;
      const accept = async () => {
        if (acted) return;
        const wrong = rows.find(r => !r.gone && r.bad);
        if (wrong) return toast(wrong.pp ? t('Enter between 0.1 and 20 portions.') : t('Enter an amount between 1 and 5000 g.'), 'warn');
        const keep = rows.filter(r => !r.gone && r.amount > 0); if (!keep.length) return toast(t('Nothing left to add.'), 'warn');
        acted = true; ended = true;
        const ids = [], dishName = dishIn.value.trim() || t('Meal from a photo'), dish = keep.length > 1 ? { dish: Date.now(), dishName } : {};
        for (const r of keep) if (r.lab) r.f = await saveLabelFood(r.lab); // label products become own foods first, then logged like any food
        for (const r of keep) {
          const e = r.f
            ? { date, meal, foodKey: r.f.key, name: foodName(r.f), grams: r.pp ? Math.round(r.amount * 1000) / 10 : r.amount, n: r.f.n, ...(r.pp ? { unit: 'portion' } : {}), ai: true, ...dish }
            : { date, meal, foodKey: 'q:quick', name: r.est.name, grams: 100, unit: 'quick', n: Object.fromEntries(Object.entries(r.est.n).map(([k, v]) => [k, MAIN.includes(k) ? Math.round(v * r.amount / 100 * 10) / 10 : Math.round(v * r.amount / 100 * 1000) / 1000])), ai: true, ...dish }; // small vitamin amounts (mg, µg) keep 3 decimals
          ids.push(await db.put('foodLog', e));
        }
        messages = []; ctl.abort(); close();
        undoToast(keep.length > 1 ? t('Added "{name}" to {meal}', { name: dishName, meal: tl(meal) }) : tn(1, 'Added {n} food to {meal}', 'Added {n} foods to {meal}', { meal: tl(meal) }), ids); refresh();
        rej(new Stop());
      };
      const change = () => { const v = fix.value.trim(); if (!v || acted) return; acted = true; card.querySelectorAll('button, input').forEach(x => (x.disabled = true)); say('me', v); setStatus(t('Thinking…'));
        res(`The user wants changes: ${v}. Current amounts on screen: ${rows.filter(r => !r.gone).map(r => `${r.f ? r.f.key : r.lab ? 'label "' + r.lab.name + '"' : r.est.name} = ${r.amount}${r.pp ? ' portions' : ' g'}`).join(', ')}. Propose again.`); };
      fix.addEventListener('keydown', e => { if (e.key === 'Enter') change(); });
      const card = say('ai proposal', field(t('Name of the dish'), dishIn), input.note ? h('p', {}, String(input.note)) : null, list, tot, extra,
        h('button', { class: 'btn primary block', onclick: accept }, t('Add to {meal}', { meal: tl(meal) })),
        h('div', { class: 'row gap' }, fix, h('button', { class: 'btn ghost', onclick: change }, t('Send'))),
        h('button', { class: 'link', onclick: restart }, t('Wrong? Take a new photo ›')));
      sum();
    });

    const run = async (name, input) => {
      if (ended) throw new Stop();
      if (name === 'read_skill') return (FOOD_SKILLS[input.name] || {}).text || { error: 'Unknown skill' };
      if (name === 'search_foods') return searchTool(input.query);
      if (name === 'search_products') return productTool(input.query);
      if (name === 'lookup_barcode') return barcodeTool(input.digits);
      if (name === 'ask_photo') return askPhoto(input);
      if (name === 'ask_user') return ask(input);
      if (name === 'propose_meal') return propose(input);
      return { error: 'Unknown tool' };
    };

    messages.push({ role: 'user', content: [
      { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: img.b64 } },
      { type: 'text', text: `Meal: ${meal}. ${note ? `The user's note: "${note}". ` : ''}What is on this photo and how much? Propose it for logging.` },
    ] });
    setStatus(t('Looking at your photo…'));
    runLoop({ model: FOOD_MODEL, system: SYSTEM(), tools: TOOLS, messages, run, signal: ctl.signal, onStatus: n => setStatus(STATUS[n] || '') })
      .then(({ msg }) => {
        if (ended) return;
        setStatus('');
        const text = msg.content.filter(x => x.type === 'text').map(x => x.text).join('\n').trim();
        say('ai', h('p', {}, text || t('I could not find any food on this photo.')), h('button', { class: 'btn primary block', onclick: restart }, t('Take a new photo')));
      })
      .catch(async err => {
        if (err instanceof Stop || ended) return;
        const txt = aiErrorText(err, AnthropicCls()); if (!txt) return;
        setStatus(''); say('ai err', h('p', {}, txt), h('button', { class: 'btn ghost block', onclick: restart }, t('Try again')));
      });
  }, { full: true, onClose: () => { ended = true; ctl.abort(); messages = []; cams.forEach(f => f()); } }); // memory wiped when the sheet closes
}
