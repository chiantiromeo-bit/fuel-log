// Enter a food from its Nutrition Facts label: photo + on-phone OCR pre-fills the form,
// or type it. You confirm every number; the calorie check runs before saving.
import { useEffect, useState } from 'preact/hooks';
import { store, uid, type MyFood, type Meal } from '../store.ts';
import { parseLabel } from '../../shared/label.ts';
import { checkPer100g } from '../../shared/quality.ts';
import { NUTRIENTS } from '../../shared/nutrients.ts';
import { go, say, today } from '../util.ts';
import { Field } from '../ui.tsx';
import { guessMeal } from './Add.tsx';
import { round } from '../../shared/nutrition.ts';

// Rows in the order of the Canadian Nutrition Facts table (+ optional extras)
const FORM_KEYS = ['energy', 'fat', 'satfat', 'transfat', 'carbs', 'fiber', 'sugars', 'protein', 'cholesterol', 'sodium', 'potassium', 'calcium', 'iron', 'vitd', 'vitc', 'magnesium', 'zinc', 'b12', 'folate', 'vita'];
const OPTIONAL = new Set(['vitd', 'vitc', 'magnesium', 'zinc', 'b12', 'folate', 'vita']);

async function preprocess(file: File): Promise<HTMLCanvasElement> {
  const img = await createImageBitmap(file);
  const scale = Math.min(1, 1800 / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * scale);
  c.height = Math.round(img.height * scale);
  const ctx = c.getContext('2d')!;
  ctx.drawImage(img, 0, 0, c.width, c.height);
  const d = ctx.getImageData(0, 0, c.width, c.height);
  for (let i = 0; i < d.data.length; i += 4) {
    // grayscale + contrast stretch helps OCR on glossy packaging
    const g = 0.299 * d.data[i] + 0.587 * d.data[i + 1] + 0.114 * d.data[i + 2];
    const v = Math.max(0, Math.min(255, (g - 128) * 1.6 + 128));
    d.data[i] = d.data[i + 1] = d.data[i + 2] = v;
  }
  ctx.putImageData(d, 0, 0);
  return c;
}

let ocrWorker: Promise<any> | null = null;
function getOcr(onProgress: (p: number) => void) {
  if (!ocrWorker) {
    ocrWorker = import('tesseract.js').then(({ createWorker }) => {
      const base = new URL('vendor/tesseract/', location.href).href;
      return createWorker(['eng', 'fra'], 1, {
        workerPath: base + 'worker.min.js', corePath: base + 'core', langPath: base + 'lang', gzip: true, workerBlobURL: false,
        logger: (m: any) => m.status === 'recognizing text' && onProgress(m.progress),
      });
    });
    ocrWorker.catch(() => (ocrWorker = null));
  }
  return ocrWorker;
}

export function LabelView({ params }: { params: Record<string, string> }) {
  const meal = (params.meal as Meal) || guessMeal();
  const date = params.date || today();
  const isCustom = !!params.custom;
  const [name, setName] = useState('');
  const [brand, setBrand] = useState('');
  const [barcode, setBarcode] = useState(params.barcode ?? '');
  const [servingG, setServingG] = useState<string>('');
  const [servingLabel, setServingLabel] = useState('');
  const [vals, setVals] = useState<Record<string, string>>({});
  const [ocr, setOcr] = useState<{ busy: boolean; progress: number; text?: string; found?: string[]; error?: string }>({ busy: false, progress: 0 });
  const [editing, setEditing] = useState<MyFood | null>(null);
  const [more, setMore] = useState(false);

  useEffect(() => {
    if (!params.edit) return;
    store.myFood(params.edit).then((f) => {
      if (!f) return;
      setEditing(f);
      setName(f.name); setBrand(f.brand ?? ''); setBarcode(f.barcode ?? '');
      const sg = f.servingG ?? 100;
      setServingG(String(sg)); setServingLabel(f.servingLabel ?? '');
      setVals(Object.fromEntries(Object.entries(f.per100).map(([k, v]) => [k, String(round((v * sg) / 100, 3))])));
    });
  }, [params.edit]);

  async function onPhoto(file?: File) {
    if (!file) return;
    setOcr({ busy: true, progress: 0 });
    try {
      const canvas = await preprocess(file);
      const w = await getOcr((p) => setOcr((o) => ({ ...o, progress: p })));
      const { data } = await w.recognize(canvas);
      const r = parseLabel(data.text);
      setVals((v) => ({ ...v, ...Object.fromEntries(Object.entries(r.values).map(([k, x]) => [k, String(x)])) }));
      if (r.servingG) setServingG(String(r.servingG));
      if (r.servingText) setServingLabel(r.servingText.replace(/^(per|pour)\s+/i, '').slice(0, 60));
      setOcr({ busy: false, progress: 1, text: data.text, found: r.found });
    } catch (e) {
      setOcr({ busy: false, progress: 0, error: 'Could not read the photo: ' + (e as Error).message + '. You can type the values instead.' });
    }
  }

  const sg = Number(servingG);
  const perServing: Record<string, number> = {};
  for (const k of FORM_KEYS) if (vals[k] !== undefined && vals[k] !== '' && !isNaN(Number(vals[k]))) perServing[k] = Number(vals[k]);
  const per100: Record<string, number> = sg > 0 ? Object.fromEntries(Object.entries(perServing).map(([k, v]) => [k, (v * 100) / sg])) : {};
  const q = sg > 0 ? checkPer100g(per100) : null;

  async function save(andLog: boolean) {
    if (!name.trim()) return say('Give the food a name.');
    if (!(sg > 0)) return say('Enter the serving size in grams (from the top of the label).');
    if (perServing.energy == null) return say('Enter at least the calories.');
    if (q?.level === 'error' && !confirm('These numbers look wrong:\n• ' + q.reasons.join('\n• ') + '\n\nSave anyway?')) return;
    const now = Date.now();
    const f: MyFood = {
      id: editing?.id ?? uid(), kind: isCustom ? 'custom' : 'label', name: name.trim(), brand: brand.trim() || null, barcode: barcode.replace(/\D/g, '') || null,
      badge: isCustom ? 'custom' : 'label', src: isCustom ? 'my' : 'label', src_id: barcode.replace(/\D/g, '') || (editing?.src_id ?? uid().slice(0, 8)),
      per100, servingG: sg, servingLabel: servingLabel || `${sg} g`, quality: q?.reasons, created: editing?.created ?? now, updated: now,
    };
    await store.putMyFood(f);
    say('Saved to My foods.');
    if (andLog) go('/food/' + encodeURIComponent('my:' + f.id), { meal, date, grams: sg });
    else history.back();
  }

  return (
    <div class="page">
      <h1>{editing ? 'Edit food' : isCustom ? 'New custom food' : 'Enter from the label'}</h1>
      {!isCustom && !params.manual && !editing && (
        <section class="card">
          <label class="filebtn">
            📷 Take a photo of the Nutrition Facts table
            <input type="file" accept="image/*" capture="environment" onChange={(e) => onPhoto((e.target as HTMLInputElement).files?.[0])} />
          </label>
          <p class="hint">Flat, well-lit, filling the frame. Reading happens on this device; the photo is not uploaded or saved. First use downloads the reader (~17 MB, then works offline).</p>
          {ocr.busy && <p class="hint">Reading the label… {Math.round(ocr.progress * 100)}%</p>}
          {ocr.error && <p class="error">{ocr.error}</p>}
          {ocr.found && <p class="note">Read {ocr.found.length} values. <b>Check every number against the label</b>; OCR often misreads digits (e.g. 8↔3, 0↔6).</p>}
          {ocr.text && <details><summary>Text the reader saw</summary><pre class="ocr">{ocr.text}</pre></details>}
        </section>
      )}

      <section class="card form">
        <Field label="Name"><input value={name} onInput={(e) => setName((e.target as HTMLInputElement).value)} placeholder="e.g. Greek yogurt plain 2%" /></Field>
        <Field label="Brand"><input value={brand} onInput={(e) => setBrand((e.target as HTMLInputElement).value)} /></Field>
        <Field label="Barcode"><input inputMode="numeric" value={barcode} onInput={(e) => setBarcode((e.target as HTMLInputElement).value)} /></Field>
        <Field label="Serving size (grams)" hint='From the top of the table: "Per 3/4 cup (175 g)". If only mL is printed, use grams from the package or weigh it.'>
          <input inputMode="decimal" value={servingG} onInput={(e) => setServingG((e.target as HTMLInputElement).value)} />
        </Field>
        <Field label="Serving description"><input value={servingLabel} onInput={(e) => setServingLabel((e.target as HTMLInputElement).value)} placeholder="3/4 cup (175 g)" /></Field>
        <h3>Per serving, as printed {isCustom ? '' : '(leave blank if not on the label: it will show as "no data")'}</h3>
        {FORM_KEYS.filter((k) => more || !OPTIONAL.has(k) || vals[k]).map((k) => {
          const n = NUTRIENTS.find((x) => x.key === k)!;
          return (
            <div class="nin">
              <span>{n.name_en}</span>
              <input inputMode="decimal" value={vals[k] ?? ''} onInput={(e) => setVals({ ...vals, [k]: (e.target as HTMLInputElement).value })} />
              <small>{n.unit}</small>
            </div>
          );
        })}
        {!more && <button class="link" onClick={() => setMore(true)}>+ more vitamins/minerals (if printed)</button>}
        {q && q.reasons.length > 0 && (
          <div class={q.level === 'error' ? 'error' : 'note'}>
            <b>{q.level === 'error' ? 'These numbers look wrong:' : 'Check:'}</b>
            <ul>{q.reasons.map((r) => <li>{r}</li>)}</ul>
          </div>
        )}
        {q?.level === 'ok' && perServing.energy != null && <p class="ok">✓ Calories match protein, carbs and fat.</p>}
        <div class="row-actions">
          <button class="primary" onClick={() => save(true)}>Save & log</button>
          <button onClick={() => save(false)}>Save only</button>
          {editing && <button class="ghost" onClick={async () => { if (confirm('Delete this food? Logged entries keep their copy.')) { await store.deleteMyFood(editing.id); history.back(); } }}>Delete</button>}
        </div>
      </section>
    </div>
  );
}
