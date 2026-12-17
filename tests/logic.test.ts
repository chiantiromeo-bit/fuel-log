import { describe, it, expect } from 'vitest';
import { parseQuickLog } from '../src/shared/quicklog.ts';
import { resolveAmount } from '../src/shared/portions.ts';
import { validCheckDigit, barcodeVariants, upcEtoA } from '../src/shared/barcode.ts';
import { checkPer100g } from '../src/shared/quality.ts';
import { recipePer100, sumItems, fmt, edibleGrams, cookedFromRaw } from '../src/shared/nutrition.ts';
import { eer, defaultTargets } from '../src/shared/targets.ts';
import { parseLabel } from '../src/shared/label.ts';

describe('quick log parser', () => {
  it('splits and parses English', () => {
    const p = parseQuickLog('200 g chicken breast and a cup of rice');
    expect(p).toEqual([
      { text: '200 g chicken breast', amount: 200, unit: 'g', food: 'chicken breast' },
      { text: 'a cup of rice', amount: 1, unit: 'cup', food: 'rice' },
    ]);
  });
  it('parses French and fractions', () => {
    const p = parseQuickLog('2 oeufs, 1/2 tasse de gruau et 1 c. à soupe de beurre d’arachide');
    expect(p[0]).toMatchObject({ amount: 2, unit: null, food: 'oeufs' });
    expect(p[1]).toMatchObject({ amount: 0.5, unit: 'cup', food: 'gruau' });
    expect(p[2]).toMatchObject({ amount: 1, unit: 'tbsp' });
  });
  it('handles "200g", "1 large egg", "1 1/2 cups milk"', () => {
    expect(parseQuickLog('200g yogurt')[0]).toMatchObject({ amount: 200, unit: 'g', food: 'yogurt' });
    expect(parseQuickLog('1 large egg')[0]).toMatchObject({ amount: 1, unit: 'large', food: 'egg' });
    expect(parseQuickLog('1 1/2 cups milk')[0]).toMatchObject({ amount: 1.5, unit: 'cup', food: 'milk' });
  });
});

describe('portion resolution uses official measures only', () => {
  const rice = [{ label_en: '1 cup', grams: 158 }];
  const milk = [{ label_en: '250 ml', grams: 258 }, { label_en: '100 ml', grams: 103.2 }];
  const egg = [{ label_en: '1 large', grams: 50 }, { label_en: '1 medium', grams: 44 }];
  it('grams and ounces convert directly', () => {
    expect(resolveAmount(150, 'g', [])!.grams).toBe(150);
    expect(resolveAmount(2, 'oz', [])!.grams).toBeCloseTo(56.699, 3);
  });
  it('cup uses the food’s own cup measure', () => expect(resolveAmount(2, 'cup', rice)!.grams).toBe(316));
  it('ml uses the food’s official density', () => expect(resolveAmount(1, 'cup', milk)!.grams).toBe(258));
  it('size words pick the matching measure', () => expect(resolveAmount(2, 'large', egg)!.grams).toBe(100));
  it('"2 eggs" means large eggs', () => expect(resolveAmount(2, null, [{ label_en: '1 small egg', grams: 39 }, { label_en: '1 medium egg', grams: 46 }, { label_en: '1 large egg', grams: 52.6 }])!.grams).toBeCloseTo(105.2));
  it('no unit picks a medium piece', () => expect(resolveAmount(1, null, egg)!.grams).toBe(44));
  it('returns null instead of guessing', () => {
    expect(resolveAmount(1, 'cup', egg)).toBeNull();
    expect(resolveAmount(1, 'slice', rice)).toBeNull();
  });
});

describe('barcodes', () => {
  it('validates check digits', () => {
    expect(validCheckDigit('0068100058925')).toBe(true); // EAN-13
    expect(validCheckDigit('068100058925')).toBe(true); // UPC-A
    expect(validCheckDigit('0068100058926')).toBe(false);
  });
  it('expands UPC-E and tries both 12- and 13-digit forms', () => {
    expect(upcEtoA('04252614')).toBe('042100005264');
    expect(barcodeVariants('068100058925')).toContain('0068100058925');
    expect(barcodeVariants('0068100058925')).toContain('068100058925');
  });
});

describe('quality checks', () => {
  it('accepts a normal label', () => expect(checkPer100g({ energy: 389, protein: 13, carbs: 68, fat: 6.5, fiber: 10 }).level).toBe('ok'));
  it('rejects a per-serving vs per-100 g mix-up', () => expect(checkPer100g({ energy: 120, protein: 13, carbs: 68, fat: 6.5 }).level).toBe('error'));
  it('rejects impossible values', () => {
    expect(checkPer100g({ protein: 120 }).level).toBe('error');
    expect(checkPer100g({ carbs: 10, sugars: 20 }).level).toBe('error');
  });
});

describe('nutrition math never invents values', () => {
  it('totals mark missing data instead of counting it as 0', () => {
    const t = sumItems([{ per100: { energy: 100, vitd: 1 }, grams: 200 }, { per100: { energy: 50 }, grams: 100 }]);
    expect(t.energy.value).toBe(250);
    expect(fmt(t.energy)).toBe('250');
    expect(fmt(t.vitd, 1)).toBe('≥ 2');
    expect(fmt(t.iron)).toBe('no data');
  });
  it('recipe: sum of ingredients ÷ cooked weight; incomplete nutrients become no data', () => {
    const r = recipePer100([
      { per100: { energy: 365, protein: 7.13, iron: 4.31 }, grams: 200 }, // dry rice
      { per100: { energy: 0, protein: 0 }, grams: 400 }, // water (no iron data)
    ], 560);
    expect(r.per100.energy).toBeCloseTo((365 * 2 / 560) * 100, 9);
    expect(r.per100.iron).toBeUndefined();
    expect(r.partial).toContain('iron');
  });
  it('refuse and cooking yield conversions', () => {
    expect(edibleGrams(150, 36)).toBe(96);
    expect(cookedFromRaw(200, 72)).toBe(144);
  });
});

describe('targets', () => {
  it('EER matches the Health Canada 2023 equation (male, 16 y, 175 cm, 60 kg, active)', () => {
    // −388.19 + 3.68·16 + 12.66·175 + 20.46·60 + 20 = −388.19 + 58.88 + 2215.5 + 1227.6 + 20
    expect(eer({ age: 16, sex: 'male', heightCm: 175, weightKg: 60, activity: 'active' })).toBeCloseTo(3133.79, 2);
  });
  it('protein 1.2–2.0 g/kg and carbs follow the day type', () => {
    const p = { age: 16, sex: 'female' as const, heightCm: 165, weightKg: 55, activity: 'very' as const };
    const t = defaultTargets(p, 'rest');
    expect(t.find((x) => x.key === 'protein')).toMatchObject({ min: 66, max: 110 });
    expect(t.find((x) => x.key === 'carbs')).toMatchObject({ min: 165, max: 275 });
    expect(defaultTargets(p, 'hard').find((x) => x.key === 'carbs')).toMatchObject({ min: 330, max: 550 });
    expect(t.find((x) => x.key === 'iron')!.target).toBe(15);
  });
});

describe('nutrition label reader (OCR text)', () => {
  const text = `Nutrition Facts
Valeur nutritive
Per 3/4 cup (30 g) / pour 3/4 tasse (30 g)
Calories 120 % Daily Value*
Fat / Lipides 2 g 3 %
Saturated / saturés 0.3 g
+ Trans / trans 0 g 2 %
Carbohydrate / Glucides 22 g
Fibre / Fibres 3 g 11 %
Sugars / Sucres 6 g 6 %
Protein / Protéines 3 g
Cholesterol / Cholestérol 0 mg
Sodium 160 mg 7 %
Potassium 110 mg 3 %
Calcium 20 mg 2 %
Iron / Fer 3.4 mg 19 %`;
  it('reads a bilingual Canadian Nutrition Facts table', () => {
    const r = parseLabel(text);
    expect(r.servingG).toBe(30);
    expect(r.values).toMatchObject({ energy: 120, fat: 2, satfat: 0.3, transfat: 0, carbs: 22, fiber: 3, sugars: 6, protein: 3, cholesterol: 0, sodium: 160, potassium: 110, calcium: 20, iron: 3.4 });
  });
});
