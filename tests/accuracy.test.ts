// Checks the app's food database against official values for 30+ common foods.
// Reference values come from tests/reference/reference-values.json, produced by an independent
// Python reader of the official files (and the live Open Food Facts API for barcodes).
import { describe, it, expect, beforeAll } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { NUTRIENTS, NUTRIENT_BY_ID } from '../src/shared/nutrients.ts';
import { scale } from '../src/shared/nutrition.ts';
import { barcodeVariants } from '../src/shared/barcode.ts';
import { searchFoods, queryWords, numberTokens } from '../src/shared/search.ts';
import { STAPLES } from '../src/shared/staples.ts';
import { OPTIONAL_ON_CA_LABEL } from '../src/shared/quality.ts';

const ROOT = join(import.meta.dirname, '..');
const DB = join(ROOT, 'data', 'build', 'foods.sqlite');
const ref = JSON.parse(readFileSync(join(ROOT, 'tests', 'reference', 'reference-values.json'), 'utf8'));
const KEYS_CHECKED = ['energy', 'protein', 'fat', 'carbs', 'fiber', 'sugars', 'sodium', 'potassium', 'calcium', 'iron', 'vitd', 'vitc'];

let db: DatabaseSync;
beforeAll(() => {
  if (!existsSync(DB)) throw new Error('data/build/foods.sqlite not found: run "npm run data" first');
  db = new DatabaseSync(DB, { readOnly: true });
});

function foodBySource(src: string, srcId: string) {
  return db.prepare('SELECT * FROM food WHERE src=? AND src_id=?').get(src, srcId) as any;
}
function per100(foodId: number) {
  const out: Record<string, number> = {};
  for (const r of db.prepare('SELECT nutrient_id, amount FROM food_nutrient WHERE food_id=?').all(foodId) as any[])
    out[NUTRIENT_BY_ID[r.nutrient_id].key] = r.amount;
  return out;
}
// "Within rounding": the official value rounded to the source's own precision.
function close(actual: number, expected: number, src: string) {
  const tol = src === 'off' ? Math.max(0.05, Math.abs(expected) * 0.005) : Math.max(1e-6, Math.abs(expected) * 1e-9);
  return Math.abs(actual - expected) <= tol;
}

describe(`official values for ${ref.foods.length} reference foods`, () => {
  it('has at least 30 reference foods', () => expect(ref.foods.length).toBeGreaterThanOrEqual(30));

  for (const f of ref.foods) {
    it(`${f.src} ${f.src_id}: ${f.why}`, () => {
      const food = f.src === 'off' ? (db.prepare('SELECT * FROM food WHERE barcode IN (' + barcodeVariants(f.src_id).map(() => '?').join(',') + ')').get(...barcodeVariants(f.src_id)) as any) : foodBySource(f.src, f.src_id);
      expect(food, 'food is in the database').toBeTruthy();
      const got = per100(food.id);
      for (const k of KEYS_CHECKED) {
        const want = f.per100g[k];
        if (want === undefined) {
          // Never invent a value: if the official source has no data, neither do we.
          if (f.src !== 'off' && !(k === 'energy' && f.src === 'fdc_foundation')) expect(got[k], `${k} should be "no data"`).toBeUndefined();
          continue;
        }
        if (f.src === 'off' && want === 0 && OPTIONAL_ON_CA_LABEL.includes(k)) {
          // A 0 for a nutrient Canadian labels need not list means "not on the label": stored as no data.
          expect(got[k], `${k}: unlisted 0 should be "no data"`).toBeUndefined();
          continue;
        }
        expect(got[k], `${k} missing`).toBeDefined();
        expect(close(got[k], want, f.src), `${k}: app ${got[k]} vs official ${want}`).toBe(true);
      }
    });
  }
});

describe('portions and scaling', () => {
  it('CNF household measures are stored with their official gram weights', () => {
    for (const f of ref.foods.filter((x: any) => x.src === 'cnf' && x.portions?.length)) {
      const food = foodBySource('cnf', f.src_id);
      const ps = db.prepare('SELECT label_en, grams FROM portion WHERE food_id=?').all(food.id) as any[];
      for (const p of f.portions) expect(ps.some((x) => x.label_en === p.label && Math.abs(x.grams - p.grams) < 1e-9), `${f.name}: ${p.label}`).toBe(true);
    }
  });

  it('1 large egg = official per-100 g values × its gram weight', () => {
    const egg = foodBySource('cnf', '125');
    const large = db.prepare(`SELECT grams FROM portion WHERE food_id=? AND label_en LIKE '%large%'`).get(egg.id) as any;
    expect(large, 'CNF has a "large" egg measure').toBeTruthy();
    const official = ref.foods.find((x: any) => x.src === 'cnf' && x.src_id === '125').per100g;
    const s = scale(per100(egg.id), large.grams);
    expect(s.energy).toBeCloseTo((official.energy * large.grams) / 100, 9);
    expect(s.protein).toBeCloseTo((official.protein * large.grams) / 100, 9);
  });
});

describe('data rules', () => {
  it('no nutrient value is NaN, and the only negatives are flagged published USDA carbs-by-difference', () => {
    const nan = db.prepare('SELECT count(*) n FROM food_nutrient WHERE amount != amount').get() as any;
    expect(nan.n).toBe(0);
    const neg = db.prepare(`SELECT f.src, fn.nutrient_id, f.flags FROM food_nutrient fn JOIN food f ON f.id=fn.food_id WHERE fn.amount < 0`).all() as any[];
    for (const r of neg) {
      expect(r.src).toBe('fdc_foundation');
      expect(r.nutrient_id).toBe(3);
      expect(r.flags).toContain('negative_carbs_published');
    }
  });
  it('every food records its source and source ID', () => {
    const bad = db.prepare(`SELECT count(*) n FROM food WHERE src IS NULL OR src_id IS NULL OR src_id='' OR badge NOT IN ('verified','label','community')`).get() as any;
    expect(bad.n).toBe(0);
  });
  it('every source has license and credit text for the About page', () => {
    for (const s of db.prepare('SELECT * FROM source').all() as any[]) {
      expect(s.license, s.id).toBeTruthy();
      expect(s.credit, s.id).toBeTruthy();
    }
  });
  it('Canadian milk shows Canadian vitamin D fortification (CNF, not USDA)', () => {
    const milk = per100(foodBySource('cnf', '61').id);
    // value itself is checked against the official file above; here we only check it is present
    expect(milk.vitd).toBeGreaterThan(0);
  });
  it('SR Legacy duplicates of CNF foods are hidden, not deleted', () => {
    const n = db.prepare(`SELECT count(*) n FROM food WHERE src='fdc_sr' AND hidden=1`).get() as any;
    expect(n.n).toBeGreaterThan(1000);
  });
  it('all tracked nutrients are defined in the database', () => {
    const ids = (db.prepare('SELECT id FROM nutrient').all() as any[]).map((r) => r.id);
    expect(ids.sort()).toEqual(NUTRIENTS.map((n) => n.id).sort());
  });
});

describe('search (English, French, typos; verified data first)', () => {
  const find = (t: string, n = 5) => searchFoods((sql, p) => db.prepare(sql).all(...(p as any[])) as any[], t, n);
  it('French query finds the verified CNF food first', () => {
    const top = find('poitrine de poulet')[0];
    expect(top.src).toBe('cnf');
    expect(top.name_fr).toMatch(/poitrine/i);
  });
  it('English query', () => expect(find('chicken breast')[0].name_en).toMatch(/^Chicken.*breast/));
  it('tolerates a typo', () => expect(find('bananna').map((h) => h.name_en)).toContain('Banana, raw'));
  it('ignores accents', () => expect(find('yogourt grec')[0].name_fr).toMatch(/Grec/));
  it('handles plurals (bananes, strawberries)', () => {
    expect(find('bananes')[0].name_en).toBe('Banana, raw');
    expect(find('strawberries')[0].name_en).toBe('Strawberry, raw');
  });
  it('category-prefixed CNF names rank for their real food', () => expect(find('cooked rice')[0].src).toBe('cnf'));
  it('everyday words show the ordinary official food first', () => {
    const want: Record<string, string> = {
      'eggs': 'Egg, chicken, whole, fresh or frozen, raw', 'oeufs': 'Egg, chicken, whole, fresh or frozen, raw',
      'cooked rice': 'Grains, rice, white, long-grain, regular, cooked', 'riz cuit': 'Grains, rice, white, long-grain, regular, cooked',
      'milk 2%': 'Milk, fluid, partly skimmed, 2% M.F.', 'milk 1%': 'Milk, fluid, partly skimmed, 1% M.F.',
      'chocolate milk': 'Milk, fluid, chocolate, partly skimmed, 2% M.F.', 'pomme': 'Apple, raw, with skin',
      'honey': 'Sweets, honey, strained or extracted', 'butter': 'Butter, regular',
    };
    for (const [t, name] of Object.entries(want)) expect(find(t)[0].name_en, t).toBe(name);
  });
  it('every everyday-word entry exists, and no word points to two foods', () => {
    const keys = new Map<string, string>();
    for (const [id, names] of STAPLES) {
      expect(db.prepare("SELECT id FROM food WHERE src='cnf' AND src_id=? AND hidden=0").get(id), id).toBeTruthy();
      for (const n of names.split('|')) {
        const k = [...queryWords(n), ...numberTokens(n)].sort().join(' ');
        expect(k, n).not.toBe('');
        expect(keys.get(k) ?? id, n).toBe(id);
        keys.set(k, id);
      }
    }
  });
  it('uses short number tokens like 2%', () => expect(find('lait 2%')[0].name_fr).toMatch(/2% M\.G\./));
});
