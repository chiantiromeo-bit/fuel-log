// Quick text / voice logging: "200 g chicken breast and a cup of rice".
// Each piece is matched to database foods and converted with that food's official measures.
// Nothing is saved until you confirm every line.
import { useEffect, useRef, useState } from 'preact/hooks';
import { foods, type DbFood } from '../foods.ts';
import { store, uid, type Meal } from '../store.ts';
import { parseQuickLog, type Piece } from '../../shared/quicklog.ts';
import { resolveAmount } from '../../shared/portions.ts';
import type { SearchHit } from '../../shared/search.ts';
import { go, say, today, snapFromDb, SOURCE_SHORT } from '../util.ts';
import { Badge } from '../ui.tsx';
import { round } from '../../shared/nutrition.ts';
import { guessMeal } from './Add.tsx';

type Line = { piece: Piece; hits: SearchHit[]; pick: number; food: DbFood | null; grams: number | null; via: string; note?: string; include: boolean };

const SR: any = (globalThis as any).SpeechRecognition || (globalThis as any).webkitSpeechRecognition;

export function QuickView({ params }: { params: Record<string, string> }) {
  const meal = (params.meal as Meal) || guessMeal();
  const date = params.date || today();
  const [text, setText] = useState('');
  const [lines, setLines] = useState<Line[]>([]);
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [lang, setLang] = useState<'en-CA' | 'fr-CA'>('en-CA');
  const [err, setErr] = useState<string | null>(null);
  const rec = useRef<any>(null);

  async function resolveLine(piece: Piece, hits: SearchHit[], pick: number): Promise<Line> {
    const hit = hits[pick];
    if (!hit) return { piece, hits, pick, food: null, grams: null, via: '', include: false };
    const food = await foods.food(hit.id);
    const r = food ? resolveAmount(piece.amount, piece.unit, food.portions) : null;
    return { piece, hits, pick, food, grams: r ? r.grams : null, via: r?.via ?? '', note: r?.note, include: !!r };
  }

  async function parse() {
    setBusy(true);
    setErr(null);
    try {
      const pieces = parseQuickLog(text);
      if (!pieces.length) { setErr('Nothing to parse. Try "150 g chicken breast, 1 cup rice".'); return; }
      const out: Line[] = [];
      for (const p of pieces) out.push(await resolveLine(p, await foods.search(p.food, 6), 0));
      setLines(out);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function choose(i: number, pick: number) {
    const l = lines[i];
    const n = await resolveLine(l.piece, l.hits, pick);
    setLines(lines.map((x, j) => (j === i ? n : x)));
  }
  const setGrams = (i: number, g: number) => setLines(lines.map((x, j) => (j === i ? { ...x, grams: g, via: 'entered by you', include: g > 0 } : x)));

  async function confirmAll() {
    const ok = lines.filter((l) => l.include && l.food && l.grams && l.grams > 0);
    if (!ok.length) return say('Nothing selected to log.');
    const now = Date.now();
    await store.putEntries(ok.map((l, i) => ({
      id: uid(), date, meal, food: snapFromDb(l.food!), grams: l.grams!, created: now + i,
      amountText: `${l.piece.text} → ${round(l.grams!, 1)} g` + (l.via && l.via !== 'entered by you' ? ` (via ${l.via})` : ''),
    })));
    say(`Logged ${ok.length} item${ok.length > 1 ? 's' : ''}.`);
    go('/', { date });
  }

  function listen() {
    if (!SR) return setErr('Voice input is not supported in this browser. Use Chrome on Android, or type instead.');
    if (!navigator.onLine) return setErr('Voice input needs internet (Chrome sends the audio to Google to turn it into text). Typing works offline.');
    const r = new SR();
    r.lang = lang;
    r.interimResults = false;
    r.onresult = (e: any) => setText((t) => (t ? t + ', ' : '') + e.results[0][0].transcript);
    r.onerror = (e: any) => setErr(e.error === 'not-allowed' ? 'Microphone permission was denied. Allow it in Chrome: ⋮ → Settings → Site settings → Microphone.' : 'Voice input error: ' + e.error);
    r.onend = () => setListening(false);
    rec.current = r;
    setListening(true);
    r.start();
  }
  useEffect(() => () => rec.current?.abort?.(), []);

  return (
    <div class="page">
      <h1>Quick log ({meal})</h1>
      <p class="hint">Type or say what you ate. You'll check every match before anything is saved.</p>
      <textarea rows={3} value={text} placeholder="200 g chicken breast and 1 cup cooked rice, 1 large egg" onInput={(e) => setText((e.target as HTMLTextAreaElement).value)} />
      <div class="row-actions">
        <button class="primary" disabled={busy || !text.trim()} onClick={parse}>{busy ? 'Matching…' : 'Find matches'}</button>
        <button onClick={listening ? () => rec.current?.stop() : listen}>{listening ? '■ Stop' : '🎤 Speak'}</button>
        <select value={lang} onChange={(e) => setLang((e.target as HTMLSelectElement).value as any)}>
          <option value="en-CA">English</option>
          <option value="fr-CA">Français</option>
        </select>
      </div>
      {err && <p class="error">{err}</p>}

      {lines.map((l, i) => (
        <section class="card qline">
          <label class="check">
            <input type="checkbox" checked={l.include} onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, include: (e.target as HTMLInputElement).checked } : x)))} />
            <b>"{l.piece.text}"</b>
          </label>
          {l.hits.length ? (
            <select value={l.pick} onChange={(e) => choose(i, Number((e.target as HTMLSelectElement).value))}>
              {l.hits.map((h, k) => <option value={k}>{h.name_en}{h.brand ? ` (${h.brand})` : ''} · {SOURCE_SHORT[h.src] ?? h.src}</option>)}
            </select>
          ) : <p class="error">No food found for "{l.piece.food}". Try other words or search manually.</p>}
          {l.food && l.food.name_en.length > 30 && <p class="full">{l.food.name_en}</p>}
          {l.food && (
            <div class="qamt">
              <Badge badge={l.food.badge} />
              <input type="number" inputMode="decimal" value={l.grams == null ? '' : Math.round(l.grams * 10) / 10} placeholder="grams" onInput={(e) => setGrams(i, Number((e.target as HTMLInputElement).value))} /> g
              <small>{l.grams == null ? `This food has no official "${l.piece.unit ?? 'piece'}" measure, so enter grams.` : l.via ? `from ${l.via}` : ''}{l.note ? ` · ${l.note}` : ''}</small>
            </div>
          )}
        </section>
      ))}
      {lines.length > 0 && <button class="primary" onClick={confirmAll}>Confirm and log {lines.filter((l) => l.include && l.grams).length} item(s)</button>}
    </div>
  );
}
