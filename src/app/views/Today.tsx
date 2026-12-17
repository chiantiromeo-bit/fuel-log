import { useEffect, useState } from 'preact/hooks';
import { store, version, MEALS, uid, type Entry, type Meal, type Day, type Settings } from '../store.ts';
import { sumItems, fmt } from '../../shared/nutrition.ts';
import type { DayType } from '../../shared/targets.ts';
import { today, addDays, prettyDate, go, say, targetsFor } from '../util.ts';
import { Badge, NutrientTable, Bar, targetText } from '../ui.tsx';

const MEAL_NAMES: Record<Meal, string> = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snacks: 'Snacks' };
const DAY_TYPES: { v: DayType; label: string; title?: string }[] = [
  { v: 'rest', label: 'Rest' }, { v: 'training', label: 'Training' }, { v: 'hard', label: 'Hard', title: 'Hard day or 2 sessions' }, { v: 'meet', label: 'Meet' },
];

export function TodayView({ params }: { params: Record<string, string> }) {
  const date = params.date || today();
  const [entries, setEntries] = useState<Entry[]>([]);
  const [day, setDay] = useState<Day>({ date });
  const [settings, setSettings] = useState<Settings>({});
  const [showAll, setShowAll] = useState(false);
  const v = version.value;
  useEffect(() => {
    store.entriesFor(date).then((e) => setEntries(e.sort((a, b) => a.created - b.created)));
    store.day(date).then(setDay);
    store.settings().then(setSettings);
  }, [date, v]);

  const totals = sumItems(entries.map((e) => ({ per100: e.food.per100, grams: e.grams })));
  const targets = targetsFor(settings, day.type ?? 'training');
  const top = ['energy', 'protein', 'carbs', 'fat'];

  async function repeatYesterday(meal: Meal) {
    const y = (await store.entriesFor(addDays(date, -1))).filter((e) => e.meal === meal);
    if (!y.length) return say(`Nothing logged for ${MEAL_NAMES[meal].toLowerCase()} yesterday.`);
    const now = Date.now();
    await store.putEntries(y.map((e, i) => ({ ...e, id: uid(), date, created: now + i })));
    say(`Copied ${y.length} item${y.length > 1 ? 's' : ''} from yesterday's ${MEAL_NAMES[meal].toLowerCase()}.`);
  }
  async function saveMeal(meal: Meal, items: Entry[]) {
    const name = prompt('Name this saved meal', `${MEAL_NAMES[meal]} – ${items.map((i) => i.food.name.split(',')[0]).slice(0, 3).join(', ')}`);
    if (!name) return;
    await store.putMeal({ id: uid(), name, items: items.map((i) => ({ food: i.food, grams: i.grams, amountText: i.amountText })), created: Date.now() });
    say('Saved. Find it under Add → Saved meals.');
  }

  return (
    <div class="page">
      <header class="daynav">
        <button class="icon" aria-label="Previous day" onClick={() => go('/', { date: addDays(date, -1) })}>‹</button>
        <h1>{prettyDate(date)}</h1>
        <button class="icon" aria-label="Next day" disabled={date >= today()} onClick={() => go('/', { date: addDays(date, 1) })}>›</button>
      </header>

      <div class="daytype">
        {DAY_TYPES.map((d) => (
          <button title={d.title} aria-pressed={(day.type ?? 'training') === d.v} class={'chip' + ((day.type ?? 'training') === d.v ? ' on' : '')} onClick={() => store.putDay({ ...day, date, type: d.v })}>{d.label}</button>
        ))}
      </div>

      <section class="card summary">
        {top.map((k) => {
          const t = targets?.find((x) => x.key === k);
          const a = totals[k];
          const unit = k === 'energy' ? 'kcal' : 'g';
          return (
            <div class="sum">
              <div class="sl">{k === 'energy' ? 'Calories' : k[0].toUpperCase() + k.slice(1)}</div>
              <div class="sv">{fmt(a)}<small> {unit}</small></div>
              {t ? <><Bar value={a.value} t={t} /><div class="st">target {targetText(t)}</div></> : null}
            </div>
          );
        })}
        {!settings.profile && <p class="hint">Set up your profile under <a href="#/settings">Me</a> to see daily targets.</p>}
        <button class="link" onClick={() => setShowAll(!showAll)}>{showAll ? 'Hide' : 'Show'} all nutrients</button>
        {showAll && <NutrientTable totals={totals} targets={targets} />}
      </section>

      {MEALS.map((meal) => {
        const items = entries.filter((e) => e.meal === meal);
        const mt = sumItems(items.map((e) => ({ per100: e.food.per100, grams: e.grams })));
        return (
          <section class="card meal">
            <header>
              <h2>{MEAL_NAMES[meal]}</h2>
              <span class="mt">{items.length ? `${fmt(mt.energy)} kcal · ${fmt(mt.protein)} g protein` : ''}</span>
            </header>
            {items.map((e) => (
              <div class="entry" onClick={() => go('/food/' + encodeURIComponent(e.food.ref), { entry: e.id, date, meal })}>
                <div class="en">
                  <span>{e.food.name}</span>
                  <small>{e.amountText} · <Badge badge={e.food.badge} /></small>
                </div>
                <div class="ev">{fmt(e.food.per100.energy != null ? (e.food.per100.energy * e.grams) / 100 : null)} kcal</div>
                <button class="icon del" aria-label="Delete" onClick={(ev) => { ev.stopPropagation(); if (confirm(`Remove ${e.food.name}?`)) store.deleteEntry(e.id); }}>×</button>
              </div>
            ))}
            <div class="mactions">
              <button onClick={() => go('/add', { meal, date })}>+ Add food</button>
              <button class="ghost" title="Copy this meal from yesterday" aria-label="Repeat yesterday" onClick={() => repeatYesterday(meal)}>{items.length ? '↻ Repeat' : '↻ Repeat yesterday'}</button>
              {items.length > 0 && <button class="ghost" onClick={() => saveMeal(meal, items)}>☆ Save meal</button>}
            </div>
          </section>
        );
      })}

      <section class="card">
        <h2>Notes</h2>
        <textarea placeholder="How did training go? Sleep, energy, meet results…" value={day.note ?? ''}
          onChange={(e) => store.putDay({ ...day, date, note: (e.target as HTMLTextAreaElement).value })} />
      </section>
    </div>
  );
}
