// Parses quick text or voice input like "200 g chicken breast and a cup of rice"
// into {amount, unit, food text} pieces. It never decides the food or the grams on its own:
// the app searches the database for each piece and shows the matches for you to confirm.

export type Piece = { text: string; amount: number; unit: Unit | null; food: string };
export type Unit = 'g' | 'kg' | 'oz' | 'lb' | 'ml' | 'l' | 'cup' | 'tbsp' | 'tsp' | 'slice' | 'piece' | 'small' | 'medium' | 'large' | 'serving';

const NUMBER_WORDS: Record<string, number> = {
  a: 1, an: 1, one: 1, un: 1, une: 1, two: 2, deux: 2, three: 3, trois: 3, four: 4, quatre: 4, five: 5, cinq: 5,
  six: 6, half: 0.5, demi: 0.5, 'demie': 0.5, quarter: 0.25, couple: 2,
};

const UNIT_WORDS: [RegExp, Unit][] = [
  [/^(g|gr|gram|grams|gramme|grammes)$/, 'g'],
  [/^(kg|kilo|kilos|kilogram|kilograms)$/, 'kg'],
  [/^(oz|ounce|ounces|once|onces)$/, 'oz'],
  [/^(lb|lbs|pound|pounds|livre|livres)$/, 'lb'],
  [/^(ml|millilitre|millilitres|milliliter|milliliters)$/, 'ml'],
  [/^(l|litre|litres|liter|liters)$/, 'l'],
  [/^(cup|cups|tasse|tasses|c)$/, 'cup'],
  [/^(tbsp|tablespoon|tablespoons|tbs|cas|cuillere a soupe|c a soupe)$/, 'tbsp'],
  [/^(tsp|teaspoon|teaspoons|cac|cuillere a the|c a the)$/, 'tsp'],
  [/^(slice|slices|tranche|tranches)$/, 'slice'],
  [/^(piece|pieces|morceau|morceaux|unit|units)$/, 'piece'],
  [/^(small|petit|petite)$/, 'small'],
  [/^(medium|moyen|moyenne)$/, 'medium'],
  [/^(large|big|gros|grosse)$/, 'large'],
  [/^(serving|servings|portion|portions)$/, 'serving'],
];

const strip = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

function parseNumber(tok: string): number | null {
  const t = tok.replace(',', '.');
  if (/^\d+(\.\d+)?$/.test(t)) return Number(t);
  const frac = t.match(/^(\d+)\/(\d+)$/);
  if (frac) return Number(frac[1]) / Number(frac[2]);
  const mixed = t.match(/^(\d+)-(\d+)\/(\d+)$/);
  if (mixed) return Number(mixed[1]) + Number(mixed[2]) / Number(mixed[3]);
  if (t === '½') return 0.5;
  if (t === '¼') return 0.25;
  return NUMBER_WORDS[t] ?? null;
}

function unitOf(tok: string): Unit | null {
  for (const [re, u] of UNIT_WORDS) if (re.test(tok)) return u;
  return null;
}

export function splitPieces(input: string) {
  return strip(input)
    .replace(/\b(cuillere|c\.?) a (soupe|the)\b/g, (_m, _a, b) => (b === 'soupe' ? 'tbsp' : 'tsp'))
    .split(/\s*(?:,|;|\+|\band\b|\bet\b|\bwith\b|\bavec\b|\n)\s*/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function parsePiece(text: string): Piece {
  // "200g" -> "200 g"
  const toks = text.replace(/(\d)([a-z])/g, '$1 $2').split(/\s+/).filter(Boolean);
  let i = 0;
  let amount = 1;
  const n = parseNumber(toks[0] ?? '');
  if (n != null) {
    amount = n;
    i = 1;
    const n2 = parseNumber(toks[1] ?? ''); // "1 1/2"
    if (n2 != null && n2 < 1 && Number.isInteger(n)) { amount += n2; i = 2; }
  }
  let unit: Unit | null = null;
  const u = unitOf(toks[i] ?? '');
  if (u) {
    unit = u;
    i++;
  }
  // skip "of"/"de"/"d'"
  while (['of', 'de', 'du', 'des', "d'", 'd'].includes(toks[i] ?? '')) i++;
  // a size word after the unit, e.g. "1 large egg" -> unit large
  const u2 = unitOf(toks[i] ?? '');
  if (!unit && u2) { unit = u2; i++; }
  return { text, amount, unit, food: toks.slice(i).join(' ') };
}

export function parseQuickLog(input: string): Piece[] {
  return splitPieces(input).map(parsePiece).filter((p) => p.food.length > 0);
}

export const UNIT_GRAMS: Partial<Record<Unit, number>> = { g: 1, kg: 1000, oz: 28.349523125, lb: 453.59237 };
// Volume units are converted ONLY through the food's own official measure (e.g. CNF "250 ml" = 158 g).
export const UNIT_ML: Partial<Record<Unit, number>> = { ml: 1, l: 1000, cup: 250, tbsp: 15, tsp: 5 };
