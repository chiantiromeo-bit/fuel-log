// Turns "1 cup", "2 large", "150 ml" into grams using ONLY the food's own official measures
// (CNF / USDA household weights). If the food has no matching measure, it returns null and the
// app asks for grams instead of guessing a density.
import { UNIT_GRAMS, UNIT_ML, type Unit } from './quicklog.ts';

export type Portion = { label_en: string; label_fr?: string | null; grams: number; kind?: string };
export type Resolved = { grams: number; via: string; note?: string } | null;

const mlOf = (label: string): number | null => {
  const m = label.toLowerCase().match(/(\d+(?:[.,]\d+)?)\s*ml\b/);
  return m ? Number(m[1].replace(',', '.')) : null;
};
// leading amount in a USDA label: "0.5 cup, chopped" -> 0.5
const leadAmount = (label: string) => {
  const m = label.trim().match(/^(\d+(?:\.\d+)?)/);
  return m ? Number(m[1]) : 1;
};

const WORDS: Partial<Record<Unit, RegExp>> = {
  cup: /\bcups?\b/i,
  tbsp: /\b(tbsp|tablespoons?)\b/i,
  tsp: /\b(tsp|teaspoons?)\b/i,
  slice: /\bslices?\b|\btranches?\b/i,
  piece: /\b(pieces?|units?|each|whole|fruit|egg|item|bar|cookie|muffin|bagel|roll)\b/i,
  small: /\bsmall\b|\bpetit/i,
  medium: /\bmedium\b|\bmoyen/i,
  large: /\blarge\b|\bgros/i,
  serving: /\bserving\b|\bportion\b/i,
};

export function resolveAmount(amount: number, unit: Unit | null, portions: Portion[]): Resolved {
  if (unit && UNIT_GRAMS[unit]) return { grams: amount * UNIT_GRAMS[unit]!, via: `${amount} ${unit}` };
  const measures = portions.filter((p) => p.kind !== 'yield' && p.grams > 0);

  if (unit && UNIT_ML[unit]) {
    // 1) a measure in the same household unit ("1 cup", "1 tbsp")
    const re = WORDS[unit];
    const same = re && measures.find((p) => re.test(p.label_en));
    if (same) return { grams: (amount * same.grams) / leadAmount(same.label_en), via: same.label_en };
    // 2) any metric measure of this food gives its official density (g per ml)
    const wantMl = amount * UNIT_ML[unit]!;
    const exact = measures.find((p) => mlOf(p.label_en) === UNIT_ML[unit]);
    const metric = exact ?? measures.find((p) => mlOf(p.label_en));
    if (metric) {
      const g = (wantMl * metric.grams) / mlOf(metric.label_en)!;
      const note = unit === 'cup' ? '1 cup counted as 250 ml (Canadian metric cup)' : undefined;
      return { grams: g, via: `${metric.label_en} = ${round1(metric.grams)} g`, note };
    }
    return null;
  }
  if (unit) {
    const re = WORDS[unit];
    const p = re && measures.find((x) => re.test(x.label_en) || (x.label_fr ? re.test(x.label_fr) : false));
    return p ? { grams: (amount * p.grams) / leadAmount(p.label_en), via: p.label_en } : null;
  }
  // No unit ("2 eggs", "a banana"): a per-piece measure, preferring "medium" (eggs: "large", the usual size in Canada)
  const piece = measures.find((p) => /^1 large egg\b/i.test(p.label_en)) ?? measures.find((p) => /\bmedium\b/i.test(p.label_en)) ?? measures.find((p) => WORDS.piece!.test(p.label_en)) ?? measures.find((p) => /^1 (small|large|extra)/i.test(p.label_en));
  return piece ? { grams: (amount * piece.grams) / leadAmount(piece.label_en), via: piece.label_en } : null;
}

const round1 = (x: number) => Math.round(x * 10) / 10;
