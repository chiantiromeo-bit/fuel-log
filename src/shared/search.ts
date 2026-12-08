// Food search over the SQLite FTS5 trigram index. Shared by the app (sqlite-wasm in a worker)
// and the tests (node:sqlite), through a tiny "query" function.
// Strategy:
//  1. exact substrings: every word of the query appears somewhere in the name (accent-insensitive)
//  2. typo fallback: any trigram of any word matches, then candidates are scored by trigram overlap
//  Source priority (CNF > USDA > label > community) breaks near-ties.

export type Query = (sql: string, params: unknown[]) => Record<string, any>[];

export type SearchHit = {
  id: number; src: string; src_id: string; name_en: string; name_fr: string | null; brand: string | null;
  badge: string; state: string | null; n_nutrients: number; rank: number; flags: string | null; score: number; kcal: number | null;
};

export function normalize(s: string) {
  return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9%.\s-]/g, ' ').replace(/\s+/g, ' ').trim();
}

const STOP = new Set(['and', 'with', 'the', 'of', 'et', 'de', 'du', 'des', 'la', 'le', 'les', 'avec', 'a', 'an', 'au', 'aux', 'en']);

export function queryWords(q: string) {
  return normalize(q).split(' ').filter((w) => w.length >= 3 && !STOP.has(w));
}

export function trigrams(w: string) {
  const out = new Set<string>();
  for (let i = 0; i + 3 <= w.length; i++) out.add(w.slice(i, i + 3));
  return out;
}

const fts = (s: string) => '"' + s.replace(/"/g, '""') + '"';

const COLS = `f.id, f.src, f.src_id, f.name_en, f.name_fr, f.brand, f.badge, f.state, f.n_nutrients, f.rank, f.flags,
  (SELECT amount FROM food_nutrient WHERE food_id=f.id AND nutrient_id=1) AS kcal`;

// How well one query word matches the best word of the food's text (0..1).
function wordScore(word: string, textWords: string[]) {
  let best = 0;
  const tq = trigrams(word);
  for (const tw of textWords) {
    if (tw === word) return 1;
    if (tw.startsWith(word)) best = Math.max(best, 0.95);
    else if (tw.includes(word)) best = Math.max(best, 0.8);
    else if (tw.length >= 3) {
      const tt = trigrams(tw);
      let inter = 0;
      for (const t of tq) if (tt.has(t)) inter++;
      const sim = inter / (tq.size + tt.size - inter); // Jaccard
      best = Math.max(best, sim * 0.85);
    }
  }
  return best;
}

export function scoreHit(words: string[], row: Record<string, any>) {
  const text = normalize([row.name_en, row.name_fr, row.brand].filter(Boolean).join(' '));
  const textWords = text.split(' ');
  let s = 0;
  for (const w of words) s += wordScore(w, textWords);
  s /= Math.max(1, words.length);
  // The first word of a food name is its "head" ("Chicken, broiler, breast…"): matching it matters most.
  const head = normalize(row.name_en || '').split(' ')[0] ?? '';
  if (words.some((w) => head.startsWith(w))) s += 0.15;
  s -= (row.rank - 1) * 0.04; // source priority
  s -= Math.min(0.15, (row.name_en?.length ?? 0) / 1500); // prefer simple names
  if (row.state === 'raw') s += 0.01;
  return s;
}

export function searchFoods(q: Query, text: string, limit = 40): SearchHit[] {
  const words = queryWords(text);
  if (!words.length) return [];
  const seen = new Map<number, SearchHit>();
  const add = (rows: Record<string, any>[]) => {
    for (const r of rows) if (!seen.has(r.id)) seen.set(r.id, { ...(r as any), score: scoreHit(words, r) });
  };
  // 1) all words present as substrings
  add(q(`SELECT ${COLS} FROM food_fts JOIN food f ON f.id = food_fts.rowid
         WHERE food_fts MATCH ? AND f.hidden = 0 ORDER BY f.rank, length(f.name_en) LIMIT 300`, [words.map(fts).join(' AND ')]));
  // 2) typo-tolerant: any trigram, scored afterwards
  if (seen.size < limit) {
    const grams = [...new Set(words.flatMap((w) => [...trigrams(w)]))];
    add(q(`SELECT ${COLS} FROM food_fts JOIN food f ON f.id = food_fts.rowid
           WHERE food_fts MATCH ? AND f.hidden = 0 ORDER BY bm25(food_fts) LIMIT 400`, [grams.map(fts).join(' OR ')]));
  }
  return [...seen.values()].filter((h) => h.score > 0.35).sort((a, b) => b.score - a.score).slice(0, limit);
}
