// AI helpers (owner 0.19.0: "take a picture ... it analyzes it ... asks you some questions" + "a coach that you can talk to").
// The app calls the Claude API straight from the phone with the OWNER'S OWN API key (paid from the API credit of the owner's
// account). The key is kept ONLY in this phone's localStorage — never in the website, the code, IndexedDB or backups.
// The official SDK (@anthropic-ai/sdk, Apache-2.0) is bundled once into js/lib/anthropic-sdk.mjs (tools/ai/build-sdk.sh) and
// loaded only when an AI feature is used. Conversations live in memory only: closing a sheet forgets them.
import { h, add } from './core.js';
import { sheet, field, toast } from './ui.js';
import { t, lang } from './i18n.js';

const KEY = 'lifestyle.aiKey', USAGE = 'lifestyle.aiUsage';
export const FOOD_MODEL = 'claude-sonnet-5-5';  // owner's pick (0.19.0): better at recognising food than Haiku; ~1 cent a photo
export const COACH_MODEL = 'claude-opus-5-5';   // the coach you talk to
// $ per million tokens (input, output, cache read) — for the "used this month" line in Settings (an estimate)
const PRICES = { 'claude-haiku-5-5': [0.10, 0.50, 0.01], 'claude-sonnet-5-5': [2, 10, 0.10], 'claude-opus-5-5': [4, 20, 0.20] };

export const aiKey = () => { try { return localStorage.getItem(KEY) || ''; } catch { return ''; } };
export const setAiKey = k => { try { if (k) localStorage.setItem(KEY, k); else localStorage.removeItem(KEY); } catch { /* private mode */ } };
export const hasAiKey = () => !!aiKey();

// The language the AI must write in = the app's language
export const LANG_NAME = { en: 'English', da: 'Danish (dansk)', fa: 'Persian (Farsi, فارسی, everyday Iranian Persian, polite شما form)' };
export const langRule = () => `Always write to the user in ${LANG_NAME[lang()] || 'English'} — every question, answer, note and choice you show. ` +
  'Food and exercise names returned by the tools are already in that language: use them as given.';

let sdk = null;
export async function aiClient() {
  if (!sdk) sdk = await import('./lib/anthropic-sdk.mjs');
  return { Anthropic: sdk.Anthropic, client: new sdk.Anthropic({ apiKey: aiKey(), dangerouslyAllowBrowser: true, maxRetries: 2 }) };
}

/* ---------- what it cost (an estimate, per phone) ---------- */
export function addUsage(model, u) {
  if (!u) return;
  const [pin, pout, pcache] = PRICES[model] || PRICES[COACH_MODEL];
  const usd = ((u.input_tokens || 0) * pin + (u.cache_creation_input_tokens || 0) * pin * 1.25 + (u.cache_read_input_tokens || 0) * pcache + (u.output_tokens || 0) * pout) / 1e6;
  const month = new Date().toISOString().slice(0, 7);
  try {
    const cur = JSON.parse(localStorage.getItem(USAGE) || '{}');
    const next = cur.month === month ? { month, usd: (cur.usd || 0) + usd, n: (cur.n || 0) + 1 } : { month, usd, n: 1 };
    localStorage.setItem(USAGE, JSON.stringify(next));
  } catch { /* fine */ }
}
export function usageThisMonth() {
  try { const u = JSON.parse(localStorage.getItem(USAGE) || '{}'); return u.month === new Date().toISOString().slice(0, 7) ? u : { usd: 0, n: 0 }; } catch { return { usd: 0, n: 0 }; }
}

/* ---------- friendly errors (typed SDK errors, never message matching) ---------- */
export class Refused extends Error {}
export class Stop extends Error {} // a tool ends the conversation on purpose (meal accepted, new photo)
export const AnthropicCls = () => (sdk ? sdk.Anthropic : null);
export function aiErrorText(err, Anthropic) {
  if (err instanceof Refused) return t('Claude could not help with this request. Try a different photo or question.');
  if (Anthropic && err instanceof Anthropic.AuthenticationError) return t('The API key was not accepted. Check it in Settings → AI helpers.');
  if (Anthropic && err instanceof Anthropic.PermissionDeniedError) return t('This API key may not use this model. Check your account on platform.claude.com.');
  if (Anthropic && err instanceof Anthropic.RateLimitError) return t('Too many requests right now. Wait a minute and try again.');
  if (Anthropic && err instanceof Anthropic.APIConnectionError) return t('No connection to Claude. The AI helpers need internet.');
  if (Anthropic && err instanceof Anthropic.APIUserAbortError) return '';
  if (Anthropic && err instanceof Anthropic.APIError) return t('Claude could not answer (error {code}). If it keeps happening, check your API credit on platform.claude.com.', { code: String(err.status || '?') });
  if (!navigator.onLine) return t('No connection to Claude. The AI helpers need internet.');
  return t('Something went wrong talking to Claude. Try again.');
}

/* ---------- the conversation loop with tools (manual loop: tools may wait for the user) ----------
   run(name, input) → string result (or { error }) ; onText(delta) streams the visible text (coach) ;
   onStatus(name, input) tells the screen what the AI is doing. Returns the final Message. */
export async function runLoop({ model, system, tools, messages, run, onText, onStatus, effort = 'medium', signal, fallbacks = false }) {
  const { Anthropic, client } = await aiClient();
  for (let turn = 0; turn < 24; turn++) {
    const params = { model, max_tokens: onText ? 32000 : 16000, system, tools, messages, output_config: { effort }, cache_control: { type: 'ephemeral' } };
    let msg;
    if (onText) {
      // Claude Opus 5.5: a server-side fallback answers when a safety check declines (beta, opted in by default)
      const open = fb => (fb
        ? client.beta.messages.stream({ ...params, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' }, { signal })
        : client.messages.stream(params, { signal }));
      let stream = open(fallbacks), got = false;
      stream.on('text', d => { got = true; onText(d); });
      try { msg = await stream.finalMessage(); }
      catch (err) {
        // safety net: if the fallback option itself is refused (400 before any text), ask again without it
        if (!(fallbacks && !got && err instanceof Anthropic.BadRequestError)) throw err;
        fallbacks = false; stream = open(false); stream.on('text', d => onText(d)); msg = await stream.finalMessage();
      }
    } else {
      msg = await client.messages.create(params, { signal });
    }
    addUsage(model, msg.usage);
    if (msg.stop_reason === 'refusal') throw new Refused();
    messages.push({ role: 'assistant', content: msg.content }); // the whole content (thinking / fallback blocks included)
    if (msg.stop_reason === 'pause_turn') continue;
    if (msg.stop_reason === 'max_tokens') throw new Error('max_tokens');
    const uses = msg.content.filter(b => b.type === 'tool_use');
    if (msg.stop_reason !== 'tool_use' || !uses.length) return { msg, Anthropic };
    const results = [];
    for (const u of uses) {
      onStatus && onStatus(u.name, u.input);
      let out;
      try { out = await run(u.name, u.input || {}); } catch (e) { if (e instanceof Stop) throw e; out = { error: String(e && e.message || e) }; }
      const isErr = out && typeof out === 'object' && 'error' in out;
      // { blocks: [...] }: content blocks as they are (0.22.0: a second photo, e.g. the nutrition label, goes back as an image)
      results.push({ type: 'tool_result', tool_use_id: u.id, content: typeof out === 'string' ? out : out && Array.isArray(out.blocks) ? out.blocks : JSON.stringify(out), ...(isErr ? { is_error: true } : {}) });
    }
    messages.push({ role: 'user', content: results }); // every tool result of the turn in ONE message
  }
  throw new Error('too many steps');
}

/* ---------- tiny, safe text renderer for AI replies (escape first; **bold** and "- " lists only) ---------- */
export function renderReply(el, text) {
  const esc = s => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const lines = esc(text).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').split('\n');
  let html = '', inList = false;
  for (const l of lines) {
    const m = l.match(/^\s*(?:[-•*]|\d+[.)])\s+(.*)$/);
    if (m) { if (!inList) { html += '<ul>'; inList = true; } html += `<li>${m[1]}</li>`; continue; }
    if (inList) { html += '</ul>'; inList = false; }
    html += l.trim() ? `<p>${l.replace(/^#+\s*/, '')}</p>` : '';
  }
  if (inList) html += '</ul>';
  el.innerHTML = html;
}

/* ---------- set up the key (Settings → AI helpers, or the first time an AI button is tapped) ---------- */
export function aiKeySheet(after) {
  sheet(t('AI helpers'), (b, close) => {
    const inp = h('input', { type: 'password', autocomplete: 'off', spellcheck: false, placeholder: 'sk-ant-…', 'aria-label': t('Your API key') });
    let busy = false;
    const save = async () => {
      const k = inp.value.trim();
      if (!/^sk-ant-[\w-]{20,}$/.test(k)) return toast(t('That does not look like an API key. It starts with "sk-ant-".'), 'warn');
      if (busy) return; busy = true; btn.textContent = t('Checking the key…');
      setAiKey(k);
      try { const { client } = await aiClient(); await client.models.retrieve(FOOD_MODEL); }
      catch (err) { busy = false; btn.textContent = t('Save key'); const txt = aiErrorText(err, AnthropicCls()); setAiKey(''); return toast(txt || t('The key could not be checked.'), 'warn'); }
      close(); toast(t('Key saved. The AI helpers are ready.')); after && after();
    };
    const btn = h('button', { class: 'btn primary block', onclick: save }, t('Save key'));
    add(b,
      h('p', {}, t('The food photo and the coach chat use Claude through your own API key. The cost comes from your API credit (a food photo is about 1 US cent, a talk with the coach about 10-40 cents).')),
      h('ol', { class: 'steps' },
        h('li', {}, t('Open platform.claude.com and sign in (the account linked to your Claude plan).')),
        h('li', {}, t('Go to API keys → Create key, and copy it.')),
        h('li', {}, t('Paste it here and tap Save key.'))),
      field(t('Your API key'), inp, t('Kept only on this phone. It is never put in backups or sent anywhere except to Claude.')),
      btn,
      h('p', { class: 'muted small' }, t('Tip: set a monthly spend limit on platform.claude.com. If you lose your phone, delete the key there.')));
    setTimeout(() => inp.focus(), 250);
  }, { full: true });
}
