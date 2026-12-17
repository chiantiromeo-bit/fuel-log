import { useEffect, useState } from 'preact/hooks';
import { store, version, type Settings } from '../store.ts';
import { foods } from '../foods.ts';
import { eer, type Profile, type DayType, type Target } from '../../shared/targets.ts';
import { NUTRIENT_BY_KEY } from '../../shared/nutrients.ts';
import { go, say, download, today, targetsFor } from '../util.ts';
import { Field, targetText } from '../ui.tsx';
import { entriesCsv, dailyCsv } from '../csv.ts';

const ACTIVITY: { v: Profile['activity']; label: string }[] = [
  { v: 'inactive', label: 'Inactive (PAL 1.0–1.56)' },
  { v: 'low', label: 'Low active (PAL 1.56–1.73)' },
  { v: 'active', label: 'Active (PAL 1.73–1.92)' },
  { v: 'very', label: 'Very active (PAL 1.92–2.5)' },
];

export function SettingsView() {
  const [s, setS] = useState<Settings>({});
  const [p, setP] = useState<Partial<Profile>>({ sex: 'male', activity: 'active' });
  const [day, setDay] = useState<DayType>('training');
  const [db, setDb] = useState<{ storage: string; version: string; counts: { src: string; n: number }[] } | null>(null);
  const [quota, setQuota] = useState<string>('');
  const v = version.value;
  useEffect(() => {
    store.settings().then((x) => { setS(x); if (x.profile) setP(x.profile); });
    foods.status().then(setDb).catch(() => {});
    navigator.storage?.estimate?.().then((e) => setQuota(`${((e.usage ?? 0) / 1e6).toFixed(0)} MB used of ${((e.quota ?? 0) / 1e9).toFixed(1)} GB available`));
  }, [v]);

  const valid = p.age && p.age >= 9 && p.age <= 18 && p.heightCm && p.heightCm > 100 && p.weightKg && p.weightKg > 25 && p.sex && p.activity;
  async function saveProfile() {
    if (!valid) return say('Fill in age (14–18), height (cm) and weight (kg).');
    await store.putSettings({ ...s, profile: p as Profile });
    say('Profile saved. Targets updated.');
  }
  const targets = targetsFor(s, day);

  async function override(t: Target) {
    const cur = s.overrides?.[t.key];
    const val = prompt(`Your own daily target for ${NUTRIENT_BY_KEY[t.key].name_en} (${t.unit}). Leave empty to go back to the default (${targetText(t)}).`, cur?.target != null ? String(cur.target) : '');
    if (val === null) return;
    const o = { ...(s.overrides ?? {}) };
    if (val.trim() === '') delete o[t.key];
    else {
      const n = Number(val);
      if (!(n > 0)) return say('Enter a number.');
      o[t.key] = { kind: 'goal', target: n, min: undefined, max: t.max };
    }
    await store.putSettings({ ...s, overrides: o });
  }

  async function exportCsv(kind: 'entries' | 'daily') {
    const entries = await store.allEntries();
    if (!entries.length) return say('Nothing logged yet.');
    if (kind === 'entries') download(`fuel-log-entries-${today()}.csv`, entriesCsv(entries));
    else download(`fuel-log-daily-${today()}.csv`, dailyCsv(entries, await store.daysBetween('0000', '9999')));
  }
  async function backup() {
    download(`fuel-log-backup-${today()}.json`, JSON.stringify(await store.exportAll()), 'application/json');
    say('Backup downloaded. Keep it somewhere safe (e.g. Google Drive).');
  }
  async function restore(file?: File) {
    if (!file) return;
    try {
      await store.importAll(JSON.parse(await file.text()));
      say('Backup restored (merged with what is already here).');
    } catch (e) {
      say('Could not restore: ' + (e as Error).message);
    }
  }

  return (
    <div class="page">
      <h1>Me</h1>
      <section class="card form">
        <h2>Profile</h2>
        <p class="hint">Used only to compute your starting targets. Stored on this device only.</p>
        <Field label="Age (years)"><input type="number" inputMode="numeric" value={p.age ?? ''} onInput={(e) => setP({ ...p, age: Number((e.target as HTMLInputElement).value) })} /></Field>
        <Field label="Sex (for the Health Canada equations)">
          <select value={p.sex} onChange={(e) => setP({ ...p, sex: (e.target as HTMLSelectElement).value as any })}><option value="male">Male</option><option value="female">Female</option></select>
        </Field>
        <Field label="Height (cm)"><input type="number" inputMode="decimal" value={p.heightCm ?? ''} onInput={(e) => setP({ ...p, heightCm: Number((e.target as HTMLInputElement).value) })} /></Field>
        <Field label="Weight (kg)"><input type="number" inputMode="decimal" value={p.weightKg ?? ''} onInput={(e) => setP({ ...p, weightKg: Number((e.target as HTMLInputElement).value) })} /></Field>
        <Field label="Usual activity level" hint="Most athletes who train 5–6 days a week are 'Active' or 'Very active'. Health Canada's physical activity level (PAL) categories for ages 14–18.">
          <select value={p.activity} onChange={(e) => setP({ ...p, activity: (e.target as HTMLSelectElement).value as any })}>
            {ACTIVITY.map((a) => <option value={a.v}>{a.label}</option>)}
          </select>
        </Field>
        <button class="primary" onClick={saveProfile}>Save profile</button>
      </section>

      {targets && (
        <section class="card">
          <h2>Daily targets</h2>
          <p class="note">Starting points, not medical advice. Review them with a sports dietitian or your doctor, especially while you're growing. Under-eating for your training (low energy availability) can hurt performance, bones and health, so this app never sets a calorie deficit.</p>
          <div class="segs">
            {(['rest', 'training', 'hard', 'meet'] as DayType[]).map((d) => <button class={'seg' + (day === d ? ' on' : '')} onClick={() => setDay(d)}>{d}</button>)}
          </div>
          {s.profile && <p class="hint">Estimated energy requirement: {Math.round(eer(s.profile))} kcal/day (shown as ±10%: equations aren't validated for athletes. If your weight trends down when you don't want it to, eat more).</p>}
          {targets.map((t) => (
            <details class="target">
              <summary>
                <span>{NUTRIENT_BY_KEY[t.key].name_en}</span>
                <b>{targetText(t)} {t.unit}</b>
              </summary>
              <p class="hint">{t.source}</p>
              <button class="link" onClick={() => override(t)}>Set my own target</button>
            </details>
          ))}
        </section>
      )}

      <section class="card">
        <h2>Your data</h2>
        <p class="hint">Everything you log stays on this device (browser storage). Clearing Chrome's site data for this app deletes it, so download a backup now and then.</p>
        <div class="col">
          <button onClick={() => exportCsv('entries')}>Export all entries (CSV)</button>
          <button onClick={() => exportCsv('daily')}>Export daily totals (CSV)</button>
          <button onClick={backup}>Download full backup (JSON)</button>
          <label class="filebtn">Restore a backup<input type="file" accept="application/json,.json" onChange={(e) => restore((e.target as HTMLInputElement).files?.[0])} /></label>
        </div>
        {quota && <p class="hint">{quota}</p>}
      </section>

      <section class="card">
        <h2>Food database</h2>
        {db ? (
          <p class="hint">
            {db.counts.map((c) => `${c.src}: ${c.n.toLocaleString()}`).join(' · ')}<br />
            Stored {db.storage === 'opfs' ? 'on this device (works offline)' : 'in memory only (re-downloads each time: your browser blocked on-device storage)'}.
          </p>
        ) : <p class="hint">Loading…</p>}
        <button onClick={() => go('/about')}>About, sources & licenses</button>
      </section>
    </div>
  );
}
