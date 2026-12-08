// Builds public/data/foods.sqlite from the files in data/raw/ (run download.ts first).
// Every food keeps its source and the source's own ID. Nutrients are stored per 100 g edible portion
// exactly as published; a missing nutrient is simply absent (shown as "no data", never 0).
// Usage: node scripts/data/build.ts [--skip-off]
import { DatabaseSync } from 'node:sqlite';
import { createReadStream, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync, renameSync } from 'node:fs';
import { createGunzip, gzipSync, constants as zc } from 'node:zlib';
import { StringDecoder } from 'node:string_decoder';
import { join } from 'node:path';
import { unzipSync, strFromU8 } from 'fflate';
import { parse } from 'csv-parse/sync';
import { SOURCES, STATIC_SOURCES } from './sources.ts';
import { NUTRIENTS } from '../../src/shared/nutrients.ts';
import { checkPer100g, dropUnlistedZeros } from '../../src/shared/quality.ts';

const ROOT = join(import.meta.dirname, '..', '..');
const RAW = join(ROOT, 'data', 'raw');
const OUT_DIR = join(ROOT, 'public', 'data'); // what the app downloads
const OUT = join(ROOT, 'data', 'build', 'foods.sqlite'); // full DB, also used by the tests
const OUT_GZ = join(OUT_DIR, 'foods.sqlite.gz');
const REPORT = join(ROOT, 'data', 'build', 'report.json');
const skipOff = process.argv.includes('--skip-off');

mkdirSync(OUT_DIR, { recursive: true });
mkdirSync(join(ROOT, 'data', 'build'), { recursive: true });
if (existsSync(join(OUT_DIR, 'foods.sqlite'))) rmSync(join(OUT_DIR, 'foods.sqlite')); // older layout
const TMP = OUT + '.building';
if (existsSync(TMP)) rmSync(TMP);

const report: any = { built: new Date().toISOString(), sources: {}, off: {} };
const manifest = existsSync(join(RAW, 'manifest.json')) ? JSON.parse(readFileSync(join(RAW, 'manifest.json'), 'utf8')) : {};

function rawFile(id: string) {
  const s = SOURCES.find((x) => x.id === id)!;
  const p = join(RAW, s.file);
  if (!existsSync(p)) throw new Error(`Missing ${p}. Run "npm run download" first.`);
  return p;
}
function unzip(id: string) {
  return unzipSync(new Uint8Array(readFileSync(rawFile(id))));
}
function findEntry(files: Record<string, Uint8Array>, endsWith: string) {
  const k = Object.keys(files).find((f) => f.toLowerCase().endsWith(endsWith.toLowerCase()));
  if (!k) throw new Error(`File ${endsWith} not found in archive`);
  return strFromU8(files[k]).replace(/^﻿/, '');
}
const csv = (text: string): Record<string, string>[] => parse(text, { columns: true, skip_empty_lines: true, relax_quotes: true });
const num = (s: unknown) => {
  if (s === undefined || s === null || s === '') return null;
  const v = Number(s);
  return Number.isFinite(v) ? v : null;
};

// ---------- schema ----------
const db = new DatabaseSync(TMP);
db.exec(`
PRAGMA journal_mode=OFF; PRAGMA synchronous=OFF; PRAGMA page_size=4096;
CREATE TABLE meta(key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE source(id TEXT PRIMARY KEY, name TEXT, version TEXT, url TEXT, homepage TEXT, license TEXT, license_url TEXT, credit TEXT, retrieved TEXT);
CREATE TABLE nutrient(id INTEGER PRIMARY KEY, key TEXT, name_en TEXT, name_fr TEXT, unit TEXT, grp TEXT, decimals INTEGER, hidden INTEGER);
CREATE TABLE food(
  id INTEGER PRIMARY KEY,
  src TEXT NOT NULL,           -- source id (see source table)
  src_id TEXT NOT NULL,        -- the source's own ID (CNF Food_Code, FDC fdcId, barcode)
  name_en TEXT, name_fr TEXT, alt TEXT, brand TEXT,
  barcode TEXT, grp TEXT,
  badge TEXT NOT NULL,         -- verified | label | community
  state TEXT,                  -- raw | cooked | NULL
  ndb TEXT,                    -- USDA NDB number when known (links CNF/SR/yields)
  n_nutrients INTEGER,
  rank INTEGER NOT NULL,       -- lower = preferred (source priority)
  hidden INTEGER DEFAULT 0,    -- 1 = duplicate of a higher-priority entry
  flags TEXT,                  -- quality notes, comma separated
  serving_g REAL, serving_label TEXT, quantity TEXT
);
CREATE TABLE food_nutrient(food_id INTEGER, nutrient_id INTEGER, amount REAL, PRIMARY KEY(food_id, nutrient_id)) WITHOUT ROWID;
CREATE TABLE portion(food_id INTEGER, label_en TEXT, label_fr TEXT, grams REAL, kind TEXT);
CREATE TABLE refuse(food_id INTEGER PRIMARY KEY, pct REAL, description_en TEXT, description_fr TEXT);
CREATE TABLE cook_yield(ndb TEXT, description TEXT, method TEXT, yield_pct REAL, min_pct REAL, max_pct REAL, n INTEGER);
CREATE TABLE food_pair(raw_id INTEGER, cooked_id INTEGER, PRIMARY KEY(raw_id, cooked_id)) WITHOUT ROWID;
`);

for (const n of NUTRIENTS)
  db.prepare('INSERT INTO nutrient VALUES (?,?,?,?,?,?,?,?)').run(n.id, n.key, n.name_en, n.name_fr, n.unit, n.group, n.decimals, n.hidden ? 1 : 0);
for (const s of SOURCES)
  db.prepare('INSERT INTO source VALUES (?,?,?,?,?,?,?,?,?)').run(s.id, s.name, s.version, s.url, s.homepage, s.license, s.licenseUrl, s.credit, manifest[s.id]?.retrieved ?? null);
for (const s of STATIC_SOURCES)
  db.prepare('INSERT INTO source VALUES (?,?,?,?,?,?,?,?,?)').run(s.id, s.name, 'frozen', s.url, s.homepage, s.license, '', s.credit, null);

const insFood = db.prepare(`INSERT INTO food(id,src,src_id,name_en,name_fr,alt,brand,barcode,grp,badge,state,ndb,n_nutrients,rank,flags,serving_g,serving_label,quantity)
  VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
const insFN = db.prepare('INSERT INTO food_nutrient VALUES (?,?,?)');
const insPortion = db.prepare('INSERT INTO portion VALUES (?,?,?,?,?)');
let nextId = 1;

// Pick the preferred value for each tracked nutrient from a map of nutrient_nbr -> amount.
function pickNutrients(byNbr: Map<string, number>): Map<number, number> {
  const out = new Map<number, number>();
  for (const n of NUTRIENTS) {
    for (const nbr of n.nbr) {
      const v = byNbr.get(nbr);
      if (v != null) {
        out.set(n.id, v);
        break;
      }
    }
  }
  // Vitamin D: µg preferred; IU converted with the defined factor (1 µg = 40 IU).
  if (!out.has(16) && byNbr.get('324') != null) out.set(16, byNbr.get('324')! / 40);
  return out;
}

// "raw" also covers uncooked dry grains/pasta/legumes ("Grains, rice, white, long-grain, regular, dry").
const RAW_RE = /\braw\b|\bcru(e|s|es)?\b|, dry\b/i;
const COOKED_RE = /\b(cooked|roasted|boiled|baked|broiled|grilled|fried|pan-fried|braised|stewed|steamed|poached|simmered|microwaved|toasted|cuit(e|s|es)?|rôti(e|s|es)?|bouilli(e|s|es)?|grillé(e|s|es)?)\b/i;
function stateOf(name: string): 'raw' | 'cooked' | null {
  if (RAW_RE.test(name)) return 'raw';
  if (COOKED_RE.test(name)) return 'cooked';
  return null;
}

function addFood(f: {
  src: string; srcId: string; nameEn: string; nameFr?: string | null; alt?: string | null; brand?: string | null;
  barcode?: string | null; grp?: string | null; badge: string; ndb?: string | null; rank: number; flags?: string[];
  servingG?: number | null; servingLabel?: string | null; quantity?: string | null; nutrients: Map<number, number>;
}) {
  const id = nextId++;
  insFood.run(id, f.src, f.srcId, f.nameEn, f.nameFr ?? null, f.alt ?? null, f.brand ?? null, f.barcode ?? null, f.grp ?? null,
    f.badge, stateOf(f.nameEn), f.ndb ?? null, [...f.nutrients.keys()].filter((k) => k !== 21).length, f.rank,
    f.flags?.length ? f.flags.join(',') : null, f.servingG ?? null, f.servingLabel ?? null, f.quantity ?? null);
  for (const [k, v] of f.nutrients) insFN.run(id, k, v);
  return id;
}

const tidy = (s: string) => s.replace(/\s+/g, ' ').trim();

// ---------- 1. Canadian Nutrient File 2026 (priority 1) ----------
function buildCnf() {
  console.log('CNF 2026…');
  const z = unzip('cnf');
  const groups = new Map(csv(findEntry(z, 'CNF_Food_Group.csv')).map((r) => [r.CNF_Food_Group_Code, r.CNF_Food_Group_Description_EN]));
  const nutNames = new Map(csv(findEntry(z, 'Nutrient_Name.csv')).map((r) => [r.Nutrient_Code, r]));
  const measures = new Map(csv(findEntry(z, 'Measure_Name.csv')).map((r) => [r.Measure_Code, r]));
  const amounts = new Map<string, Map<string, number>>();
  for (const r of csv(findEntry(z, 'Nutrient_Amount.csv'))) {
    const v = num(r.Nutrient_Amount);
    if (v == null) continue;
    // CNF nutrient codes use the same numbering as USDA nutrient_nbr (203 = protein, …)
    const nbr = String(nutNames.get(r.Nutrient_Code)?.Nutrient_Code ?? r.Nutrient_Code);
    if (!amounts.has(r.Food_Code)) amounts.set(r.Food_Code, new Map());
    amounts.get(r.Food_Code)!.set(nbr, v);
  }
  const idByCode = new Map<string, number>();
  let count = 0;
  for (const r of csv(findEntry(z, 'Food_Name.csv'))) {
    const nutrients = pickNutrients(amounts.get(r.Food_Code) ?? new Map());
    const ndb = r.USDA_NDB_Code ? String(Number(r.USDA_NDB_Code)) : null;
    const id = addFood({
      src: 'cnf', srcId: r.Food_Code, nameEn: tidy(r.Food_Description_EN), nameFr: tidy(r.Food_Description_FR),
      alt: [r.Alternate_Description_EN, r.Alternate_Description_FR].filter(Boolean).join(' | ') || null,
      grp: groups.get(r.CNF_Food_Group_Code) ?? null, badge: 'verified', ndb, rank: 1, nutrients,
    });
    idByCode.set(r.Food_Code, id);
    count++;
  }
  let portions = 0, refuses = 0;
  // Refuse rows: measure 750 = total refuse %, other measure codes = its parts (bone 18%, skin 2%…).
  const refuse = new Map<number, { total: number | null; en: string[]; fr: string[] }>();
  for (const r of csv(findEntry(z, 'Measure_Weight_Conversion.csv'))) {
    const id = idByCode.get(r.Food_Code);
    const v = num(r.Measure_Weight_Conversion);
    if (!id || v == null) continue;
    const m = measures.get(r.Measure_Code);
    if (r.Measure_Type_Code === '3') {
      if (!refuse.has(id)) refuse.set(id, { total: null, en: [], fr: [] });
      const e = refuse.get(id)!;
      if (r.Measure_Code === '750') e.total = v;
      else if (v > 0) {
        e.en.push(`${m?.Measure_Description_and_Unit_EN ?? '?'} ${v}%`);
        e.fr.push(`${m?.Measure_Description_and_Unit_FR ?? '?'} ${v} %`);
      }
    } else if (v > 0) {
      insPortion.run(id, tidy(m?.Measure_Description_and_Unit_EN ?? '?'), tidy(m?.Measure_Description_and_Unit_FR ?? ''), v, r.Measure_Type_Code === '9' ? 'yield' : 'measure');
      portions++;
    }
  }
  const insRefuse = db.prepare('INSERT INTO refuse VALUES (?,?,?,?)');
  for (const [id, e] of refuse) {
    if (e.total == null) continue;
    insRefuse.run(id, e.total, e.en.join(', ') || null, e.fr.join(', ') || null);
    if (e.total > 0) refuses++;
  }
  report.sources.cnf = { foods: count, portions, foods_with_refuse: refuses };
  console.log(`  ${count} foods, ${portions} portions, ${refuses} foods with an inedible part (refuse > 0)`);
}

// ---------- 2. USDA Foundation Foods (JSON) ----------
function portionLabel(p: any) {
  const unit = p.measureUnit?.name && p.measureUnit.name !== 'undetermined' ? p.measureUnit.name : '';
  const parts = [p.amount ?? p.value ?? '', unit, p.modifier || '', !unit && !p.modifier ? p.portionDescription || '' : ''];
  return tidy(parts.join(' ')) || tidy(p.portionDescription || '');
}
function buildFdcJson(id: 'fdc_foundation' | 'fdc_fndds', key: string, rank: number) {
  console.log(`${id}…`);
  const z = unzip(id);
  const name = Object.keys(z).find((f) => f.endsWith('.json'))!;
  const data = JSON.parse(strFromU8(z[name]));
  const list = data[key] as any[];
  let count = 0;
  for (const f of list) {
    const byNbr = new Map<string, number>();
    for (const fn of f.foodNutrients ?? []) {
      const nbr = fn.nutrient?.number;
      if (nbr != null && typeof fn.amount === 'number') byNbr.set(String(nbr), fn.amount);
    }
    const nutrients = pickNutrients(byNbr);
    const flags: string[] = [];
    if (id === 'fdc_fndds') flags.push('calculated_recipe');
    if (!nutrients.has(1)) flags.push('no_energy_published');
    // "Carbohydrate by difference" can come out slightly below 0 from lab error. Stored as published;
    // the app counts it as 0 and shows a note.
    if ((nutrients.get(3) ?? 0) < 0) flags.push('negative_carbs_published');
    const fid = addFood({
      src: id, srcId: String(f.fdcId), nameEn: tidy(f.description), grp: f.foodCategory?.description ?? f.wweiaFoodCategory?.wweiaFoodCategoryDescription ?? null,
      badge: 'verified', ndb: f.ndbNumber ? String(f.ndbNumber) : null, rank, flags, nutrients,
    });
    for (const p of f.foodPortions ?? []) {
      if (typeof p.gramWeight === 'number' && p.gramWeight > 0) insPortion.run(fid, portionLabel(p), null, p.gramWeight, 'measure');
    }
    count++;
  }
  report.sources[id] = { foods: count };
  console.log(`  ${count} foods`);
}

// ---------- 3. USDA SR Legacy (CSV) ----------
function buildSr() {
  console.log('SR Legacy…');
  const z = unzip('fdc_sr');
  const nutrientNbr = new Map(csv(findEntry(z, '/nutrient.csv')).map((r) => [r.id, r.nutrient_nbr]));
  const ndbByFdc = new Map(csv(findEntry(z, 'sr_legacy_food.csv')).map((r) => [r.fdc_id, r.NDB_number]));
  const cats = new Map(csv(findEntry(z, 'food_category.csv')).map((r) => [r.id, r.description]));
  const units = new Map(csv(findEntry(z, 'measure_unit.csv')).map((r) => [r.id, r.name]));
  const amounts = new Map<string, Map<string, number>>();
  for (const r of csv(findEntry(z, 'food_nutrient.csv'))) {
    const v = num(r.amount);
    const nbr = nutrientNbr.get(r.nutrient_id);
    if (v == null || !nbr) continue;
    if (!amounts.has(r.fdc_id)) amounts.set(r.fdc_id, new Map());
    amounts.get(r.fdc_id)!.set(String(nbr), v);
  }
  const idByFdc = new Map<string, number>();
  let count = 0;
  for (const r of csv(findEntry(z, '/food.csv'))) {
    const id = addFood({
      src: 'fdc_sr', srcId: r.fdc_id, nameEn: tidy(r.description), grp: cats.get(r.food_category_id) ?? null, badge: 'verified',
      ndb: ndbByFdc.get(r.fdc_id) ?? null, rank: 2, nutrients: pickNutrients(amounts.get(r.fdc_id) ?? new Map()),
    });
    idByFdc.set(r.fdc_id, id);
    count++;
  }
  let portions = 0;
  for (const r of csv(findEntry(z, 'food_portion.csv'))) {
    const id = idByFdc.get(r.fdc_id);
    const g = num(r.gram_weight);
    if (!id || !g) continue;
    const unit = r.measure_unit_id !== '9999' ? units.get(r.measure_unit_id) ?? '' : '';
    insPortion.run(id, tidy(`${r.amount} ${unit} ${r.modifier || r.portion_description}`), null, g, 'measure');
    portions++;
  }
  report.sources.fdc_sr = { foods: count, portions };
  console.log(`  ${count} foods, ${portions} portions`);
}

// ---------- 4. Open Food Facts, Canadian products ----------
// Column -> [nutrient key, factor to convert from OFF's grams-per-100 g to our unit]
const OFF_COLS: [string, string, number][] = [
  ['energy-kcal_100g', 'energy', 1], ['proteins_100g', 'protein', 1], ['carbohydrates_100g', 'carbs', 1], ['fat_100g', 'fat', 1],
  ['fiber_100g', 'fiber', 1], ['sugars_100g', 'sugars', 1], ['saturated-fat_100g', 'satfat', 1], ['trans-fat_100g', 'transfat', 1],
  ['cholesterol_100g', 'cholesterol', 1000], ['sodium_100g', 'sodium', 1000], ['potassium_100g', 'potassium', 1000],
  ['calcium_100g', 'calcium', 1000], ['iron_100g', 'iron', 1000], ['magnesium_100g', 'magnesium', 1000], ['zinc_100g', 'zinc', 1000],
  ['vitamin-d_100g', 'vitd', 1e6], ['vitamin-c_100g', 'vitc', 1000], ['vitamin-b12_100g', 'b12', 1e6],
  // Vitamin A and folate are skipped: OFF does not say whether they are RAE / DFE.
];
const NUT_ID = Object.fromEntries(NUTRIENTS.map((n) => [n.key, n.id]));

// Reads a gzip text file line by line. Pulling chunk by chunk keeps memory flat (Node's readline
// iterator queued lines faster than we processed them and ran out of memory on the 9 GB export).
async function* readLines(path: string) {
  const dec = new StringDecoder('utf8');
  let buf = '';
  for await (const chunk of createReadStream(path, { highWaterMark: 1 << 20 }).pipe(createGunzip({ chunkSize: 1 << 20 }))) {
    buf += dec.write(chunk as Buffer);
    let start = 0, i: number;
    while ((i = buf.indexOf('\n', start)) !== -1) {
      yield buf.charCodeAt(i - 1) === 13 ? buf.slice(start, i - 1) : buf.slice(start, i);
      start = i + 1;
    }
    buf = buf.slice(start);
  }
  buf += dec.end();
  if (buf) yield buf;
}

async function buildOff() {
  const path = rawFile('off');
  console.log(`Open Food Facts (${(statSync(path).size / 1e9).toFixed(2)} GB, streaming)…`);
  let header: string[] | null = null;
  let col: Record<string, number> = {};
  const r = report.off;
  Object.assign(r, { rows: 0, canada: 0, kept: 0, no_name: 0, bad_barcode: 0, too_little_data: 0, quality_error: 0, serving_problem: 0, warn: 0, duplicate_barcode: 0 });
  const seen = new Map<string, { id: number; t: number }>();
  db.exec('BEGIN');
  for await (const line of readLines(path)) {
    if (!header) {
      header = line.split('\t');
      col = Object.fromEntries(header.map((h, i) => [h, i]));
      for (const need of ['code', 'product_name', 'countries_tags', 'energy-kcal_100g'])
        if (!(need in col)) throw new Error(`OFF export is missing column ${need}; the format may have changed.`);
      continue;
    }
    r.rows++;
    if (r.rows % 500000 === 0) console.log(`  …${(r.rows / 1e6).toFixed(1)}M rows read, ${r.kept} Canadian products kept`);
    if (!line.includes('en:canada')) continue; // fast pre-filter; the exact check is below
    const c = line.split('\t');
    const get = (name: string) => (col[name] != null ? c[col[name]] ?? '' : '');
    if (!get('countries_tags').split(',').includes('en:canada')) continue;
    r.canada++;
    // Copy into a fresh string: a slice would keep the whole 1 MB text chunk alive in the `seen` map.
    const code = Buffer.from(get('code').trim(), 'latin1').toString('latin1');
    if (!/^\d{8,14}$/.test(code)) { r.bad_barcode++; continue; }
    const nameEn = tidy(get('product_name_en') || get('product_name'));
    const nameFr = tidy(get('product_name_fr'));
    if (!nameEn && !nameFr) { r.no_name++; continue; }

    const per100: Record<string, number> = {};
    for (const [colName, key, factor] of OFF_COLS) {
      const v = num(get(colName));
      if (v != null) per100[key] = v * factor;
    }
    const flags: string[] = [];
    if (dropUnlistedZeros(per100)) flags.push('unlisted_zero_dropped');
    if (per100.energy == null) {
      const kj = num(get('energy-kj_100g'));
      if (kj != null) { per100.energy = kj / 4.184; flags.push('kcal_from_kj'); }
    } else {
      const kj = num(get('energy-kj_100g'));
      if (kj != null && per100.energy > 0 && (kj < 3.7 * per100.energy - 2 || kj > 4.7 * per100.energy + 2)) { r.quality_error++; continue; }
    }
    if (per100.energy == null || per100.protein == null || per100.carbs == null || per100.fat == null) { r.too_little_data++; continue; }
    const q = checkPer100g(per100);
    if (q.level === 'error') { r.quality_error++; continue; }
    if (q.level === 'warn') { flags.push('energy_check_warning'); r.warn++; }
    const dqErrors = get('data_quality_errors_tags');
    if (/nutrition|energy/.test(dqErrors)) { r.quality_error++; continue; }

    let servingG = num(get('serving_quantity'));
    const per = get('nutrition_data_per');
    if (per === 'serving') {
      if (servingG == null || servingG < 1 || servingG > 500) { r.serving_problem++; continue; }
      flags.push('converted_from_serving');
    }
    if (servingG != null && (servingG < 1 || servingG > 2000)) servingG = null;

    const t = num(get('last_modified_t')) ?? 0;
    const prev = seen.get(code);
    if (prev) {
      r.duplicate_barcode++;
      if (prev.t >= t) continue;
      db.prepare('DELETE FROM food WHERE id=?').run(prev.id);
      db.prepare('DELETE FROM food_nutrient WHERE food_id=?').run(prev.id);
      db.prepare('DELETE FROM portion WHERE food_id=?').run(prev.id);
    }
    const nutrients = new Map<number, number>();
    for (const [k, v] of Object.entries(per100)) nutrients.set(NUT_ID[k], v);
    const id = addFood({
      src: 'off', srcId: code, nameEn: nameEn || nameFr, nameFr: nameFr || null, brand: tidy(get('brands')) || null,
      barcode: code, grp: tidy(get('main_category_en')) || null, badge: 'community', rank: 4, flags, nutrients,
      servingG, servingLabel: tidy(get('serving_size')) || null, quantity: tidy(get('quantity')) || null,
    });
    if (servingG) {
      const ss = tidy(get('serving_size'));
      // "40 g" -> "1 serving (40 g)"; "1 bar (40 g)" or "1 serving (40 g)" are kept as written.
      const en = !ss ? '1 serving' : /[a-z]/i.test(ss.replace(/[0-9.,/\s]+(g|ml|mL)\b/g, '')) ? ss : `1 serving (${ss})`;
      insPortion.run(id, en, ss ? `1 portion (${ss})` : '1 portion', servingG, 'label_serving');
    }
    seen.set(code, { id, t });
    r.kept++;
  }
  db.exec('COMMIT');
  console.log(`  ${r.canada} Canadian products found, ${r.kept} kept (see data/build/report.json for why others were dropped)`);
}

// ---------- 5. Cooking yields, duplicates, raw/cooked pairs, search index ----------
function buildYields() {
  const s = STATIC_SOURCES[0];
  const rows = csv(readFileSync(join(ROOT, s.file), 'utf8').replace(/^﻿/, ''));
  const key = (r: Record<string, string>, frag: string) => r[Object.keys(r).find((k) => k.toLowerCase().replace(/\s+/g, ' ').includes(frag))!];
  const ins = db.prepare('INSERT INTO cook_yield VALUES (?,?,?,?,?,?,?)');
  for (const r of rows) {
    const y = num(key(r, 'cooking yield'));
    if (y == null) continue;
    ins.run(String(Number(key(r, 'ndb'))), key(r, 'yield description'), key(r, 'preparation method'), y, num(key(r, 'minimum')), num(key(r, 'maximum')), num(key(r, 'n')) );
  }
  report.sources.usda_yields = { rows: rows.length };
}

function finish() {
  // SR Legacy foods that CNF already carries (CNF adjusted them for Canadian fortification) are hidden.
  const hid = db.prepare(`UPDATE food SET hidden=1 WHERE src='fdc_sr' AND ndb IN (SELECT ndb FROM food WHERE src='cnf' AND ndb IS NOT NULL)`).run();
  report.hidden_sr_duplicates = Number(hid.changes);

  // Raw/cooked pairs: same source, same name once the state words are removed.
  const strip = (n: string) => n.toLowerCase().replace(RAW_RE, '').replace(COOKED_RE, '').replace(/\b(dry|unenriched|enriched|without salt|with salt|not drained|drained)\b/g, '')
    .replace(/[^a-z0-9]+/g, ' ').trim();
  const rows = db.prepare(`SELECT id, src, name_en, state FROM food WHERE state IS NOT NULL AND src IN ('cnf','fdc_sr','fdc_foundation') AND hidden=0`).all() as any[];
  const groups = new Map<string, { raw: number[]; cooked: number[] }>();
  for (const r of rows) {
    // Across CNF / USDA (CNF prefixes some names with "Grains, "), so CNF dry rice links to USDA cooked rice.
    const k = strip(r.name_en).replace(/^grains /, '').split(' ').slice(0, 6).join(' ');
    if (!groups.has(k)) groups.set(k, { raw: [], cooked: [] });
    groups.get(k)![r.state as 'raw' | 'cooked'].push(r.id);
  }
  const insPair = db.prepare('INSERT OR IGNORE INTO food_pair VALUES (?,?)');
  let pairs = 0;
  for (const g of groups.values()) for (const a of g.raw) for (const b of g.cooked) { insPair.run(a, b); pairs++; }
  report.raw_cooked_pairs = pairs;

  db.exec(`
    CREATE INDEX food_barcode ON food(barcode) WHERE barcode IS NOT NULL;
    CREATE INDEX food_src ON food(src, src_id);
    CREATE INDEX portion_food ON portion(food_id);
    CREATE INDEX cook_yield_ndb ON cook_yield(ndb);
    CREATE INDEX pair_cooked ON food_pair(cooked_id);
    CREATE VIRTUAL TABLE food_fts USING fts5(name_en, name_fr, alt, brand, content='food', content_rowid='id', tokenize='trigram remove_diacritics 1');
    INSERT INTO food_fts(rowid, name_en, name_fr, alt, brand) SELECT id, name_en, name_fr, alt, brand FROM food WHERE hidden=0;
    INSERT INTO food_fts(food_fts) VALUES('optimize');
  `);
  const counts = db.prepare('SELECT src, count(*) n, sum(hidden) hidden FROM food GROUP BY src').all();
  report.counts = counts;
  const meta = db.prepare('INSERT INTO meta VALUES (?,?)');
  meta.run('built', report.built);
  meta.run('schema', '1');
  meta.run('counts', JSON.stringify(counts));
  db.exec('VACUUM');
}

// ---------- run ----------
const t0 = Date.now();
db.exec('BEGIN'); buildCnf(); db.exec('COMMIT');
db.exec('BEGIN'); buildFdcJson('fdc_foundation', 'FoundationFoods', 2); db.exec('COMMIT');
db.exec('BEGIN'); buildSr(); db.exec('COMMIT');
db.exec('BEGIN'); buildFdcJson('fdc_fndds', 'SurveyFoods', 3); db.exec('COMMIT');
db.exec('BEGIN'); buildYields(); db.exec('COMMIT');
if (!skipOff) await buildOff();
else console.log('Skipping Open Food Facts (--skip-off)');
finish();
db.close();
if (existsSync(OUT)) rmSync(OUT);
renameSync(TMP, OUT);
const size = statSync(OUT).size;
report.size_bytes = size;
writeFileSync(REPORT, JSON.stringify(report, null, 2));
const gz = gzipSync(readFileSync(OUT), { level: zc.Z_BEST_COMPRESSION });
writeFileSync(OUT_GZ, gz);
writeFileSync(join(OUT_DIR, 'foods-meta.json'), JSON.stringify({ version: report.built, bytes: size, gzBytes: gz.length, counts: report.counts }, null, 2));
console.log(`\nDone in ${((Date.now() - t0) / 1000).toFixed(0)} s → data/build/foods.sqlite (${(size / 1e6).toFixed(1)} MB), public/data/foods.sqlite.gz (${(gz.length / 1e6).toFixed(1)} MB)`);
console.table(report.counts);
