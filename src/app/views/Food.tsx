import { useEffect, useState } from 'preact/hooks';
import { foods, dbProgress, type DbFood } from '../foods.ts';
import { store, uid, MEALS, type Entry, type FoodSnap, type Meal, type MyFood } from '../store.ts';
import { sumItems, edibleGrams, cookedFromRaw, rawFromCooked, round } from '../../shared/nutrition.ts';
import { go, say, today, snapFromDb, snapFromMy, SOURCE_SHORT, FLAG_TEXT } from '../util.ts';
import { Badge, NutrientTable } from '../ui.tsx';
import { guessMeal } from './Add.tsx';

type Portion = { label: string; grams: number; note?: string };

export function FoodView({ ref_, params }: { ref_: string; params: Record<string, string> }) {
  const [db, setDb] = useState<DbFood | null>(null);
  const [my, setMy] = useState<MyFood | null>(null);
  const [entry, setEntry] = useState<Entry | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [qty, setQty] = useState(params.grams ? Number(params.grams) : 100);
  const [unit, setUnit] = useState(0); // index into portions; 0 = grams
  const [withRefuse, setWithRefuse] = useState(false);
  const [meal, setMeal] = useState<Meal>((params.meal as Meal) || guessMeal());
  const date = params.date || today();

  useEffect(() => {
    setDb(null); setMy(null); setErr(null);
    const [kind, id] = ref_.split(':');
    (kind === 'db' ? foods.food(Number(id)).then((f) => (f ? setDb(f) : setErr('This food is no longer in the database.'))) : store.myFood(id).then((f) => (f ? setMy(f) : setErr('Food not found.'))))
      .catch((e) => setErr(e.message));
    if (params.entry) store.allEntries().then((all) => {
      const e = all.find((x) => x.id === params.entry);
      if (e) { setEntry(e); setQty(e.grams); setUnit(0); setMeal(e.meal); }
    });
  }, [ref_, params.entry]);

  if (err) return <div class="page"><p class="error">{err}</p><button onClick={() => history.back()}>Back</button></div>;
  // A logged entry keeps its own snapshot, even if the database changed since.
  const snap: FoodSnap | null = entry?.food ?? (db ? snapFromDb(db) : my ? snapFromMy(my) : null);
  if (!snap) return <div class="page"><p class="hint">{dbProgress.value ? 'Getting the food database ready. This food will appear as soon as it is done.' : 'Loading…'}</p></div>;

  const portions: Portion[] = [{ label: 'grams', grams: 1 }];
  for (const p of db?.portions ?? []) if (!/^\s*[0-9.]+\s*g\s*$/i.test(p.label_en)) portions.push({ label: p.label_en + (p.kind === 'yield' ? ' (prepared)' : ''), grams: p.grams });
  for (const p of my?.portions ?? []) portions.push({ label: p.label_en, grams: p.grams });
  if (my?.servingG) portions.push({ label: `1 serving${my.servingLabel ? ` (${my.servingLabel})` : ''}`, grams: my.servingG });
  const p = portions[unit] ?? portions[0];
  const weighed = qty * p.grams;
  const refuse = db?.refuse && db.refuse.pct > 0 ? db.refuse : null;
  const grams = withRefuse && refuse ? edibleGrams(weighed, refuse.pct) : weighed;
  const amountText = (unit === 0 ? `${round(qty, 1)} g` : `${round(qty, 2)} × ${p.label} (${round(weighed, 1)} g)`) + (withRefuse && refuse ? `, weighed with ${refuse.description_en ?? 'inedible parts'} → ${round(grams, 1)} g edible` : '');
  const totals = sumItems([{ per100: snap.per100, grams }]);
  const flags = (snap.flags ?? '').split(',').filter((f) => FLAG_TEXT[f]);

  async function save() {
    if (!(grams > 0)) return say('Enter an amount above 0.');
    const e: Entry = { id: entry?.id ?? uid(), date: entry?.date ?? date, meal, food: snap!, grams, amountText, created: entry?.created ?? Date.now() };
    await store.putEntry(e);
    say(entry ? 'Updated.' : `Logged ${round(grams)} g of ${snap!.name.split(',')[0]}.`);
    go('/', { date: e.date });
  }

  const state = db?.state;
  const cooked = db?.pairs.filter((x) => x.state === 'cooked') ?? [];
  const raw = db?.pairs.filter((x) => x.state === 'raw') ?? [];

  return (
    <div class="page">
      <h1 class="fname">{snap.name}</h1>
      {db?.name_fr && db.name_fr !== db.name_en && <p class="fr">{db.name_fr}</p>}
      <p class="meta">
        <Badge badge={snap.badge} /> {snap.brand ? snap.brand + ' · ' : ''}
        {SOURCE_SHORT[snap.src] ?? snap.src} · ID {snap.src_id} · {snap.n_nutrients} nutrients
      </p>
      {flags.map((f) => <p class="note">{FLAG_TEXT[f]}</p>)}
      {snap.badge === 'label' && <p class="note">Label values are rounded, and the law allows calories, fat, sugar and sodium to be up to 20% higher than printed.</p>}
      {snap.badge === 'community' && <p class="note">Community data from Open Food Facts: passed automatic checks but not verified. Compare with your package once.</p>}
      {my?.partial?.length ? <p class="note">Some ingredients have no data for: {my.partial.join(', ')}. Those show as "no data".</p> : null}

      {db && (state === 'raw' || state === 'cooked' || db.pairs.length > 0) && (
        <section class="card">
          <h3>{db.pairs.length ? 'Did you weigh it raw or cooked?' : `This entry is for ${state === 'raw' ? 'raw / dry' : 'cooked'} weight`}</h3>
          <p class="hint">{db.pairs.length ? 'Pick the entry that matches the state you weighed.' : `If you weighed it ${state === 'raw' ? 'cooked' : 'raw'}, search for that version instead.`} Raw and cooked weights are very different (water loss).</p>
          {db.pairs.length > 0 && <div class="chips">
            <span class="chip on">{state === 'cooked' ? 'Cooked (this entry)' : state === 'raw' ? 'Raw / dry (this entry)' : 'This entry'}</span>
            {[...raw, ...cooked].slice(0, 6).map((x) => (
              <button class="chip" onClick={() => go('/food/' + encodeURIComponent('db:' + x.id), { ...params, entry: undefined } as any)}>
                {x.state === 'cooked' ? 'Cooked: ' : 'Raw: '}{x.name_en.replace(/^[^,]+,\s*/, '').slice(0, 48)}
              </button>
            ))}
          </div>}
          {db.yields.length > 0 && (
            <div class="yields">
              <h4>Official USDA cooking yields (cooked weight as % of raw)</h4>
              {db.yields.map((y) => (
                <div>
                  {y.method}: <b>{y.yield_pct}%</b>{y.min_pct != null ? ` (range ${y.min_pct}–${y.max_pct}%)` : ''}
                  {' · '}{state === 'cooked' ? `${round(grams)} g cooked ≈ ${round(rawFromCooked(grams, y.yield_pct))} g raw` : `${round(grams)} g raw ≈ ${round(cookedFromRaw(grams, y.yield_pct))} g cooked`}
                </div>
              ))}
              <small class="hint">USDA Table of Cooking Yields for Meat and Poultry, 2014. Your own cooking may differ.</small>
            </div>
          )}
        </section>
      )}

      <section class="card amount">
        <div class="amt">
          <input type="number" inputMode="decimal" min="0" step="any" value={qty} onInput={(e) => setQty(Number((e.target as HTMLInputElement).value))} />
          <select value={unit} onChange={(e) => { const i = Number((e.target as HTMLSelectElement).value); setUnit(i); setQty(i === 0 ? round(weighed) as any * 1 : 1); }}>
            {portions.map((pp, i) => <option value={i}>{i === 0 ? 'g' : `${pp.label} = ${round(pp.grams, 1)} g`}</option>)}
          </select>
        </div>
        {unit !== 0 && <p class="hint">= {round(weighed, 1)} g. Household measures are official averages; a scale is more accurate (volume can be off by 10–25%).</p>}
        {refuse && (
          <label class="check">
            <input type="checkbox" checked={withRefuse} onChange={(e) => setWithRefuse((e.target as HTMLInputElement).checked)} />
            I weighed it with {refuse.description_en ?? 'the inedible parts'} ({round(refuse.pct)}% of the weight, CNF) → counts {round(grams, 1)} g edible
          </label>
        )}
        <div class="meals">
          {MEALS.map((m) => <button class={'chip' + (m === meal ? ' on' : '')} onClick={() => setMeal(m)}>{m}</button>)}
        </div>
        <button class="primary" onClick={save}>{entry ? 'Update entry' : `Log ${round(grams)} g`}</button>
      </section>

      <section class="card">
        <h3>Nutrition for {round(grams, 1)} g</h3>
        <NutrientTable totals={totals} />
        <p class="hint">"no data" means the source doesn't measure this nutrient for this food. It is not counted as 0.</p>
      </section>

      {db?.source && <p class="hint">Source: {db.source.name} ({db.source.version}). {db.source.license}.</p>}
      {my && <button class="ghost" onClick={() => go(my.kind === 'recipe' ? '/recipe/' + my.id : '/label', my.kind === 'recipe' ? {} : { edit: my.id })}>Edit this food</button>}
    </div>
  );
}
