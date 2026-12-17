// Recipes: ingredients (weighed raw) + the total weight of the finished dish.
// Per-100 g values = sum of ingredients ÷ cooked weight (FAO/INFOODS "mixed method", no retention factors).
import { useEffect, useState } from 'preact/hooks';
import { foods } from '../foods.ts';
import { store, uid, version, type FoodSnap, type MyFood } from '../store.ts';
import { recipePer100, sumItems, round, fmt } from '../../shared/nutrition.ts';
import { NUTRIENT_BY_KEY } from '../../shared/nutrients.ts';
import type { SearchHit } from '../../shared/search.ts';
import { go, say, snapFromDb, snapFromMy, SOURCE_SHORT } from '../util.ts';
import { Badge, Field, NutrientTable } from '../ui.tsx';

export function RecipesView({ params }: { params: Record<string, string> }) {
  const [list, setList] = useState<MyFood[]>([]);
  const v = version.value;
  useEffect(() => { store.myFoods().then((f) => setList(f.filter((x) => x.kind === 'recipe'))); }, [v]);
  return (
    <div class="page">
      <h1>Recipes</h1>
      <button class="primary" onClick={() => go('/recipe/new', params)}>+ New recipe</button>
      {list.map((r) => (
        <div class="row" onClick={() => go('/food/' + encodeURIComponent('my:' + r.id), params)}>
          <div class="rn"><span>{r.name}</span><small>{r.recipe?.ingredients.length} ingredients · {r.recipe?.cookedWeightG} g cooked</small></div>
          <div class="rv"><small>{r.per100.energy != null ? round(r.per100.energy) + ' kcal/100 g' : 'no kcal data'}</small><button onClick={(e) => { e.stopPropagation(); go('/recipe/' + r.id, params); }}>Edit</button></div>
        </div>
      ))}
      {!list.length && <p class="hint">Make a recipe once (e.g. your chili or overnight oats), weigh the whole pot when done, then log grams of the finished dish.</p>}
    </div>
  );
}

export function RecipeEditView({ id, params }: { id: string; params: Record<string, string> }) {
  const [name, setName] = useState('');
  const [items, setItems] = useState<{ food: FoodSnap; grams: number }[]>([]);
  const [cooked, setCooked] = useState('');
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [mine, setMine] = useState<MyFood[]>([]);
  const [existing, setExisting] = useState<MyFood | null>(null);

  useEffect(() => {
    store.myFoods().then((f) => setMine(f.filter((x) => x.kind !== 'recipe' || x.id !== id)));
    if (id !== 'new') store.myFood(id).then((r) => {
      if (!r?.recipe) return;
      setExisting(r); setName(r.name); setItems(r.recipe.ingredients); setCooked(String(r.recipe.cookedWeightG));
    });
  }, [id]);
  useEffect(() => {
    const t = setTimeout(() => (q.trim().length >= 3 ? foods.search(q, 12).then(setHits).catch(() => setHits([])) : setHits([])), 200);
    return () => clearTimeout(t);
  }, [q]);

  async function addDb(h: SearchHit) {
    const f = await foods.food(h.id);
    if (!f) return;
    const g = Number(prompt(`Grams of "${f.name_en}" (weighed as you put it in, e.g. raw)`, '100'));
    if (g > 0) setItems([...items, { food: snapFromDb(f), grams: g }]);
    setQ(''); setHits([]);
  }
  function addMy(f: MyFood) {
    const g = Number(prompt(`Grams of "${f.name}"`, String(f.servingG ?? 100)));
    if (g > 0) setItems([...items, { food: snapFromMy(f), grams: g }]);
    setQ('');
  }

  const rawTotal = items.reduce((s, i) => s + i.grams, 0);
  const cw = Number(cooked) || 0;
  const flat = items.map((i) => ({ per100: i.food.per100, grams: i.grams }));
  const res = cw > 0 ? recipePer100(flat, cw) : null;
  const whole = sumItems(flat);

  async function save() {
    if (!name.trim()) return say('Name the recipe.');
    if (!items.length) return say('Add at least one ingredient.');
    if (!(cw > 0)) return say('Enter the total weight of the finished dish.');
    const now = Date.now();
    const f: MyFood = {
      id: existing?.id ?? uid(), kind: 'recipe', name: name.trim(), badge: 'custom', src: 'recipe', src_id: existing?.src_id ?? uid().slice(0, 8),
      per100: res!.per100, partial: res!.partial, recipe: { ingredients: items, cookedWeightG: cw, partial: res!.partial },
      portions: [{ label_en: `whole recipe (${cw} g)`, grams: cw }], created: existing?.created ?? now, updated: now,
    };
    await store.putMyFood(f);
    say('Recipe saved.');
    go('/food/' + encodeURIComponent('my:' + f.id), params);
  }

  const qq = q.toLowerCase();
  return (
    <div class="page">
      <h1>{existing ? 'Edit recipe' : 'New recipe'}</h1>
      <Field label="Recipe name"><input value={name} onInput={(e) => setName((e.target as HTMLInputElement).value)} placeholder="e.g. Chicken chili" /></Field>
      <section class="card">
        <h3>Ingredients ({round(rawTotal)} g total as added)</h3>
        {items.map((it, i) => (
          <div class="row">
            <div class="rn"><span>{it.food.name}</span><small>{SOURCE_SHORT[it.food.src] ?? it.food.src} · <Badge badge={it.food.badge} /></small></div>
            <div class="rv ring">
              <input class="small" type="number" inputMode="decimal" value={it.grams} onInput={(e) => setItems(items.map((x, j) => (j === i ? { ...x, grams: Number((e.target as HTMLInputElement).value) } : x)))} /> g
              <button class="icon del" onClick={() => setItems(items.filter((_, j) => j !== i))}>×</button>
            </div>
          </div>
        ))}
        <input type="search" placeholder="Add ingredient: search…" value={q} onInput={(e) => setQ((e.target as HTMLInputElement).value)} />
        {qq.length >= 2 && mine.filter((m) => m.name.toLowerCase().includes(qq)).slice(0, 5).map((m) => (
          <div class="row" onClick={() => addMy(m)}><div class="rn"><span>{m.name}</span><small>your food</small></div><div class="rv"><Badge badge={m.badge} /></div></div>
        ))}
        {hits.map((h) => (
          <div class="row" onClick={() => addDb(h)}><div class="rn"><span>{h.name_en}</span><small>{SOURCE_SHORT[h.src] ?? h.src}</small></div><div class="rv"><Badge badge={h.badge as any} /></div></div>
        ))}
        <p class="hint">Tip: use the state you weighed (raw chicken, dry rice/pasta) and include oil and water.</p>
      </section>
      <section class="card">
        <Field label="Total weight of the finished dish (g)" hint="Weigh the pot full, minus the empty pot. Water lost or absorbed while cooking changes this a lot.">
          <input type="number" inputMode="decimal" value={cooked} onInput={(e) => setCooked((e.target as HTMLInputElement).value)} />
        </Field>
        {cw > 0 && rawTotal > 0 && <p class="hint">Cooked weight is {round((cw / rawTotal) * 100)}% of the ingredients' weight.</p>}
        {!cw && <button class="link" onClick={() => setCooked(String(round(rawTotal)))}>I can't weigh it: use the ingredients' total ({round(rawTotal)} g, less accurate)</button>}
      </section>
      {res && (
        <section class="card">
          <h3>Per 100 g of finished dish</h3>
          <NutrientTable compact totals={Object.fromEntries(Object.entries(whole).map(([k, a]) => [k, a.missing ? { value: 0, missing: a.of, of: a.of } : { value: (a.value / cw) * 100, missing: 0, of: a.of }]))} />
          {res.partial.length > 0 && <p class="note">No data for {res.partial.map((k) => NUTRIENT_BY_KEY[k].name_en).join(', ')}: at least one ingredient is missing it, so the total is unknown (shown as "no data", never under-counted).</p>}
          <p class="hint">Whole recipe: {fmt(whole.energy)} kcal, {fmt(whole.protein, 1)} g protein.</p>
        </section>
      )}
      <button class="primary" onClick={save}>Save recipe</button>
      {existing && <button class="ghost" onClick={async () => { if (confirm('Delete this recipe? Logged entries keep their copy.')) { await store.deleteMyFood(existing.id); go('/recipes'); } }}>Delete recipe</button>}
    </div>
  );
}
