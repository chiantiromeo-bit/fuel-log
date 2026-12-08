// Nutrition math. Rule #1: a nutrient that is missing stays missing. Totals remember whether any
// item had no data, so the app shows "≥ 45 g (2 foods have no data)" instead of pretending.
import { NUTRIENTS } from './nutrients.ts';

export type Per100 = Record<string, number>; // nutrient key -> amount per 100 g (only keys with data)

export type Amount = { value: number; missing: number; of: number }; // missing = items with no data
export type Totals = Record<string, Amount>;

export function scale(per100: Per100, grams: number): Per100 {
  const out: Per100 = {};
  for (const [k, v] of Object.entries(per100)) out[k] = (v * grams) / 100;
  return out;
}

export function emptyTotals(): Totals {
  return Object.fromEntries(NUTRIENTS.map((n) => [n.key, { value: 0, missing: 0, of: 0 }]));
}

export function addTo(t: Totals, per100: Per100, grams: number) {
  for (const n of NUTRIENTS) {
    const a = t[n.key];
    a.of++;
    const v = per100[n.key];
    if (v == null) a.missing++;
    else a.value += (v * grams) / 100;
  }
  return t;
}

export function sumItems(items: { per100: Per100; grams: number }[]): Totals {
  const t = emptyTotals();
  for (const i of items) addTo(t, i.per100, i.grams);
  return t;
}

/** Recipe: sum the ingredients, then divide by the measured cooked weight (FAO/INFOODS "mixed method",
 *  without retention factors). A nutrient is only published if every ingredient has data for it,
 *  otherwise it is "no data" (complete=false) – never a silent under-count. */
export function recipePer100(ingredients: { per100: Per100; grams: number }[], cookedWeightG: number) {
  const t = sumItems(ingredients);
  const per100: Per100 = {};
  const partial: string[] = [];
  for (const [k, a] of Object.entries(t)) {
    if (a.of === 0) continue;
    if (a.missing === 0) per100[k] = (a.value / cookedWeightG) * 100;
    else if (a.missing < a.of) partial.push(k);
  }
  return { per100, partial };
}

/** Format an amount: "no data" when nothing is known, "≥ x" when some items are missing. */
export function fmt(a: Amount | number | null | undefined, decimals = 0): string {
  if (a == null) return 'no data';
  if (typeof a === 'number') return round(a, decimals);
  if (a.of === 0) return '0'; // nothing logged yet: the total really is zero
  if (a.missing === a.of) return 'no data';
  return (a.missing ? '≥ ' : '') + round(a.value, decimals);
}

export function round(v: number, decimals = 0) {
  const f = 10 ** decimals;
  return String(Math.round(v * f) / f);
}

/** Edible grams when the food was weighed with its refuse (bone, peel, pit). */
export function edibleGrams(weighedG: number, refusePct: number) {
  return weighedG * (1 - refusePct / 100);
}

/** Convert between raw and cooked weight with an official cooking yield (cooked as % of raw). */
export function cookedFromRaw(rawG: number, yieldPct: number) {
  return (rawG * yieldPct) / 100;
}
export function rawFromCooked(cookedG: number, yieldPct: number) {
  return (cookedG * 100) / yieldPct;
}
