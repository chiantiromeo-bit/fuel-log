"""Writes tests/reference/reference-values.json: official nutrient values for 30+ common foods.

This is deliberately an INDEPENDENT implementation (Python's csv/json/zipfile, nothing shared with
scripts/data/build.ts). It reads the official files exactly as published, so if the app's build
mis-maps a nutrient, a unit or a food, the tests catch it.
  - Canadian Nutrient File 2026: data/raw/cnf_2026.zip (Nutrient_Amount.csv, Food_Name.csv, Measure_*.csv)
  - USDA SR Legacy 2018 and Foundation Oct-2026: data/raw/fdc_*.zip
  - Open Food Facts: the live product API (https://world.openfoodfacts.org/api/v2/product/<barcode>)

Usage: python -I tests/reference/make_reference.py [barcode ...]
"""
import csv, io, json, sys, zipfile, urllib.request, datetime, pathlib

ROOT = pathlib.Path(__file__).resolve().parents[2]
RAW = ROOT / 'data' / 'raw'
OUT = ROOT / 'tests' / 'reference' / 'reference-values.json'

# nutrient number -> app key (CNF and USDA share the numbering)
NBR = {'208': 'energy', '203': 'protein', '204': 'fat', '205': 'carbs', '291': 'fiber', '269': 'sugars',
       '307': 'sodium', '306': 'potassium', '301': 'calcium', '303': 'iron', '328': 'vitd', '401': 'vitc'}

CNF_FOODS = {  # CNF Food_Code: why it is in the test set
    '841': 'chicken breast, skinless boneless, raw',
    '842': 'chicken breast, roasted',
    '125': 'egg, whole, raw',
    '130': 'egg, hard-boiled',
    '61': 'milk 2% M.F. (Canadian vitamin D fortification)',
    '4471': 'white long-grain rice, dry',
    '4473': 'parboiled long-grain rice, cooked',
    '1704': 'banana, raw',
    '1696': 'apple with skin, raw',
    '4067': 'whole wheat bread, commercial',
    '3399': 'peanut butter, smooth',
    '6979': 'Greek yogurt, plain, fat free',
    '119': 'cheddar, mild',
    '3182': 'Atlantic salmon, farmed, raw',
    '2683': 'ground beef, lean, raw',
    '2478': 'potato, baked, flesh and skin',
    '2374': 'broccoli, raw',
    '4464': 'pasta, enriched, cooked',
    '2534': 'almonds',
    '1616': 'navel orange, raw',
    '3393': 'lentils, boiled',
    '3404': 'tofu, firm',
    '1749': 'strawberries, raw',
    '3671': 'bagel, plain',
    '1464': 'oats, large flakes, dry (Quaker)',
}
SR_FOODS = {  # FDC id
    '171477': 'chicken breast, meat only, roasted (SR)',
    '168877': 'white rice, long-grain, regular, raw (SR)',
    '168878': 'white rice, long-grain, regular, cooked (SR)',
    '173944': 'banana, raw (SR)',
    '171287': 'egg, whole, raw (SR)',
    '169736': 'pasta, dry, enriched (SR)',
    '169737': 'pasta, cooked, enriched (SR)',
}
FOUNDATION_N = 3  # first N Foundation foods that publish energy, as a format check


def read_csv(z, name):
    key = next(k for k in z.namelist() if k.lower().endswith(name.lower()))
    return list(csv.DictReader(io.TextIOWrapper(z.open(key), encoding='utf-8-sig')))


def cnf():
    out = []
    with zipfile.ZipFile(RAW / 'cnf_2026.zip') as z:
        names = {r['Food_Code']: r for r in read_csv(z, 'Food_Name.csv')}
        amounts = {}
        for r in read_csv(z, 'Nutrient_Amount.csv'):
            if r['Food_Code'] in CNF_FOODS and r['Nutrient_Code'] in NBR:
                amounts.setdefault(r['Food_Code'], {})[NBR[r['Nutrient_Code']]] = float(r['Nutrient_Amount'])
        mnames = {r['Measure_Code']: r['Measure_Description_and_Unit_EN'] for r in read_csv(z, 'Measure_Name.csv')}
        portions = {}
        for r in read_csv(z, 'Measure_Weight_Conversion.csv'):
            if r['Food_Code'] in CNF_FOODS and r['Measure_Type_Code'] == '6':
                portions.setdefault(r['Food_Code'], []).append({'label': mnames.get(r['Measure_Code']), 'grams': float(r['Measure_Weight_Conversion'])})
    for code, why in CNF_FOODS.items():
        out.append({'src': 'cnf', 'src_id': code, 'name': names[code]['Food_Description_EN'], 'why': why,
                    'per100g': amounts.get(code, {}), 'portions': portions.get(code, [])[:3]})
    return out


def sr():
    out = []
    with zipfile.ZipFile(RAW / 'fdc_sr_legacy_2018-04.csv.zip') as z:
        nbr = {r['id']: r['nutrient_nbr'] for r in read_csv(z, '/nutrient.csv')}
        names = {r['fdc_id']: r['description'] for r in read_csv(z, '/food.csv') if r['fdc_id'] in SR_FOODS}
        amounts = {}
        for r in read_csv(z, 'food_nutrient.csv'):
            if r['fdc_id'] in SR_FOODS and nbr.get(r['nutrient_id']) in NBR:
                amounts.setdefault(r['fdc_id'], {})[NBR[nbr[r['nutrient_id']]]] = float(r['amount'])
    for fid, why in SR_FOODS.items():
        out.append({'src': 'fdc_sr', 'src_id': fid, 'name': names[fid], 'why': why, 'per100g': amounts.get(fid, {})})
    return out


def foundation():
    out = []
    with zipfile.ZipFile(RAW / 'fdc_foundation_2026-10-29.json.zip') as z:
        data = json.load(z.open(next(n for n in z.namelist() if n.endswith('.json'))))
    for f in data['FoundationFoods']:
        vals = {}
        for fn in f['foodNutrients']:
            n = str(fn['nutrient'].get('number'))
            if n in NBR and 'amount' in fn:
                vals[NBR[n]] = fn['amount']
        # Documented fallbacks when the primary number is absent (see src/shared/nutrients.ts)
        for prim, alt, key in (('269', '269.3', 'sugars'), ('205', '205.2', 'carbs'), ('291', '293', 'fiber')):
            if key not in vals:
                hit = [fn['amount'] for fn in f['foodNutrients'] if str(fn['nutrient'].get('number')) == alt and 'amount' in fn]
                if hit: vals[key] = hit[0]
        # Foundation energy: Atwater specific (958), else general (957) — the app's documented order.
        for e in ('958', '957'):
            hit = [fn['amount'] for fn in f['foodNutrients'] if str(fn['nutrient'].get('number')) == e and 'amount' in fn]
            if hit and 'energy' not in vals:
                vals['energy'] = hit[0]
        if 'energy' in vals and 'protein' in vals:
            out.append({'src': 'fdc_foundation', 'src_id': str(f['fdcId']), 'name': f['description'], 'why': 'Foundation format check', 'per100g': vals})
        if len(out) >= FOUNDATION_N:
            break
    return out


OFF_FIELDS = {'energy-kcal_100g': ('energy', 1), 'proteins_100g': ('protein', 1), 'fat_100g': ('fat', 1),
              'carbohydrates_100g': ('carbs', 1), 'sodium_100g': ('sodium', 1000), 'fiber_100g': ('fiber', 1)}


def off(barcodes):
    out = []
    for code in barcodes:
        url = f'https://world.openfoodfacts.org/api/v2/product/{code}?fields=code,product_name,brands,nutriments'
        req = urllib.request.Request(url, headers={'User-Agent': 'PersonalNutritionTracker-tests/1.0 (personal, non-commercial use)'})
        p = json.load(urllib.request.urlopen(req, timeout=60)).get('product', {})
        nm = p.get('nutriments', {})
        vals = {k: nm[f] * m for f, (k, m) in OFF_FIELDS.items() if isinstance(nm.get(f), (int, float))}
        out.append({'src': 'off', 'src_id': code, 'name': p.get('product_name'), 'brand': p.get('brands'), 'why': 'Canadian product by barcode (live OFF API)',
                    'source_url': url, 'per100g': vals})
    return out


if __name__ == '__main__':
    foods = cnf() + sr() + foundation() + off(sys.argv[1:])
    OUT.write_text(json.dumps({'generated': datetime.date.today().isoformat(), 'foods': foods}, indent=1, ensure_ascii=False), encoding='utf-8')
    print(f'wrote {len(foods)} reference foods to {OUT}')
    for f in foods:
        print(f"  {f['src']:15} {f['src_id']:>14}  {f['name'][:60]}  kcal={f['per100g'].get('energy')}")
