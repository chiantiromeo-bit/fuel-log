// Barcode scanning with the phone camera. Uses Chrome's built-in BarcodeDetector when available,
// and the open-source ZXing-C++ engine (WebAssembly, bundled in the app) otherwise.
// Lookup order: your own foods → the on-phone database (Canada subset of Open Food Facts) →
// the live Open Food Facts API (if online) → offer to photograph the label.
import { useEffect, useRef, useState } from 'preact/hooks';
import { BarcodeDetector as ZXingDetector, prepareZXingModule } from 'barcode-detector/ponyfill';
import wasmUrl from 'zxing-wasm/reader/zxing_reader.wasm?url';
import { foods } from '../foods.ts';
import { store, uid, type Meal, type MyFood } from '../store.ts';
import { validCheckDigit, barcodeVariants } from '../../shared/barcode.ts';
import { checkPer100g } from '../../shared/quality.ts';
import { go, say, today } from '../util.ts';
import { guessMeal } from './Add.tsx';

prepareZXingModule({ overrides: { locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? wasmUrl : prefix + path) } });
const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e'];

async function makeDetector() {
  const Native = (globalThis as any).BarcodeDetector;
  if (Native) {
    try {
      const supported: string[] = await Native.getSupportedFormats();
      if (FORMATS.some((f) => supported.includes(f))) return new Native({ formats: FORMATS.filter((f) => supported.includes(f)) });
    } catch { /* fall back */ }
  }
  return new ZXingDetector({ formats: FORMATS as any });
}

export function ScanView({ params }: { params: Record<string, string> }) {
  const meal = (params.meal as Meal) || guessMeal();
  const date = params.date || today();
  const video = useRef<HTMLVideoElement>(null);
  const [status, setStatus] = useState('Starting camera…');
  const [err, setErr] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [manual, setManual] = useState('');
  const stop = useRef<() => void>(() => {});

  useEffect(() => {
    let stream: MediaStream | null = null;
    let alive = true;
    let last = '', hits = 0;
    (async () => {
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
        setErr('The camera only works over HTTPS (or on localhost). Open the app from its https:// address, or type the barcode below.');
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
      } catch (e) {
        const n = (e as DOMException).name;
        setErr(n === 'NotAllowedError'
          ? 'Camera permission was denied. In Chrome: tap the lock/tune icon next to the address (or ⋮ → Settings → Site settings → Camera) and allow the camera for this site, then reload. You can also type the barcode below.'
          : n === 'NotFoundError' ? 'No camera found on this device. Type the barcode below.'
          : n === 'NotReadableError' ? 'The camera is being used by another app. Close it and try again.'
          : 'Could not start the camera: ' + n);
        return;
      }
      if (!alive || !video.current) return;
      video.current.srcObject = stream;
      await video.current.play().catch(() => {});
      const detector = await makeDetector();
      setStatus('Point the camera at the barcode');
      const tick = async () => {
        if (!alive || !video.current) return;
        try {
          const found = await detector.detect(video.current);
          const c = found.find((b: any) => validCheckDigit(b.rawValue))?.rawValue;
          // Accept only when the same valid code is read in 2 frames in a row (avoids misreads).
          if (c) { hits = c === last ? hits + 1 : 1; last = c; }
          if (c && hits >= 2) { alive = false; stopAll(); setCode(c); return; }
        } catch { /* frame not ready */ }
        setTimeout(tick, 120);
      };
      tick();
    })();
    const stopAll = () => stream?.getTracks().forEach((t) => t.stop());
    stop.current = stopAll;
    return () => { alive = false; stopAll(); };
  }, []);

  useEffect(() => { if (code) lookup(code); }, [code]);

  async function lookup(c: string) {
    setStatus(`Found ${c}. Looking it up…`);
    const variants = barcodeVariants(c);
    const mine = await store.myFoodByBarcode(variants);
    if (mine) return go('/food/' + encodeURIComponent('my:' + mine.id), { meal, date });
    try {
      const id = await foods.barcode(c);
      if (id) return go('/food/' + encodeURIComponent('db:' + id), { meal, date });
    } catch (e) { setErr((e as Error).message); }
    if (!navigator.onLine) {
      setStatus(`${c} is not in the database on this device, and you're offline.`);
      return;
    }
    try {
      const f = await fetchOpenFoodFacts(c);
      if (f) {
        await store.putMyFood(f);
        say('Found on Open Food Facts (community data). Check it against the package.');
        return go('/food/' + encodeURIComponent('my:' + f.id), { meal, date });
      }
      setStatus(`${c} was not found (or its data failed the quality checks).`);
    } catch (e) {
      setStatus(`Could not reach Open Food Facts: ${(e as Error).message}`);
    }
  }

  return (
    <div class="page">
      <h1>Scan a barcode</h1>
      {!err && !code && <div class="scanbox"><video ref={video} playsInline muted /><div class="aim" /></div>}
      {err && <p class="error">{err}</p>}
      {!(err && status === 'Starting camera…') && <p class="hint">{status}</p>}
      {code && (
        <div class="card">
          <p>Barcode <b>{code}</b></p>
          <button class="primary" onClick={() => go('/label', { barcode: code, meal, date })}>📷 Photograph the Nutrition Facts label</button>
          <button onClick={() => go('/label', { barcode: code, meal, date, manual: 1 })}>Type the label values</button>
          <button class="ghost" onClick={() => location.reload()}>Scan another</button>
        </div>
      )}
      <form class="row-actions lookup" onSubmit={(e) => { e.preventDefault(); const c = manual.replace(/\D/g, ''); if (!validCheckDigit(c)) return say('That barcode number is not valid (check digit). Check the digits.'); stop.current(); setCode(c); }}>
        <input inputMode="numeric" placeholder="Type the barcode" value={manual} onInput={(e) => setManual((e.target as HTMLInputElement).value)} />
        <button type="submit">Look up</button>
      </form>
    </div>
  );
}

/** Live Open Food Facts lookup. Returns a "community" food only if it passes the plausibility checks. */
async function fetchOpenFoodFacts(code: string): Promise<MyFood | null> {
  const fields = 'code,product_name,product_name_en,product_name_fr,brands,nutriments,serving_size,serving_quantity,countries_tags';
  for (const c of barcodeVariants(code)) {
    const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${c}?fields=${fields}`);
    if (r.status === 404) continue;
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const j = await r.json();
    if (j.status !== 1 || !j.product) continue;
    const p = j.product, n = p.nutriments ?? {};
    const map: [string, string, number][] = [
      ['energy-kcal_100g', 'energy', 1], ['proteins_100g', 'protein', 1], ['carbohydrates_100g', 'carbs', 1], ['fat_100g', 'fat', 1],
      ['fiber_100g', 'fiber', 1], ['sugars_100g', 'sugars', 1], ['saturated-fat_100g', 'satfat', 1], ['trans-fat_100g', 'transfat', 1],
      ['cholesterol_100g', 'cholesterol', 1000], ['sodium_100g', 'sodium', 1000], ['potassium_100g', 'potassium', 1000],
      ['calcium_100g', 'calcium', 1000], ['iron_100g', 'iron', 1000], ['vitamin-d_100g', 'vitd', 1e6], ['vitamin-c_100g', 'vitc', 1000],
    ];
    const per100: Record<string, number> = {};
    for (const [f, k, m] of map) if (typeof n[f] === 'number') per100[k] = n[f] * m;
    if (per100.energy == null || per100.protein == null) return null;
    const q = checkPer100g(per100);
    if (q.level === 'error') return null;
    const now = Date.now();
    return {
      id: uid(), kind: 'community', name: p.product_name_en || p.product_name || p.product_name_fr || c, brand: p.brands || null, barcode: c,
      badge: 'community', src: 'off', src_id: c, per100, servingG: typeof p.serving_quantity === 'number' ? p.serving_quantity : null,
      servingLabel: p.serving_size || null, quality: q.reasons, created: now, updated: now,
    };
  }
  return null;
}
