// 🤖 Read a recipe with the AI (0.27.1, owner: "Continue with your later idea of the AI reading a recipe ... make everything easier").
// Input: pasted / typed recipe text and/or a photo (a cookbook page, a screenshot, a handwritten card). Claude Sonnet looks up
// every ingredient in the app's own food list (search_foods), turns cups / spoons / pieces into RAW grams and proposes the
// ingredient list (propose_recipe). Nothing is saved here: the rows go into the recipe editor (js/recipes.js), where the user
// sees "You wrote: …" under each one and can change or remove it before Save. Uses the owner's own API key (js/ai.js).
import { data } from './data.js';
import { FOOD_MODEL, langRule, runLoop, Stop } from './ai.js';
import { searchTool } from './ai-food.js';

const SYSTEM = (food) => `You are the recipe helper inside LifeStyle, a calorie tracker app.
The user is making their own version of "${food}" and gives you a recipe (pasted text and/or a photo). Turn it into a list of
RAW ingredients with grams, matched to foods in the app's food list. The app adds them up per 100 g of the finished food.

How to work:
1. Read every ingredient line (also inside the method text: "fry in 3 tbsp oil" is an ingredient).
2. For each one call search_foods with its name as written AND, if that finds nothing good, plain English or Danish food words
   («لوبیا قرمز» → "kidney beans", "hakket oksekød" → "minced beef"). Pick the RAW / dry / uncooked form (raw rice, dry lentils,
   raw meat, raw vegetables). Canned beans = the canned (drained) food. Use only keys that search_foods returned.
   Never pick per_portion foods (restaurant items). If nothing fits, use food_key null and keep the name as written.
3. Grams (raw, as bought, edible part): use the recipe's grams when given. Otherwise convert, e.g.
   1 cup raw rice 185 g, 1 cup flour 125 g, 1 cup sugar 200 g, 1 cup milk / yogurt / water 245 g, 1 cup cooked beans 175 g,
   1 tbsp oil 13.5 g, 1 tbsp butter 14 g, 1 tbsp tomato paste 16 g, 1 tbsp sugar 12.5 g, 1 tsp salt 6 g, 1 tsp spice 2-3 g,
   1 egg 50 g, 1 medium onion 110 g, 1 medium potato 170 g, 1 medium tomato 120 g, 1 carrot 60 g, 1 garlic clove 3 g,
   1 lemon's juice 45 g, 1 chicken thigh (no bone) 110 g, 1 bunch of herbs 100 g, a handful of herbs 25 g, 1 lb 454 g, 1 oz 28 g.
   Ranges ("2-3 tbsp"): take the middle. "Salt to taste" = 5 g salt. Leave out water and ice (no nutrients) and spices under 3 g.
   If the recipe is per serving and says how many servings, list the WHOLE recipe.
4. finished_g: only when the recipe states the weight of the finished food (rare). Never guess it: the user weighs the pot.
5. Call propose_recipe once with everything. If something is unclear, still propose your best reading: the user checks every line.

Rules:
- ${langRule()} ("written" stays as the recipe wrote it.)
- If the text/photo is not a recipe, say so in one short sentence and stop (no tools).
- Write no other text: the user only sees the proposal.`;

const TOOLS = [
  { name: 'search_foods', description: "Search the app's food list. Returns up to 8 foods with key, name, English name, kcal and protein/carbs/fat per 100 g.",
    input_schema: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'] } },
  { name: 'propose_recipe', description: 'Propose the ingredient list (raw grams) for the user to check in the recipe editor.',
    input_schema: { type: 'object', properties: {
      items: { type: 'array', items: { type: 'object', properties: {
        written: { type: 'string', description: 'the ingredient line as written, e.g. "2 cups basmati rice"' },
        food_key: { type: ['string', 'null'], description: 'key from search_foods, or null when nothing fits' },
        grams: { type: 'number', description: 'raw grams for the WHOLE recipe' },
      }, required: ['written', 'food_key', 'grams'] } },
      servings: { type: ['integer', 'null'], description: 'how many servings the recipe says it makes' },
      finished_g: { type: ['number', 'null'], description: 'weight of the finished food, only if the recipe states it' },
    }, required: ['items'] } },
];

// → { items: [{ key|null, g, written }], servings, finished, said } or throws (aiErrorText shows it)
export async function aiReadRecipe({ food = '', text = '', image = null, signal, onStatus } = {}) {
  const content = [];
  if (image) content.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: image } });
  content.push({ type: 'text', text: text.trim() ? `The recipe:\n${text.trim().slice(0, 12000)}` : 'The recipe is on the photo.' });
  const messages = [{ role: 'user', content }];
  let result = null;
  const run = async (name, input) => {
    if (name === 'search_foods') { const r = searchTool(input.query).filter(x => !x.per_portion); return r.length ? { results: r } : { results: [], hint: 'Nothing found. Try a plainer word (e.g. "lamb", "onion", "rice").' }; }
    if (name === 'propose_recipe') {
      const items = (input.items || []).map(it => {
        const f = it.food_key && data.foodByKey.get(it.food_key);
        const ok = f && f.n && f.n.kcal != null && !f.perPortion;
        const g = typeof it.grams === 'number' && it.grams >= 1 && it.grams <= 20000 ? Math.round(it.grams * 10) / 10 : null;
        return { key: ok ? f.key : null, g, written: String(it.written || '').slice(0, 80) };
      }).filter(x => x.written || x.key);
      if (!items.length) return { error: 'No ingredients in the proposal.' };
      result = { items,
        servings: Number.isInteger(input.servings) && input.servings > 0 && input.servings <= 100 ? input.servings : null,
        finished: typeof input.finished_g === 'number' && input.finished_g >= 10 && input.finished_g <= 50000 ? Math.round(input.finished_g) : null };
      throw new Stop();
    }
    return { error: 'unknown tool' };
  };
  try {
    const { msg } = await runLoop({ model: FOOD_MODEL, system: SYSTEM(food), tools: TOOLS, messages, run, signal, effort: 'low', onStatus });
    const said = (msg.content.find(b => b.type === 'text') || {}).text || '';
    return { items: [], said };
  } catch (e) {
    if (e instanceof Stop && result) return result;
    throw e;
  }
}
