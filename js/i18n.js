// App language (owner 0.16.0: "the whole app in Persian" + "make a Danish one as well").
// English text IS the key: t('Add food') looks the text up in data/i18n/<lang>.json and falls back to English, so a
// missing translation never breaks anything. Placeholders: t('{n} of {goal} glasses', { n: 3, goal: 8 }); numbers in vars
// are formatted for the language (Persian digits, Danish decimal comma). Plurals: tn(n, '{n} food', '{n} foods').
// Never put fmt()/t() output into an <input> value: inputs keep plain numbers (String(n)) so they read back correctly.
export const LANGS = [['en', 'English'], ['da', 'Dansk'], ['fa', 'فارسی']];
let code = 'en', dict = {};
const LOCALE = { en: 'en-GB', da: 'da-DK', fa: 'fa-IR-u-ca-gregory-nu-arabext' }; // Persian words + digits, Gregorian dates
export const lang = () => code;
export const locale = () => LOCALE[code] || 'en-GB';
export const rtl = () => code === 'fa';

export async function setLang(c) {
  code = LANGS.some(([k]) => k === c) ? c : 'en';
  dict = {};
  if (code !== 'en') {
    try { const r = await fetch(`data/i18n/${code}.json`); if (r.ok) dict = await r.json(); } catch { /* offline + not cached: English */ }
  }
  const html = document.documentElement;
  html.lang = code; html.dir = rtl() ? 'rtl' : 'ltr';
  return code;
}

const numFmt = (v, d) => (Math.round(v * 10 ** d) / 10 ** d).toLocaleString(locale(), { maximumFractionDigits: d });
// t('Hello {name}', { name }) — numbers are formatted (whole numbers; pass a string for decimals you formatted yourself)
// A key may carry a context after "|" when one English word has two meanings ('Back|button' vs 'Back' = body part):
// English shows the part before "|".
export function t(s, vars) {
  let out = (code !== 'en' && dict[s]) || (s.includes('|') ? s.slice(0, s.indexOf('|')) : s);
  if (vars) out = out.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? (typeof vars[k] === 'number' ? numFmt(vars[k], 0) : String(vars[k])) : m));
  // Persian: a number with its unit ("۶۲۰ kg", "+۱۲۰ kcal", "۲۰ %") is kept together left-to-right (LRI … PDI), or the
  // browser glues the next Persian number to the Latin unit and "مجموع ۶۲۰ kg · ۱ فعالیت" reads like 1620 kg (0.18.1)
  // 0.20.2: a name/path already kept whole with iso() (FSI … PDI) is left alone ("backup-2026-12-06.json" was cut up), and a
  // signed() number followed by its unit ("⁦+۱۱٫۴⁩ kg") is wrapped again WITH the unit (it showed "kg +۱۱٫۴")
  // 0.23.0: an amount already wrapped WITH its unit ("⁦۱۰۰ g⁩" inside "{amount} · last time") is matched with its closing PDI,
  // so it keeps one (Recent rows showed "⁦۱۰۰ g⁩⁩")
  if (code === 'fa') out = out.replace(/\u2068[^\u2068\u2069]*\u2069|[+−-]?\u2066?[+−-]?[۰-۹0-9][۰-۹0-9٫٬,.]*\u2069?(?:\s?(?:kg|kcal|g|mg|µg|ml|cm|mm|L|bpm|%|٪)\u2069?)?/g, m => {
    if (m.startsWith('\u2068')) return m;
    let tail = '';
    if (!m.includes('\u2066') && m.endsWith('\u2069')) { tail = '\u2069'; m = m.slice(0, -1); } // not ours: put it back
    const unit = /\s?(kg|kcal|g|mg|µg|ml|cm|mm|L|bpm|%|٪)$/.test(m);
    if (m.startsWith('\u2066')) return (unit ? '\u2066' + m.replace(/[\u2066\u2069]/g, '').replace(/ /g, '\u00a0') + '\u2069' : m) + tail;
    return (/^[+−-]/.test(m) || unit ? '\u2066' + m.replace(/ /g, '\u00a0') + '\u2069' : m) + tail; // no line break inside "۱۲۴ kg"
  });
  return out;
}
// a word used inside a sentence (meal names): Danish writes it in lower case there ("tilføjet til frokost")
export const tl = s => (code === 'da' ? t(s).toLowerCase() : t(s));
// list separator: Persian uses the Persian comma «،»
// a brand / product name kept in one piece inside a Persian sentence ("Omega-3 900 mg", "Multi Men 50+" got scrambled; 0.20.1)
export const iso = s => (code === 'fa' ? '\u2068' + s + '\u2069' : String(s));
export const sep = () => (code === 'fa' ? '، ' : ', ');
// plural: English needs it; Danish has one/many too; Persian uses the singular after numbers (the translation decides)
export const tn = (n, one, many, vars = {}) => t(n === 1 ? one : many, { n, ...vars });
// Persian/Arabic digits and separators typed on a Persian keyboard → plain digits, so every number field understands them
export const normDigits = s => String(s ?? '')
  .replace(/([۰-۹])\/([۰-۹])/g, '$1٫$2') // «۶۲/۵» is a common way to write 62.5 in Persian
  .replace(/[۰-۹]/g, c => String(c.charCodeAt(0) - 0x06F0)).replace(/[٠-٩]/g, c => String(c.charCodeAt(0) - 0x0660))
  .replace(/[٫،]/g, m => (m === '٫' ? '.' : ',')).replace(/٬/g, '');
