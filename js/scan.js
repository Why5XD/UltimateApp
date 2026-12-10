// Barcode scanner + "my own food" form (numbers from the package label, per 100 g).
// Scanning: the camera reads the barcode (the phone's built-in BarcodeDetector, or the bundled ZXing library
// when the phone has none). The barcode is only a product number, so it is looked up in the user's own foods
// first (works offline), then in Open Food Facts (free product database, needs internet). If it is not there,
// the user types the numbers from the label once and the barcode is remembered with the food.
import { h, add, db, fmt, num, numK } from './core.js';
import { data, customFoodRow, findByBarcode, findShopBarcode, loadShop, iconUrl, iconNameFor, searchFoods, likeFor } from './data.js';
import { sheet, numInput, toast, confirmBox } from './ui.js';
import { nativeVersion, NATIVE_LATEST } from './native.js';
import { t, normDigits, lang } from './i18n.js';

// The lines of a Danish varedeklaration ("næringsdeklaration"), in the same order.
export const LABEL = [
  ['kcal', 'Energy', 'Energi', 'kcal'],
  ['fat', 'Fat', 'Fedt', 'g'],
  ['satFat', 'of which saturates', 'heraf mættede fedtsyrer', 'g'],
  ['carbs', 'Carbohydrate', 'Kulhydrat', 'g'],
  ['sugar', 'of which sugars', 'heraf sukkerarter', 'g'],
  ['fibre', 'Fibre', 'Kostfibre', 'g'],
  ['protein', 'Protein', 'Protein', 'g'],
  ['salt', 'Salt', 'Salt', 'g'],
];
const OFF_FIELDS = 'product_name,product_name_da,product_name_en,generic_name,brands,product_quantity,product_quantity_unit,categories_tags,nutriments';

/* ---------- Camera scanner ---------- */
const loadScript = src => new Promise((res, rej) => {
  if (window.ZXing) return res();
  const s = h('script', { src }); s.onload = res; s.onerror = rej; document.head.append(s);
});

// Returns a function frame -> barcode text ('' when none is seen).
async function makeReader(video) {
  if ('BarcodeDetector' in window) {
    try {
      const have = await window.BarcodeDetector.getSupportedFormats();
      const formats = ['ean_13', 'ean_8', 'upc_a', 'upc_e'].filter(f => have.includes(f));
      if (formats.length) {
        const d = new window.BarcodeDetector({ formats });
        return async () => { const r = await d.detect(video); return r.length ? r[0].rawValue : ''; };
      }
    } catch { /* fall back to ZXing */ }
  }
  await loadScript('js/lib/zxing.min.js');
  const Z = window.ZXing;
  const hints = new Map();
  hints.set(Z.DecodeHintType.POSSIBLE_FORMATS, [Z.BarcodeFormat.EAN_13, Z.BarcodeFormat.EAN_8, Z.BarcodeFormat.UPC_A, Z.BarcodeFormat.UPC_E]);
  hints.set(Z.DecodeHintType.TRY_HARDER, true);
  const reader = new Z.MultiFormatReader(); reader.setHints(hints);
  const cv = document.createElement('canvas'), g = cv.getContext('2d', { willReadFrequently: true });
  return async () => {
    const vw = video.videoWidth, vh = video.videoHeight;
    if (!vw) return '';
    // the middle band of the picture, where the aiming box is
    const sh = vh * 0.5, w = Math.min(vw, 960);
    cv.width = w; cv.height = Math.round(sh * w / vw);
    g.drawImage(video, 0, (vh - sh) / 2, vw, sh, 0, 0, cv.width, cv.height);
    try { return reader.decode(new Z.BinaryBitmap(new Z.HybridBinarizer(new Z.HTMLCanvasElementLuminanceSource(cv)))).getText(); } catch { return ''; }
  };
}

// Opens the camera; resolves with the barcode digits, or null when closed.
export function scanSheet() {
  return new Promise(resolve => {
    let stream = null, timer = 0, finished = false, closeSheet = () => {};
    const stop = () => { clearTimeout(timer); if (stream) stream.getTracks().forEach(t => t.stop()); stream = null; };
    const finish = code => { if (finished) return; finished = true; stop(); resolve(code); closeSheet(); };

    closeSheet = sheet(t('Scan barcode'), b => {
      const video = h('video', { muted: true, autoplay: true, playsInline: true });
      video.setAttribute('playsinline', '');
      const box = h('div', { class: 'scanbox' }, video, h('i', { class: 'aim' }));
      const msg = h('p', { class: 'muted center' }, t('Starting the camera…'));
      const tools = h('div', { class: 'row gap center-row' });
      add(b, box, msg, tools,
        h('button', { class: 'btn ghost block', onclick: () => typeCode(finish) }, t('Type the barcode numbers instead')));

      const fail = text => { box.classList.add('off'); msg.className = 'warnline center'; msg.textContent = text; };
      (async () => {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return fail(t('This browser cannot use the camera. Type the barcode numbers instead.'));
        try {
          stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } } });
        } catch (e) {
          if (nativeVersion() && nativeVersion() < NATIVE_LATEST) return fail(t('To scan inside the LifeStyle app, install the newest version of the app first: gear icon → About → "Update the Android app". Until then you can type the barcode numbers.'));
          return fail(e && e.name === 'NotAllowedError'
            ? t('LifeStyle may not use the camera. Allow the camera in your phone\'s settings for this app, then try again. Or type the barcode numbers.')
            : t('The camera could not start. Close other apps that use the camera and try again, or type the barcode numbers.'));
        }
        if (finished) return stop();
        video.srcObject = stream;
        await video.play().catch(() => {});
        const track = stream.getVideoTracks()[0];
        const caps = track.getCapabilities ? track.getCapabilities() : {};
        if (caps.focusMode && caps.focusMode.includes('continuous')) track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {});
        // Flashlight (owner 0.17.2: "add a flash ... when it's dark"). Many Android phones only report the torch a moment
        // after the camera shows its first picture (or after an ImageCapture is made), so ask again a few times. The button
        // is always shown: when the phone says no, a tap explains it instead of the button being missing.
        let on = false, torchOk = !!caps.torch, switching = false;
        const fl = h('button', { class: 'chip torch', 'aria-pressed': 'false', onclick: async () => {
          if (!torchOk) return toast(t('This phone does not let the app turn on the flashlight here. Turn on more light, or type the barcode numbers.'), 'warn');
          if (switching) return; switching = true; const want = !on; // a quick double tap must not get out of step with the light
          try { await track.applyConstraints({ advanced: [{ torch: want }] }); on = want; }
          catch { switching = false; return toast(t('The flashlight could not be turned on.'), 'warn'); }
          switching = false;
          fl.classList.toggle('on', on); fl.setAttribute('aria-pressed', String(on)); fl.textContent = on ? t('🔦 Light off') : t('🔦 Light on');
        } }, t('🔦 Light on'));
        tools.append(fl);
        (async () => {
          for (const wait of [0, 400, 1200, 2500]) {
            if (torchOk || finished) return;
            await new Promise(r => setTimeout(r, wait));
            try { if (wait === 400 && window.ImageCapture) await new ImageCapture(track).getPhotoCapabilities(); } catch { /* not supported */ }
            const c = track.getCapabilities ? track.getCapabilities() : {};
            if (c.torch) torchOk = true;
          }
          if (!torchOk) fl.classList.add('dim');
        })();
        msg.textContent = t('Point the camera at the barcode on the package.');
        let read;
        try { read = await makeReader(video); } catch { return fail(t('The barcode reader could not load. Type the barcode numbers instead.')); }
        // the same number twice in a row before accepting it, so a blurry frame can't give a wrong product
        let last = '';
        const tick = async () => {
          if (finished) return;
          let code = '';
          try { code = await read(); } catch { /* next frame */ }
          if (code && /^\d{8,14}$/.test(code)) {
            if (code === last) { if (navigator.vibrate) navigator.vibrate(60); return finish(code); }
            last = code;
          }
          timer = setTimeout(tick, 120);
        };
        tick();
      })();
    }, { full: true, onClose: () => { stop(); if (!finished) { finished = true; resolve(null); } } });
  });
}

function typeCode(finish) {
  sheet(t('Type the barcode'), (b, close) => {
    const inp = h('input', { type: 'text', inputMode: 'numeric', autocomplete: 'off', placeholder: t('e.g. 5701234567890'), maxLength: 24 }); // spaces as printed on the pack are allowed
    const go = () => {
      const code = normDigits(inp.value).replace(/\D/g, ''); // Persian digits too
      if (code.length < 8) return toast(t('A barcode has 8 or 13 digits (the numbers under the stripes).'), 'warn');
      close(); finish(code);
    };
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
    add(b, h('p', { class: 'muted' }, t('Type the numbers printed under the stripes.')), inp, h('button', { class: 'btn primary block', onclick: go }, t('Find product')));
    setTimeout(() => inp.focus(), 250);
  });
}

/* ---------- Looking a barcode up ---------- */
const round = (v, d = 1) => Math.round(v * 10 ** d) / 10 ** d;

// Turns an Open Food Facts product into our fields. Only per-100 g values are used.
export function fromOff(p) {
  const n = p.nutriments || {};
  const get = k => { const v = n[k + '_100g']; return v === '' || v == null || !Number.isFinite(+v) ? null : +v; };
  const per100g = {};
  let kcal = get('energy-kcal');
  if (kcal == null) { const kj = get('energy-kj') ?? get('energy'); if (kj != null) kcal = kj / 4.184; }
  if (kcal != null) per100g.kcal = Math.round(kcal);
  const map = { fat: 'fat', satFat: 'saturated-fat', carbs: 'carbohydrates', sugar: 'sugars', fibre: 'fiber', protein: 'proteins', salt: 'salt' };
  for (const [k, off] of Object.entries(map)) { const v = get(off); if (v != null) per100g[k] = round(v, k === 'salt' ? 2 : 1); }
  if (per100g.salt == null && get('sodium') != null) per100g.salt = round(get('sodium') * 2.5, 2);
  const unit = String(p.product_quantity_unit || 'g').toLowerCase(), q = +p.product_quantity;
  return {
    name: String(p.product_name_da || p.product_name || p.product_name_en || p.generic_name || '').trim().slice(0, 60),
    brand: String(p.brands || '').split(',')[0].trim().slice(0, 40),
    per100g,
    pack: (unit === 'g' || unit === 'ml') && q > 0 && q <= 5000 ? Math.round(q) : 0,
    cats: (p.categories_tags || []).map(t => t.replace(/^[a-z]{2}:/, '').replace(/-/g, ' ')),
  };
}

// { mine } (already saved), { off } (found online), or { missing | offline | error: true }
export async function lookupBarcode(code) {
  const mine = findByBarcode(code);
  if (mine) return { mine };
  if (navigator.onLine === false) return { offline: true };
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 10000);
  try {
    const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=${OFF_FIELDS}`, { signal: ctl.signal });
    if (r.status === 404) return { missing: true };
    if (!r.ok) return { error: true };
    const j = await r.json();
    if (j.status !== 1 || !j.product) return { missing: true };
    return { off: fromOff(j.product) };
  } catch { return { error: true }; } finally { clearTimeout(t); }
}

/* ---------- Icons ---------- */
// A pixel icon that fits the food: from the product's categories (most specific first), then from a
// matching everyday food (understands Danish names like "skyr"), then from English words in the name.
export function suggestIcon(name, cats = []) {
  const ic = data.icons; if (!ic) return '';
  const fromText = text => {
    for (const [w, icon] of ic.keywords || []) if (text.includes(w) && ic.icons[icon]) return icon;
    const words = text.split(/[^a-z]+/);
    return Object.keys(ic.icons).find(n => words.includes(n) || words.includes(n + 's')) || '';
  };
  for (const c of [...cats].reverse()) { const hit = fromText(c.toLowerCase()); if (hit) return hit; }
  const toks = String(name).toLowerCase().split(/[^a-z0-9æøåé]+/).filter(t => t.length > 3).sort((a, b) => b.length - a.length);
  for (const t of toks) { const f = searchFoods(t, 3, true).find(x => !x.custom); if (f) return iconNameFor(f); }
  return fromText(String(name).toLowerCase()) || ic.default;
}

function pickIcon(current, done) {
  sheet(t('Choose icon'), (b, close) => {
    const q = h('input', { type: 'search', placeholder: t('Search icons (in English, e.g. milk)'), autocomplete: 'off' });
    const grid = h('div', { class: 'icongrid' });
    const names = Object.keys(data.icons.icons).sort();
    const draw = () => {
      const s = q.value.trim().toLowerCase();
      const list = names.filter(n => !s || n.includes(s));
      grid.replaceChildren(...list.map(n => h('button', { class: 'ic' + (n === current ? ' on' : ''), 'aria-label': n, onclick: () => { close(); done(n); } },
        h('img', { class: 'px', src: iconUrl(n), alt: '' }), h('small', {}, n))));
      if (!list.length) grid.append(h('p', { class: 'muted' }, t('No icon with that name.')));
    };
    q.addEventListener('input', draw);
    add(b, q, grid); draw();
  }, { full: true });
}

/* ---------- The own-food form ---------- */
// rec: a saved customFoods record to edit. start: values to begin with (from Open Food Facts).
// done(row) runs after saving (row = the food) or deleting (row = null); onCancel when closed without saving.
export function foodForm({ rec = null, start = {}, barcode = '', note = '', onCancel } = {}, done) {
  const v = rec ? { ...rec, per100g: { ...rec.per100g } } : { name: start.name || '', brand: start.brand || '', per100g: { ...(start.per100g || {}) }, pack: start.pack || 0, barcode, icon: '', ...(start.portion ? { portion: start.portion } : {}) }; // a shop copy keeps its serving ("1 portion (30 g)")
  let icon = v.icon || suggestIcon(v.name, start.cats || []), iconChosen = !!v.icon, saved = false;
  sheet(rec ? t('Edit my food') : t('My own food'), (b, close) => {
    const nm = h('input', { type: 'text', value: v.name, placeholder: t('e.g. Skyr vanilla'), maxLength: 60 });
    const br = h('input', { type: 'text', value: v.brand || '', placeholder: t('Optional, e.g. Arla'), maxLength: 40 });
    const img = h('img', { class: 'px big', alt: '' });
    const drawIcon = () => { img.src = iconUrl(icon); };
    nm.addEventListener('change', () => { if (!iconChosen) { icon = suggestIcon(nm.value, start.cats || []); drawIcon(); } });
    const inputs = {};
    const lines = LABEL.map(([k, en, da, unit]) => {
      inputs[k] = numInput(v.per100g[k] ?? '', { 'aria-label': t('{label} ({unit} per 100 g)', { label: t(en), unit }) });
      return h('label', { class: 'lrow' + (en.startsWith('of which') ? ' sub' : '') },
        h('span', {}, t(en), lang() === 'da' ? null : h('small', {}, da)), inputs[k], h('em', {}, unit)); // the Danish label words help when the app is not in Danish
    });
    const pack = numInput(v.pack || '', { placeholder: t('optional'), 'aria-label': t('Package size in grams') });
    const warn = h('p', { class: 'warnline' });
    const codeLine = h('p', { class: 'muted small' });
    const drawCode = () => { codeLine.textContent = v.barcode ? t('Barcode {code}', { code: v.barcode }) : ''; };
    const check = () => {
      const g = k => num(inputs[k].value);
      const kc = g('kcal'), est = 4 * g('protein') + 4 * g('carbs') + 9 * g('fat') + 2 * g('fibre');
      let w = '';
      if (g('satFat') > g('fat') + 0.05) w = t('Saturated fat is part of the fat, so it can\'t be bigger than the fat.');
      else if (g('sugar') > g('carbs') + 0.05) w = t('Sugars are part of the carbohydrate, so they can\'t be bigger than the carbohydrate.');
      else if (kc && est > 20 && Math.abs(kc - est) > Math.max(30, est * 0.25)) w = t('Check the numbers: the fat, carbs and protein add up to about {est} kcal, not {kcal}.', { est: fmt(est), kcal: fmt(kc) }) + (kc > est * 3 ? ' ' + t('Did you type the kJ number? Use the kcal number.') : '');
      warn.textContent = w;
    };
    Object.values(inputs).forEach(i => i.addEventListener('input', check));

    let busy = false;
    const save = async () => {
      const name = nm.value.trim();
      if (!name) return toast(t('Give the food a name.'), 'warn');
      if (!inputs.kcal.value.trim()) return toast(t('Type the energy (kcal) from the label.'), 'warn');
      if (busy) return; // double tap must not make two own foods
      const per100g = { ...(rec ? rec.per100g : {}) }; // keep nutrients the form does not show (vitamins of a recipe)
      // a typo ("2o0", "abc") must not be saved as 2 or 0: only plain numbers like 12, 0,5 or ۱۲٫۵
      const bad = [...LABEL.map(([k]) => inputs[k].value), pack.value].map(x => normDigits(x).trim()).find(x => x !== '' && !/^\d+([.,]\d+)*$/.test(x.replace(/\s/g, '')));
      if (bad != null) return toast(t('"{text}" is not a number. Check the label and type only the number.', { text: bad }), 'warn');
      for (const [k] of LABEL) { const t = inputs[k].value.trim(); if (t !== '') per100g[k] = num(t); else delete per100g[k]; } // empty = "no data", not 0
      if (Object.values(per100g).some(x => !(x >= 0))) return toast(t('Numbers can\'t be negative.'), 'warn');
      if (per100g.kcal > 900) return toast(t('More than 900 kcal per 100 g is not possible. Check the label (kcal, not kJ).'), 'warn');
      if (['protein', 'carbs', 'fat'].some(k => per100g[k] > 100)) return toast(t('Protein, carbs and fat can\'t be more than 100 g per 100 g.'), 'warn');
      if (numK(pack.value) < 0) return toast(t('The package size can\'t be negative.'), 'warn');
      busy = true;
      const out = { ...(rec || {}), name, brand: br.value.trim(), per100g, pack: Math.round(numK(pack.value)) || 0, barcode: v.barcode || '', icon, ...(v.portion ? { portion: v.portion } : {}) };
      const like = likeFor(name + ' ' + br.value.trim(), per100g); // 0.22.0: lends the fibre / vitamins & minerals a label doesn't list
      if (like) out.like = like.key; else delete out.like;
      out.id = await db.put('customFoods', out);
      const row = customFoodRow(out);
      const i = data.foods.findIndex(f => f.key === row.key);
      if (i >= 0) data.foods[i] = row; else data.foods.push(row);
      data.foodByKey.set(row.key, row);
      saved = true; close(); toast(rec ? t('Food saved') : t('Saved "{name}" to My own foods', { name }));
      done && done(row);
    };
    const del = async () => {
      if (!await confirmBox(t('Delete "{name}" from your own foods? Food you already logged stays in your diary.', { name: rec.name }))) return;
      await db.del('customFoods', rec.id);
      data.foods = data.foods.filter(f => f.key !== 'c:' + rec.id);
      data.foodByKey.delete('c:' + rec.id);
      saved = true; close(); toast(t('Food deleted'));
      done && done(null);
    };
    const linkCode = async () => {
      const code = await scanSheet(); if (!code) return;
      const other = findByBarcode(code);
      if (other && (!rec || other.id !== rec.id)) return toast(t('That barcode already belongs to "{name}".', { name: other.en }), 'warn');
      v.barcode = code; drawCode(); toast(t('Barcode added. Save to keep it.'));
    };

    drawIcon(); drawCode();
    add(b,
      note ? h('p', { class: 'note' }, note) : null,
      h('div', { class: 'row gap' },
        h('button', { class: 'iconpick', 'aria-label': t('Change icon'), onclick: () => pickIcon(icon, n => { icon = n; iconChosen = true; drawIcon(); }) }, img, h('small', {}, t('Change'))),
        h('div', { class: 'grow' }, h('label', { class: 'field' }, h('span', {}, t('Name')), nm))),
      h('label', { class: 'field' }, h('span', {}, t('Brand')), br),
      h('h3', {}, t('Per 100 g (from the label)')),
      h('div', { class: 'label-box' }, lines),
      warn,
      h('label', { class: 'lrow' }, h('span', {}, t('Package size'), h('small', {}, 'Nettovægt / Indhold')), pack, h('em', {}, 'g')),
      codeLine,
      h('div', { class: 'row gap' },
        rec ? h('button', { class: 'btn danger', onclick: del }, t('Delete')) : null,
        h('button', { class: 'btn primary grow', onclick: save }, rec ? t('Save') : t('Save food'))),
      v.barcode ? null : h('button', { class: 'link', onclick: linkCode }, t('Add a barcode, so scanning finds this food ›')),
      start.fromOff ? h('p', { class: 'muted small' }, t('Product data from Open Food Facts (openfoodfacts.org, ODbL).')) : null);
    check();
  }, { full: true, onClose: () => { if (!saved && onCancel) onCancel(); } });
}

/* ---------- Whole flow: scan → find → check/type the numbers ---------- */
// Resolves with the food row to log, or null.
export async function scanFood() {
  const code = await scanSheet();
  if (!code) return null;
  const mine = findByBarcode(code);
  if (mine) return mine;
  // Danish shop products are in the app itself: found straight away, also without internet
  await loadShop();
  const shop = findShopBarcode(code);
  if (shop) return shop;
  let cancelled = false;
  const closeBusy = sheet(t('Looking up'), b => add(b,
    h('p', { class: 'lead center' }, t('Looking up the barcode…')), h('p', { class: 'muted center' }, code)), { onClose: () => { cancelled = true; } });
  const r = await lookupBarcode(code);
  if (cancelled) return null;
  closeBusy();
  let start = {}, note;
  if (r.off) {
    start = { ...r.off, fromOff: true };
    const has = Object.keys(r.off.per100g).length;
    const name = r.off.name;
    note = has ? (name ? t('Found "{name}". Check the numbers against the label on the package, fix any that are wrong, then save.', { name }) : t('Found. Check the numbers against the label on the package, fix any that are wrong, then save.'))
      : name ? t('Found "{name}", but without nutrition numbers. Type them from the label (per 100 g).', { name }) : t('Found the product, but without nutrition numbers. Type them from the label (per 100 g).');
  } else if (r.offline) note = t('No internet right now, so the barcode can\'t be looked up. Type the numbers from the label (per 100 g). Next time you scan it, it is found straight away.');
  else if (r.error) note = t('The product database didn\'t answer. Type the numbers from the label (per 100 g), or close this and scan again later.');
  else note = t('This product isn\'t in the database yet. Type the numbers from the label (per 100 g) once. Next time you scan it, it is found straight away.');
  return new Promise(res => foodForm({ start, barcode: code, note, onCancel: () => res(null) }, row => res(row)));
}

// Edit a saved own food (by its food row).
export async function editOwnFood(row, done) {
  const rec = await db.get('customFoods', row.id);
  if (!rec) return toast(t('This food was deleted.'), 'warn');
  foodForm({ rec }, done);
}
