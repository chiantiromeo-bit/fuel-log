// Your personal data: food log, your own foods/labels/recipes, saved meals, day notes, settings.
// Stored only in this browser's IndexedDB on your phone. Nothing is sent anywhere.
import { signal } from '@preact/signals';
import type { Profile, DayType, Target } from '../shared/targets.ts';

export type Badge = 'verified' | 'label' | 'community' | 'custom' | 'estimate';
export type Meal = 'breakfast' | 'lunch' | 'dinner' | 'snacks';
export const MEALS: Meal[] = ['breakfast', 'lunch', 'dinner', 'snacks'];

/** A copy of the food's data at the moment you logged it, so old days never change when the database updates. */
export type FoodSnap = {
  ref: string; // "db:<id>" (food database) or "my:<id>" (your foods)
  src: string; src_id: string; name: string; brand?: string | null; badge: Badge;
  per100: Record<string, number>; n_nutrients: number; flags?: string | null;
};
export type Entry = { id: string; date: string; meal: Meal; food: FoodSnap; grams: number; amountText: string; note?: string; created: number };
export type MyFood = {
  id: string; kind: 'custom' | 'label' | 'community' | 'recipe'; name: string; brand?: string | null; barcode?: string | null;
  badge: Badge; src: string; src_id: string; per100: Record<string, number>;
  servingG?: number | null; servingLabel?: string | null; portions?: { label_en: string; grams: number }[];
  recipe?: { ingredients: { food: FoodSnap; grams: number }[]; cookedWeightG: number; partial: string[] };
  partial?: string[]; quality?: string[]; created: number; updated: number;
};
export type SavedMeal = { id: string; name: string; items: { food: FoodSnap; grams: number; amountText: string }[]; created: number };
export type Day = { date: string; type?: DayType; note?: string };
export type Settings = { profile?: Profile; overrides?: Record<string, Partial<Target>>; lang?: 'en' | 'fr'; persistAsked?: boolean };

const DB_NAME = 'fuel-log';
let dbp: Promise<IDBDatabase> | null = null;
function idb() {
  if (!dbp)
    dbp = new Promise((resolve, reject) => {
      const r = indexedDB.open(DB_NAME, 1);
      r.onupgradeneeded = () => {
        const d = r.result;
        d.createObjectStore('entries', { keyPath: 'id' }).createIndex('date', 'date');
        d.createObjectStore('myfoods', { keyPath: 'id' }).createIndex('barcode', 'barcode');
        d.createObjectStore('meals', { keyPath: 'id' });
        d.createObjectStore('days', { keyPath: 'date' });
        d.createObjectStore('kv');
      };
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
  return dbp;
}
function req<T>(r: IDBRequest<T>) {
  return new Promise<T>((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
}
async function tx(store: string, mode: IDBTransactionMode = 'readonly') {
  return (await idb()).transaction(store, mode).objectStore(store);
}

export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

/** Bumped on every write so views re-read. */
export const version = signal(0);
const bump = () => (version.value++);

export const store = {
  async entriesFor(date: string) {
    return (await req((await tx('entries')).index('date').getAll(date))) as Entry[];
  },
  async entriesBetween(from: string, to: string) {
    return (await req((await tx('entries')).index('date').getAll(IDBKeyRange.bound(from, to)))) as Entry[];
  },
  async allEntries() { return (await req((await tx('entries')).getAll())) as Entry[]; },
  async putEntry(e: Entry) { await req((await tx('entries', 'readwrite')).put(e)); bump(); },
  async putEntries(es: Entry[]) {
    const s = await tx('entries', 'readwrite');
    await Promise.all(es.map((e) => req(s.put(e))));
    bump();
  },
  async deleteEntry(id: string) { await req((await tx('entries', 'readwrite')).delete(id)); bump(); },

  async myFoods() { return (await req((await tx('myfoods')).getAll())) as MyFood[]; },
  async myFood(id: string) { return (await req((await tx('myfoods')).get(id))) as MyFood | undefined; },
  async myFoodByBarcode(codes: string[]) {
    const s = await tx('myfoods');
    for (const c of codes) {
      const f = (await req(s.index('barcode').get(c))) as MyFood | undefined;
      if (f) return f;
    }
    return undefined;
  },
  async putMyFood(f: MyFood) { await req((await tx('myfoods', 'readwrite')).put(f)); bump(); },
  async deleteMyFood(id: string) { await req((await tx('myfoods', 'readwrite')).delete(id)); bump(); },

  async meals() { return (await req((await tx('meals')).getAll())) as SavedMeal[]; },
  async putMeal(m: SavedMeal) { await req((await tx('meals', 'readwrite')).put(m)); bump(); },
  async deleteMeal(id: string) { await req((await tx('meals', 'readwrite')).delete(id)); bump(); },

  async day(date: string) { return ((await req((await tx('days')).get(date))) as Day | undefined) ?? { date }; },
  async daysBetween(from: string, to: string) { return (await req((await tx('days')).getAll(IDBKeyRange.bound(from, to)))) as Day[]; },
  async putDay(d: Day) { await req((await tx('days', 'readwrite')).put(d)); bump(); },

  async settings() { return ((await req((await tx('kv')).get('settings'))) as Settings | undefined) ?? {}; },
  async putSettings(s: Settings) { await req((await tx('kv', 'readwrite')).put(s, 'settings')); bump(); },

  async exportAll() {
    const [entries, myfoods, meals, days, settings] = await Promise.all([
      this.allEntries(), this.myFoods(), this.meals(),
      (async () => (await req((await tx('days')).getAll())) as Day[])(), this.settings(),
    ]);
    return { app: 'fuel-log', format: 1, exported: new Date().toISOString(), entries, myfoods, meals, days, settings };
  },
  async importAll(data: any) {
    if (data?.app !== 'fuel-log') throw new Error('This file is not a Fuel Log backup.');
    const d = await idb();
    const t = d.transaction(['entries', 'myfoods', 'meals', 'days', 'kv'], 'readwrite');
    for (const e of data.entries ?? []) t.objectStore('entries').put(e);
    for (const f of data.myfoods ?? []) t.objectStore('myfoods').put(f);
    for (const m of data.meals ?? []) t.objectStore('meals').put(m);
    for (const x of data.days ?? []) t.objectStore('days').put(x);
    if (data.settings) t.objectStore('kv').put(data.settings, 'settings');
    await new Promise((res, rej) => { t.oncomplete = res; t.onerror = () => rej(t.error); });
    bump();
  },
};
