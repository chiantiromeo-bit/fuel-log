// Main-thread client for the food database worker.
import { signal } from '@preact/signals';
import type { SearchHit } from '../shared/search.ts';

export const dbProgress = signal<{ stage: string; done: number; total: number } | null>(null);

const worker = new Worker(new URL('./food-worker.ts', import.meta.url), { type: 'module' });
let seq = 0;
const pending = new Map<number, { resolve: (v: any) => void; reject: (e: Error) => void }>();
worker.onmessage = (e) => {
  const m = e.data;
  if (m.type === 'progress') {
    dbProgress.value = m.stage === 'ready' ? null : m;
    return;
  }
  const p = pending.get(m.id);
  if (!p) return;
  pending.delete(m.id);
  m.error ? p.reject(new Error(m.error)) : p.resolve(m.result);
};
function call<T>(method: string, ...args: any[]): Promise<T> {
  const id = ++seq;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    worker.postMessage({ id, method, args, base: document.baseURI });
  });
}

export type DbFood = {
  id: number; src: string; src_id: string; name_en: string; name_fr: string | null; alt: string | null; brand: string | null;
  barcode: string | null; grp: string | null; badge: 'verified' | 'label' | 'community'; state: string | null; n_nutrients: number;
  flags: string | null; serving_g: number | null; serving_label: string | null; quantity: string | null;
  per100: Record<string, number>;
  portions: { label_en: string; label_fr: string | null; grams: number; kind: string }[];
  refuse: { pct: number; description_en: string | null; description_fr: string | null } | null;
  pairs: { id: number; name_en: string; name_fr: string | null; state: string; src: string; badge: string }[];
  yields: { description: string; method: string; yield_pct: number; min_pct: number | null; max_pct: number | null; n: number | null }[];
  source: { id: string; name: string; version: string; homepage: string; license: string; credit: string } | null;
};

export const foods = {
  init: () => call<void>('init'),
  status: () => call<{ storage: string; version: string; counts: { src: string; n: number }[] }>('status'),
  search: (text: string, limit?: number) => call<SearchHit[]>('search', text, limit),
  food: (id: number) => call<DbFood | null>('food', id),
  barcode: (code: string) => call<number | null>('barcode', code),
  sources: () => call<{ sources: any[]; meta: { key: string; value: string }[] }>('sources'),
};
