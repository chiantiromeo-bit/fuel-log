import { useEffect, useRef, useState } from 'preact/hooks';
import { foods } from '../foods.ts';
import { store, uid, version, type MyFood, type SavedMeal, type Entry, type Meal } from '../store.ts';
import { normalize, queryWords, type SearchHit } from '../../shared/search.ts';
import { go, say, today, SOURCE_SHORT } from '../util.ts';
import { Badge } from '../ui.tsx';
import { round } from '../../shared/nutrition.ts';

type Tab = 'search' | 'recent' | 'mine' | 'meals';

export function AddView({ params }: { params: Record<string, string> }) {
  const meal = (params.meal as Meal) || guessMeal();
  const date = params.date || today();
  const [tab, setTab] = useState<Tab>((params.tab as Tab) || 'search');
  const [q, setQ] = useState(params.q ?? '');
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [mine, setMine] = useState<MyFood[]>([]);
  const [recent, setRecent] = useState<Entry[]>([]);
  const [meals, setMeals] = useState<SavedMeal[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const timer = useRef<any>(null);
  const v = version.value;

  useEffect(() => {
    store.myFoods().then(setMine);
    store.meals().then(setMeals);
    store.allEntries().then((all) => {
      const seen = new Set<string>();
      setRecent(all.sort((a, b) => b.created - a.created).filter((e) => (seen.has(e.food.ref) ? false : (seen.add(e.food.ref), true))).slice(0, 40));
    });
  }, [v]);

  useEffect(() => {
    clearTimeout(timer.current);
    if (queryWords(q).length === 0) { setHits([]); return; }
    timer.current = setTimeout(async () => {
      setBusy(true);
      try {
        setHits(await foods.search(q, 50));
        setErr(null);
      } catch (e) {
        setErr((e as Error).message);
      } finally {
        setBusy(false);
      }
    }, 180);
  }, [q]);

  const words = queryWords(q);
  const myHits = words.length ? mine.filter((f) => words.every((w) => normalize(f.name + ' ' + (f.brand ?? '')).includes(w))) : [];
  const ctx = { meal, date };

  async function logSaved(m: SavedMeal) {
    const now = Date.now();
    await store.putEntries(m.items.map((it, i) => ({ id: uid(), date, meal, food: it.food, grams: it.grams, amountText: it.amountText, created: now + i })));
    say(`Logged "${m.name}".`);
    go('/', { date });
  }

  return (
    <div class="page">
      <h1>Add to {meal}</h1>
      <div class="quickbar">
        <button onClick={() => go('/scan', ctx)}>▥ Scan barcode</button>
        <button onClick={() => go('/quick', ctx)}>✎ Quick / voice</button>
        <button onClick={() => go('/label', ctx)}>▦ Label photo</button>
        <button onClick={() => go('/recipes', ctx)}>⚗ Recipes</button>
      </div>
      <div class="segs">
        {(['search', 'recent', 'mine', 'meals'] as Tab[]).map((t) => (
          <button class={'seg' + (tab === t ? ' on' : '')} onClick={() => setTab(t)}>
            {{ search: 'Search', recent: 'Recent', mine: 'My foods', meals: 'Saved meals' }[t]}
          </button>
        ))}
      </div>

      {tab === 'search' && (
        <>
          <input class="search" type="search" autoFocus placeholder="Search in English or French… e.g. poulet, chicken breast" value={q}
            onInput={(e) => setQ((e.target as HTMLInputElement).value)} />
          {err && <p class="error">{err}</p>}
          {busy && <p class="hint">Searching…</p>}
          {myHits.map((f) => <MyRow f={f} ctx={ctx} />)}
          {hits.map((h) => (
            <div class="row" onClick={() => go('/food/' + encodeURIComponent('db:' + h.id), ctx)}>
              <div class="rn">
                <span>{h.name_en}</span>
                <small>
                  {h.brand ? h.brand + ' · ' : ''}{SOURCE_SHORT[h.src] ?? h.src} · {h.n_nutrients} nutrients
                  {h.name_fr && h.name_fr !== h.name_en ? <> · <i>{h.name_fr}</i></> : null}
                </small>
              </div>
              <div class="rv"><Badge badge={h.badge as any} /><small>{h.kcal != null ? round(h.kcal) + ' kcal/100 g' : 'no kcal data'}</small></div>
            </div>
          ))}
          {words.length > 0 && !busy && !hits.length && !myHits.length && !err && (
            <p class="hint">No match. Try fewer words, the French name, or <a href={'#/label?date=' + date + '&meal=' + meal}>enter it from the label</a>.</p>
          )}
          {!words.length && <p class="hint">Tip: generic foods (CNF / USDA) are the most accurate. Type at least 3 letters.</p>}
        </>
      )}
      {tab === 'recent' && (recent.length ? recent.map((e) => (
        <div class="row" onClick={() => go('/food/' + encodeURIComponent(e.food.ref), { ...ctx, grams: e.grams })}>
          <div class="rn"><span>{e.food.name}</span><small>last: {e.amountText}</small></div>
          <div class="rv"><Badge badge={e.food.badge} /></div>
        </div>
      )) : <p class="hint">Foods you log will show up here.</p>)}
      {tab === 'mine' && (
        <>
          <button onClick={() => go('/label', { ...ctx, custom: 1 })}>+ New food</button>
          {mine.length ? mine.sort((a, b) => b.updated - a.updated).map((f) => <MyRow f={f} ctx={ctx} />) : <p class="hint">Foods you enter from labels, recipes and custom foods appear here.</p>}
        </>
      )}
      {tab === 'meals' && (meals.length ? meals.map((m) => (
        <div class="row">
          <div class="rn"><span>{m.name}</span><small>{m.items.length} items · {m.items.map((i) => i.food.name.split(',')[0]).join(', ')}</small></div>
          <div class="rv"><button onClick={() => logSaved(m)}>Log</button><button class="icon del" onClick={() => confirm(`Delete saved meal "${m.name}"?`) && store.deleteMeal(m.id)}>×</button></div>
        </div>
      )) : <p class="hint">On the Today screen, tap "☆ Save meal" under any meal to reuse it in one tap.</p>)}
    </div>
  );
}

function MyRow({ f, ctx }: { f: MyFood; ctx: Record<string, string> }) {
  return (
    <div class="row" onClick={() => go('/food/' + encodeURIComponent('my:' + f.id), ctx)}>
      <div class="rn"><span>{f.name}</span><small>{f.brand ? f.brand + ' · ' : ''}{f.kind === 'recipe' ? 'your recipe' : 'your food'}</small></div>
      <div class="rv"><Badge badge={f.badge} /><small>{f.per100.energy != null ? round(f.per100.energy) + ' kcal/100 g' : 'no kcal data'}</small></div>
    </div>
  );
}

export function guessMeal(): Meal {
  const h = new Date().getHours();
  return h < 10 ? 'breakfast' : h < 14 ? 'lunch' : h < 17 ? 'snacks' : h < 21 ? 'dinner' : 'snacks';
}
