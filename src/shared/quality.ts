// Plausibility checks for per-100 g nutrition data. Based on Open Food Facts' own checks
// (openfoodfacts-server lib/ProductOpener/DataQualityFood.pm). Used for Open Food Facts imports
// at build time and for label numbers you type or scan in the app.

export type Per100 = Partial<Record<string, number>>;
export type QualityResult = { level: 'ok' | 'warn' | 'error'; reasons: string[] };

const MACRO_KEYS = ['protein', 'carbs', 'fat', 'fiber', 'sugars', 'satfat', 'transfat'];

export function checkPer100g(n: Per100, opts: { liquid?: boolean } = {}): QualityResult {
  const reasons: string[] = [];
  let level: QualityResult['level'] = 'ok';
  const err = (r: string) => {
    reasons.push(r);
    level = 'error';
  };
  const warn = (r: string) => {
    reasons.push(r);
    if (level === 'ok') level = 'warn';
  };

  for (const [k, v] of Object.entries(n)) if (v != null && v < 0) err(`${k} is negative`);
  for (const k of MACRO_KEYS) {
    const v = n[k];
    if (v == null) continue;
    // 105 rather than 100: some liquids weigh more than 100 g per 100 ml.
    if (v > 105) err(`${k} is over 105 g per 100 g`);
  }
  const macroSum = (n.protein ?? 0) + (n.carbs ?? 0) + (n.fat ?? 0);
  if (macroSum > 105) err('protein + carbs + fat add up to more than 105 g per 100 g');
  if (n.sugars != null && n.carbs != null && n.sugars > n.carbs + 0.5) err('sugars are higher than total carbohydrate');
  if (n.satfat != null && n.fat != null && n.satfat > n.fat + 0.5) err('saturated fat is higher than total fat');
  if (n.fiber != null && n.carbs != null && n.fiber > n.carbs + 0.5) warn('fibre is higher than total carbohydrate (allowed on EU labels, unusual on Canadian ones)');

  const kcal = n.energy;
  if (kcal != null) {
    if (kcal < 0) err('calories are negative');
    if (kcal > 935) err('more than 935 kcal per 100 g (pure fat is about 900)');
    if (n.protein != null && n.carbs != null && n.fat != null && kcal > 13) {
      // Canadian/US labels include fibre in carbohydrate; EU labels do not. Accept either reading.
      const a = 4 * n.protein + 4 * n.carbs + 9 * n.fat;
      const f = n.fiber ?? 0;
      const b = 4 * n.protein + 4 * Math.max(0, n.carbs - f) + 2 * f + 9 * n.fat;
      const within = (c: number, lo: number, hi: number) => c >= lo * kcal - 5 && c <= hi * kcal + 5;
      if (!within(a, 0.7, 1.3) && !within(b, 0.7, 1.3)) {
        err(`calories (${round(kcal)}) don't match protein/carbs/fat (≈${round(a)} kcal): possibly per-serving vs per-100 g mix-up or a typo`);
      } else if (!within(a, 0.85, 1.15) && !within(b, 0.85, 1.15)) {
        warn(`calories (${round(kcal)}) differ by more than 15% from protein/carbs/fat (≈${round(a)} kcal)`);
      }
    }
  }
  return { level, reasons };
}

const round = (x: number) => Math.round(x);

/** Nutrients a Canadian Nutrition Facts table does not have to list. When a community (Open Food Facts)
 *  entry has exactly 0 for one of these, it usually means "not on the label", not a measured zero,
 *  so it is stored as "no data" instead. */
export const OPTIONAL_ON_CA_LABEL = ['magnesium', 'zinc', 'vitd', 'vitc', 'b12'];
export function dropUnlistedZeros(per100: Record<string, number>) {
  let dropped = false;
  for (const k of OPTIONAL_ON_CA_LABEL) if (per100[k] === 0) { delete per100[k]; dropped = true; }
  return dropped;
}
