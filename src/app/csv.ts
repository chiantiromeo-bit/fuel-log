import { NUTRIENTS } from '../shared/nutrients.ts';
import { sumItems } from '../shared/nutrition.ts';
import type { Entry, Day } from './store.ts';

const VIS = NUTRIENTS.filter((n) => !n.hidden);
const cell = (v: unknown) => {
  const s = v == null ? '' : String(v);
  return /[",\n;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};
const r = (x: number, d = 3) => Math.round(x * 10 ** d) / 10 ** d;

/** One row per logged item. Empty nutrient cell = no data (not zero). */
export function entriesCsv(entries: Entry[]) {
  const head = ['date', 'meal', 'food', 'brand', 'badge', 'source', 'source_id', 'grams', 'amount', ...VIS.map((n) => `${n.key}_${n.unit}`)];
  const rows = entries.sort((a, b) => a.date.localeCompare(b.date) || a.created - b.created).map((e) => [
    e.date, e.meal, e.food.name, e.food.brand ?? '', e.food.badge, e.food.src, e.food.src_id, r(e.grams, 1), e.amountText,
    ...VIS.map((n) => (e.food.per100[n.key] != null ? r((e.food.per100[n.key] * e.grams) / 100) : '')),
  ]);
  return [head, ...rows].map((row) => row.map(cell).join(',')).join('\r\n');
}

/** One row per day. "<nutrient>_items_no_data" says how many items had no data (total is then a minimum). */
export function dailyCsv(entries: Entry[], days: Day[]) {
  const byDate = new Map<string, Entry[]>();
  for (const e of entries) byDate.set(e.date, [...(byDate.get(e.date) ?? []), e]);
  const dayInfo = new Map(days.map((d) => [d.date, d]));
  const head = ['date', 'day_type', 'note', 'items', ...VIS.flatMap((n) => [`${n.key}_${n.unit}`, `${n.key}_items_no_data`])];
  const rows = [...byDate.keys()].sort().map((date) => {
    const t = sumItems(byDate.get(date)!.map((e) => ({ per100: e.food.per100, grams: e.grams })));
    const d = dayInfo.get(date);
    return [date, d?.type ?? '', d?.note ?? '', byDate.get(date)!.length, ...VIS.flatMap((n) => [t[n.key].missing === t[n.key].of ? '' : r(t[n.key].value), t[n.key].missing])];
  });
  return [head, ...rows].map((row) => row.map(cell).join(',')).join('\r\n');
}
