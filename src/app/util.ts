import { signal } from '@preact/signals';
import type { DbFood } from './foods.ts';
import type { Badge, FoodSnap, MyFood, Settings } from './store.ts';
import { defaultTargets, type DayType, type Target } from '../shared/targets.ts';

// ---------- dates (local time) ----------
export const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const today = () => ymd(new Date());
export const addDays = (date: string, n: number) => {
  const [y, m, d] = date.split('-').map(Number);
  return ymd(new Date(y, m - 1, d + n));
};
export const prettyDate = (date: string) => {
  if (date === today()) return 'Today';
  if (date === addDays(today(), -1)) return 'Yesterday';
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-CA', { weekday: 'short', month: 'short', day: 'numeric' });
};

// ---------- routing (#/path?x=y) ----------
export const route = signal(parseHash());
function parseHash() {
  const h = location.hash.replace(/^#/, '') || '/';
  const [path, qs] = h.split('?');
  return { path, params: Object.fromEntries(new URLSearchParams(qs ?? '')) as Record<string, string> };
}
addEventListener('hashchange', () => (route.value = parseHash()));
export const go = (path: string, params: Record<string, string | number | undefined> = {}) => {
  const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== '').map(([k, v]) => [k, String(v)])).toString();
  location.hash = path + (qs ? '?' + qs : '');
};

// ---------- toast ----------
export const toast = signal<string | null>(null);
let toastTimer: any;
export const say = (msg: string) => {
  toast.value = msg;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (toast.value = null), 3500);
};

// ---------- food snapshots ----------
/** Published negative "carbohydrate by difference" (USDA lab artifact) counts as 0 in your totals. */
const clean = (per100: Record<string, number>) => Object.fromEntries(Object.entries(per100).map(([k, v]) => [k, v < 0 ? 0 : v]));

export function snapFromDb(f: DbFood): FoodSnap {
  return {
    ref: `db:${f.id}`, src: f.src, src_id: f.src_id, name: f.name_en, brand: f.brand, badge: f.badge,
    per100: clean(f.per100), n_nutrients: f.n_nutrients, flags: f.flags,
  };
}
export function snapFromMy(f: MyFood): FoodSnap {
  return {
    ref: `my:${f.id}`, src: f.src, src_id: f.src_id, name: f.name, brand: f.brand, badge: f.badge,
    per100: clean(f.per100), n_nutrients: Object.keys(f.per100).filter((k) => k !== 'water').length,
    flags: f.partial?.length ? 'partial:' + f.partial.join('|') : null,
  };
}

export const BADGES: Record<Badge, { label: string; title: string }> = {
  verified: { label: 'Verified', title: 'Lab-analyzed or official government database (Health Canada CNF / USDA)' },
  label: { label: 'Label', title: 'From a printed Nutrition Facts label or official company data. Labels are rounded and legally allowed ±20%.' },
  community: { label: 'Community', title: 'Open Food Facts (volunteer-entered). Passed automatic plausibility checks, but not verified.' },
  custom: { label: 'Custom', title: 'Entered or calculated by you' },
  estimate: { label: 'Estimate', title: 'A guess you adjusted, not a measured value' },
};

export const SOURCE_SHORT: Record<string, string> = {
  cnf: 'Health Canada CNF 2026', fdc_sr: 'USDA SR Legacy', fdc_foundation: 'USDA Foundation', fdc_fndds: 'USDA FNDDS (calculated)',
  off: 'Open Food Facts', my: 'You', label: 'Your label entry', recipe: 'Your recipe',
};

export const FLAG_TEXT: Record<string, string> = {
  calculated_recipe: 'Values calculated by USDA from a standard recipe, not lab-analyzed as a whole dish.',
  no_energy_published: 'USDA publishes no calorie value for this food, so calories show as "no data".',
  negative_carbs_published: 'USDA lists a slightly negative "carbohydrate by difference" (lab rounding); counted as 0 g.',
  kcal_from_kj: 'Calories converted from kilojoules (÷ 4.184).',
  energy_check_warning: 'Calories differ by more than 15% from protein + carbs + fat. Check the package.',
  converted_from_serving: 'Open Food Facts converted these from per-serving values.',
  unlisted_zero_dropped: 'Some vitamins/minerals were entered as 0 but are not required on Canadian labels, so they show as "no data" instead of 0.',
};

// ---------- targets ----------
export function targetsFor(settings: Settings, day: DayType = 'training'): Target[] | null {
  if (!settings.profile) return null;
  const base = defaultTargets(settings.profile, day);
  const o = settings.overrides ?? {};
  return base.map((t) => (o[t.key] ? { ...t, ...o[t.key], source: 'Set by you' } : t));
}

export function download(filename: string, text: string, type = 'text/csv') {
  const url = URL.createObjectURL(new Blob([text], { type: type + ';charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
