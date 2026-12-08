import { useEffect, useState } from 'preact/hooks';
import { foods } from '../foods.ts';
import { BADGES } from '../util.ts';
import { Badge } from '../ui.tsx';
import { SOURCES as TARGET_SOURCES } from '../../shared/targets.ts';

export function AboutView() {
  const [data, setData] = useState<{ sources: any[]; meta: { key: string; value: string }[] } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { foods.sources().then(setData).catch((e) => setErr(e.message)); }, []);
  const built = data?.meta.find((m) => m.key === 'built')?.value;

  return (
    <div class="page about">
      <h1>About Fuel Log</h1>
      <p>A personal nutrition tracker built for accuracy. Every number comes from an official database or a label you confirmed. Nothing is invented: when a source has no value, the app shows "no data" instead of 0.</p>

      <h2>Badges</h2>
      {(Object.keys(BADGES) as (keyof typeof BADGES)[]).map((b) => <p><Badge badge={b} /> {BADGES[b].title}</p>)}
      <p class="hint">When the same food is in several sources, the order is: Health Canada CNF → USDA (Foundation / SR Legacy / FNDDS) → label → Open Food Facts → your own entries.</p>

      <h2>Data sources and licenses</h2>
      {err && <p class="error">{err}</p>}
      {data?.sources.map((s) => (
        <section class="card">
          <h3>{s.name}</h3>
          <p>Version: {s.version}{s.retrieved ? ` · downloaded ${s.retrieved.slice(0, 10)}` : ''}</p>
          <p>License: {s.license_url ? <a href={s.license_url} target="_blank" rel="noopener">{s.license}</a> : s.license}</p>
          <p class="credit">{s.credit}</p>
          <p><a href={s.homepage} target="_blank" rel="noopener">{s.homepage}</a></p>
        </section>
      ))}
      {built && <p class="hint">Food database built {built.slice(0, 10)}.</p>}

      <h2>Targets</h2>
      {Object.values(TARGET_SOURCES).map((s) => <p class="credit">{s}</p>)}

      <h2>Software</h2>
      <p class="credit">SQLite (public domain), packaged as @sqlite.org/sqlite-wasm (Apache-2.0) · ZXing-C++ (Apache-2.0) via zxing-wasm and barcode-detector (MIT) · Tesseract.js and tesseract.js-core (Apache-2.0) with Tesseract language data (Apache-2.0; packaged by @tesseract.js-data, MIT) · Preact (MIT) · uPlot (MIT).</p>

      <h2>Not medical advice</h2>
      <p>Targets are starting points from Health Canada and sports-nutrition guidelines. Talk to a sports dietitian or doctor before changing how you eat. Data is provided "as is"; Open Food Facts data can contain errors.</p>
    </div>
  );
}
