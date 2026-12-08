// Reads the text of a Canadian (bilingual) or US Nutrition Facts table, as produced by OCR,
// into numbers that PRE-FILL a form. You always check them against the label before saving.

export type LabelRead = {
  servingText: string | null;
  servingG: number | null;
  servingMl: number | null;
  values: Record<string, number>; // per serving, in the app's units (kcal, g, mg)
  found: string[];
};

// key, regex for the row name (EN / FR), unit on the label
const ROWS: [string, RegExp, 'kcal' | 'g' | 'mg' | 'µg'][] = [
  ['energy', /\b(calories|energy|énergie|energie)\b/i, 'kcal'],
  ['satfat', /\b(saturated|saturés|satures|satur[ée]s?)\b/i, 'g'],
  ['transfat', /\btrans\b/i, 'g'],
  ['fat', /\b(fat|lipides|total fat)\b/i, 'g'],
  ['fiber', /\b(fibre|fibres|fiber|dietary fiber)\b/i, 'g'],
  ['sugars', /\b(sugars?|sucres)\b/i, 'g'],
  ['carbs', /\b(carbohydrates?|glucides|total carb)\b/i, 'g'],
  ['protein', /\b(protein|protéines|proteines)\b/i, 'g'],
  ['cholesterol', /\b(cholesterol|cholestérol)\b/i, 'mg'],
  ['sodium', /\bsodium\b/i, 'mg'],
  ['potassium', /\bpotassium\b/i, 'mg'],
  ['calcium', /\bcalcium\b/i, 'mg'],
  ['iron', /\b(iron|fer)\b/i, 'mg'],
  ['vitd', /\b(vitamin d|vitamine d)\b/i, 'µg'],
];

const numberRe = /(\d+(?:[.,]\d+)?)\s*(kcal|mg|µg|mcg|ug|g)?/i;

export function parseLabel(raw: string): LabelRead {
  const text = raw.replace(/[|]/g, ' ').replace(/[Oo](?=\d)|(?<=\d)[Oo]/g, '0'); // common OCR slips: O↔0
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const values: Record<string, number> = {};
  const found: string[] = [];

  // Serving: "Per 3/4 cup (30 g)", "Pour 1 tasse (250 mL)", "Serving size 2 cookies (28g)", "Per 30 g"
  let servingText: string | null = null, servingG: number | null = null, servingMl: number | null = null;
  for (const l of lines) {
    if (/\b(per|pour|serving size|portion)\b/i.test(l)) {
      servingText = l;
      const g = l.match(/(\d+(?:[.,]\d+)?)\s*g\b/i);
      const ml = l.match(/(\d+(?:[.,]\d+)?)\s*ml\b/i);
      if (g) servingG = Number(g[1].replace(',', '.'));
      if (ml) servingMl = Number(ml[1].replace(',', '.'));
      if (servingG || servingMl) break;
    }
  }

  for (const l of lines) {
    for (const [key, re, unit] of ROWS) {
      if (values[key] !== undefined || !re.test(l)) continue;
      // "Fat / Lipides 2 g 3 %": take the first number that is not a % Daily Value
      const rest = l.slice(l.search(re));
      const all = [...rest.matchAll(new RegExp(numberRe, 'gi'))];
      // Calories have no unit and are often followed by the "% Daily Value" heading: take the first number.
      const nums = key === 'energy' ? all : all.filter((m) => !/^\s*%/.test(rest.slice((m.index ?? 0) + m[0].length)));
      const m = nums[0];
      if (!m) continue;
      let v = Number(m[1].replace(',', '.'));
      const u = (m[2] || unit).toLowerCase();
      if (unit === 'mg' && u === 'g') v *= 1000;
      if (unit === 'g' && u === 'mg') v /= 1000;
      if (unit === 'µg' && u === 'mg') v *= 1000;
      // "Fat" also matches inside "Saturated fat" lines; those rows are handled by satfat first.
      if (key === 'fat' && /satur|trans/i.test(l)) continue;
      if (key === 'carbs' && /sugar|sucre|fib/i.test(l)) continue;
      values[key] = v;
      found.push(key);
      break;
    }
  }
  return { servingText, servingG, servingMl, values, found };
}
