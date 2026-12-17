/// <reference lib="webworker" />
// Runs the food database (SQLite compiled to WebAssembly) off the main thread.
// First launch: downloads data/foods.sqlite.gz once and stores it in the phone's private on-device
// storage (OPFS). After that, search works fully offline. A newer database is fetched when the
// version in data/foods-meta.json changes.
import sqlite3InitModule from '@sqlite.org/sqlite-wasm';
import { searchFoods, type Query } from '../shared/search.ts';
import { NUTRIENT_BY_ID } from '../shared/nutrients.ts';
import { barcodeVariants } from '../shared/barcode.ts';

type Msg = { id: number; method: string; args: any[] };
let db: any = null;
let ready: Promise<void> | null = null;
let storage: 'opfs' | 'memory' = 'memory';
let version = '';

const post = (m: any) => (self as any).postMessage(m);
const progress = (stage: string, done = 0, total = 0) => post({ type: 'progress', stage, done, total });

async function fetchBytes(url: string, total: number) {
  const res = await fetch(url, { cache: 'no-cache' });
  if (!res.ok || !res.body) throw new Error(`Could not download the food database (HTTP ${res.status}).`);
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    got += value.length;
    progress('download', got, total);
  }
  let bytes = new Uint8Array(got);
  let o = 0;
  for (const c of chunks) { bytes.set(c, o); o += c.length; }
  // Some servers decompress .gz on the fly; only gunzip if the gzip magic bytes are present.
  if (bytes[0] === 0x1f && bytes[1] === 0x8b) {
    progress('unpack');
    const ds = new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')));
    bytes = new Uint8Array(await ds.arrayBuffer());
  }
  return bytes;
}

// Data files live next to index.html, not next to this worker script (which sits in assets/).
let BASE = '';
const dataUrl = (f: string) => new URL('data/' + f, BASE || self.location.href).href;

const fileFor = (meta: any) => `/foods-${meta.version.replace(/[^0-9A-Za-z]/g, '')}.sqlite`;

async function update(pool: any, have: string, meta: any) {
  if (!meta || fileFor(meta) === have) return;
  const want = fileFor(meta);
  const bytes = await fetchBytes(dataUrl('foods.sqlite.gz'), meta.gzBytes ?? 0);
  progress('install');
  await pool.importDb(want, bytes);
  const next = new pool.OpfsSAHPoolDb(want);
  next.exec('PRAGMA query_only = 1; PRAGMA cache_size = -32000');
  next.selectValue('SELECT count(*) FROM source');
  const old = db;
  db = next;
  version = want;
  old.close();
  pool.unlink(have);
}

let openDone = () => {};
async function open() {
  const slow = setTimeout(() => { if (!db) progress('open'); }, 900); // only mention it when it takes a while
  openDone = () => clearTimeout(slow);
  let metaErr = '';
  const metaReq = fetch(dataUrl('foods-meta.json'), { cache: 'no-cache' })
    .then((r) => (r.ok ? r.json() : ((metaErr = `server answered ${r.status}`), null)))
    .catch(() => ((metaErr = 'offline'), null));
  const sqlite3 = await sqlite3InitModule();
  let pool: any = null;
  // Right after a reload the old page can still hold the files for a moment. Retry before falling back
  // to a memory copy, which would download the whole database again.
  for (let i = 0; i < 6 && !pool; i++) {
    try {
      pool = await sqlite3.installOpfsSAHPoolVfs({ name: 'fuel-log-foods', forceReinitIfPreviouslyFailed: true } as any);
    } catch (e) {
      if (i === 5 || !(navigator.storage as any)?.getDirectory) { console.warn('On-device storage (OPFS) unavailable, using memory only:', e); break; }
      await new Promise((r) => setTimeout(r, 400));
    }
  }
  if (pool) {
    storage = 'opfs';
    const files: string[] = pool.getFileNames();
    const have = files.find((f) => f.startsWith('/foods-'));
    if (have) {
      // Open the stored copy right away; look for a newer database in the background.
      try {
        db = new pool.OpfsSAHPoolDb(have);
        db.exec('PRAGMA query_only = 1; PRAGMA cache_size = -32000');
        db.selectValue('SELECT count(*) FROM source');
        version = have;
        progress('ready');
        metaReq.then((m) => update(pool, have, m)).catch((e) => console.warn('Food database update failed, keeping the current one:', e)).finally(() => progress('ready'));
        return;
      } catch (e) {
        console.warn('Stored food database is unreadable, downloading it again:', e);
        db?.close();
        db = null;
      }
    }
    const meta = await metaReq;
    const want = meta ? fileFor(meta) : null;
    if (!want) throw new Error(metaErr === 'offline'
      ? 'The food database has not been downloaded yet and you are offline. Connect to the internet once to set it up.'
      : `The food database could not be found on the server (${metaErr}). Was "npm run data" run before building?`);
    for (const f of files) pool.unlink(f);
    const bytes = await fetchBytes(dataUrl('foods.sqlite.gz'), meta.gzBytes ?? 0);
    progress('install');
    await pool.importDb(want, bytes);
    db = new pool.OpfsSAHPoolDb(want);
    version = want;
  } else {
    const meta = await metaReq;
    if (!meta) throw new Error('Offline and no on-device storage: the food database cannot load.');
    const bytes = await fetchBytes(dataUrl('foods.sqlite.gz'), meta.gzBytes ?? 0);
    db = new sqlite3.oo1.DB();
    const p = sqlite3.wasm.allocFromTypedArray(bytes);
    const rc = sqlite3.capi.sqlite3_deserialize(db.pointer, 'main', p, bytes.length, bytes.length,
      sqlite3.capi.SQLITE_DESERIALIZE_FREEONCLOSE | sqlite3.capi.SQLITE_DESERIALIZE_RESIZEABLE);
    if (rc) throw new Error('Could not open the food database (code ' + rc + ').');
    version = meta.version;
  }
  db.exec('PRAGMA query_only = 1; PRAGMA cache_size = -32000');
  progress('ready');
}

const q: Query = (sql, params) => db.selectObjects(sql, params);

function per100(foodId: number) {
  const out: Record<string, number> = {};
  for (const r of q('SELECT nutrient_id, amount FROM food_nutrient WHERE food_id=?', [foodId])) out[NUTRIENT_BY_ID[r.nutrient_id].key] = r.amount;
  return out;
}

const api: Record<string, (...a: any[]) => any> = {
  init() {}, // just opens the database
  status() {
    const counts = q('SELECT src, count(*) n FROM food WHERE hidden=0 GROUP BY src', []);
    return { storage, version, counts };
  },
  search(text: string, limit = 40) {
    return searchFoods(q, text, limit);
  },
  food(id: number) {
    const f = q('SELECT * FROM food WHERE id=?', [id])[0];
    if (!f) return null;
    const pairs = q(`SELECT f.id, f.name_en, f.name_fr, f.state, f.src, f.badge FROM food_pair p JOIN food f ON f.id = CASE WHEN p.raw_id=? THEN p.cooked_id ELSE p.raw_id END
                     WHERE (p.raw_id=? OR p.cooked_id=?) AND f.hidden=0 LIMIT 12`, [id, id, id]);
    const ndbs = [f.ndb, ...q(`SELECT ndb FROM food WHERE id IN (SELECT raw_id FROM food_pair WHERE cooked_id=?) AND ndb IS NOT NULL`, [id]).map((r) => r.ndb)].filter(Boolean);
    const yields = ndbs.length ? q(`SELECT * FROM cook_yield WHERE ndb IN (${ndbs.map(() => '?').join(',')})`, ndbs) : [];
    return {
      ...f,
      per100: per100(id),
      portions: q('SELECT label_en, label_fr, grams, kind FROM portion WHERE food_id=? ORDER BY kind, grams', [id]),
      refuse: q('SELECT * FROM refuse WHERE food_id=?', [id])[0] ?? null,
      pairs,
      yields,
      source: q('SELECT * FROM source WHERE id=?', [f.src])[0] ?? null,
    };
  },
  barcode(code: string) {
    const v = barcodeVariants(code);
    const r = q(`SELECT id FROM food WHERE barcode IN (${v.map(() => '?').join(',')}) LIMIT 1`, v)[0];
    return r ? r.id : null;
  },
  sources() {
    return { sources: q('SELECT * FROM source ORDER BY id', []), meta: q('SELECT * FROM meta', []) };
  },
};

self.onmessage = async (e: MessageEvent<Msg & { base?: string }>) => {
  const { id, method, args } = e.data;
  if (e.data.base) BASE = e.data.base;
  try {
    if (!ready) ready = open().finally(() => openDone());
    await ready;
    post({ id, result: await api[method](...args) });
  } catch (err) {
    if (!db) ready = null; // allow a retry (e.g. after reconnecting)
    post({ id, error: (err as Error).message ?? String(err) });
  }
};
