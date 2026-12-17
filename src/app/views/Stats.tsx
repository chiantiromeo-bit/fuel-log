import { useEffect, useRef, useState } from 'preact/hooks';
import uPlot from 'uplot';
import 'uplot/dist/uPlot.min.css';
import { store, version, type Entry, type Day, type Settings } from '../store.ts';
import { sumItems, round } from '../../shared/nutrition.ts';
import { NUTRIENT_BY_KEY } from '../../shared/nutrients.ts';
import { today, addDays, targetsFor } from '../util.ts';
import { VISIBLE, targetText } from '../ui.tsx';

export function StatsView() {
  const [range, setRange] = useState(7);
  const [key, setKey] = useState('energy');
  const [entries, setEntries] = useState<Entry[]>([]);
  const [days, setDays] = useState<Day[]>([]);
  const [settings, setSettings] = useState<Settings>({});
  const v = version.value;
  const to = today();
  const from = addDays(to, -(range - 1));
  useEffect(() => {
    store.entriesBetween(from, to).then(setEntries);
    store.daysBetween(from, to).then(setDays);
    store.settings().then(setSettings);
  }, [range, v]);

  const dates: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) dates.push(d);
  const byDate = new Map(dates.map((d) => [d, entries.filter((e) => e.date === d)]));
  const dayType = new Map(days.map((d) => [d.date, d.type ?? 'training']));
  const totals = dates.map((d) => sumItems(byDate.get(d)!.map((e) => ({ per100: e.food.per100, grams: e.grams }))));
  const logged = dates.map((d, i) => (byDate.get(d)!.length ? i : -1)).filter((i) => i >= 0);
  const n = NUTRIENT_BY_KEY[key];

  // Averages over days with at least one entry (empty days are "not logged", not 0 kcal).
  const avg = (k: string) => (logged.length ? logged.reduce((s, i) => s + totals[i][k].value, 0) / logged.length : null);
  const incomplete = (k: string) => logged.some((i) => totals[i][k].missing > 0);
  const tgt = (k: string) => targetsFor(settings, 'training')?.find((t) => t.key === k);

  // Top foods for the chosen nutrient
  const contrib = new Map<string, { name: string; amount: number; grams: number; times: number }>();
  for (const e of entries) {
    const v100 = e.food.per100[key];
    if (v100 == null) continue;
    const c = contrib.get(e.food.ref) ?? { name: e.food.name, amount: 0, grams: 0, times: 0 };
    c.amount += (v100 * e.grams) / 100;
    c.grams += e.grams;
    c.times++;
    contrib.set(e.food.ref, c);
  }
  const top = [...contrib.values()].sort((a, b) => b.amount - a.amount).slice(0, 8);
  const totalAll = [...contrib.values()].reduce((s, c) => s + c.amount, 0);

  return (
    <div class="page">
      <h1>Trends</h1>
      <div class="segs">
        {[7, 30, 90].map((r) => <button class={'seg' + (range === r ? ' on' : '')} onClick={() => setRange(r)}>{r === 7 ? 'Week' : r === 30 ? 'Month' : '3 months'}</button>)}
      </div>
      <select value={key} onChange={(e) => setKey((e.target as HTMLSelectElement).value)}>
        {VISIBLE.map((x) => <option value={x.key}>{x.name_en} ({x.unit})</option>)}
      </select>
      <Chart dates={dates} values={dates.map((_, i) => (byDate.get(dates[i])!.length && totals[i][key].missing < totals[i][key].of ? totals[i][key].value : null))}
        target={settings.profile ? dates.map((d) => targetsFor(settings, dayType.get(d) as any)?.find((t) => t.key === key)) : []} unit={n.unit} />
      {tgt(key) && <p class="hint">Dashed line: your target{tgt(key)!.max != null && tgt(key)!.min != null ? ' (low end). Dotted line: the high end' : tgt(key)!.max != null ? '. Dotted line: the upper limit' : ''}.</p>}
      <p class="hint">{logged.length} of {dates.length} days logged. Days with nothing logged are left blank, not counted as zero.</p>

      <section class="card">
        <h3>Daily averages (logged days)</h3>
        <div class="ntable">
          {VISIBLE.map((x) => {
            const a = avg(x.key);
            const t = tgt(x.key);
            return (
              <div class="nrow">
                <span class="nn">{x.name_en}</span>
                <span class="nv">{a == null ? '–' : (incomplete(x.key) ? '≥ ' : '') + round(a, x.decimals)}<small> {x.unit}</small></span>
                {settings.profile && <span class="nt">{t ? targetText(t) : ''}</span>}
              </div>
            );
          })}
        </div>
        {!settings.profile ? null : <p class="hint">Targets shown for a training day. Carbs change with the day type you pick on the Today screen.</p>}
      </section>

      <section class="card">
        <h3>Where your {n.name_en.toLowerCase()} came from</h3>
        {top.length ? top.map((c) => (
          <div class="nrow">
            <span class="nn">{c.name}</span>
            <span class="nv">{round(c.amount, n.decimals)}<small> {n.unit}</small></span>
            <span class="nt">{totalAll ? round((c.amount / totalAll) * 100) : 0}% · {c.times}×</span>
          </div>
        )) : <p class="hint">Nothing logged with {n.name_en.toLowerCase()} data in this period.</p>}
      </section>

      <section class="card">
        <h3>Day types</h3>
        <p>{(['rest', 'training', 'hard', 'meet'] as const).map((t) => `${t}: ${dates.filter((d) => (dayType.get(d) ?? 'training') === t && byDate.get(d)!.length).length}`).join(' · ')}</p>
      </section>
    </div>
  );
}

function Chart({ dates, values, target, unit }: { dates: string[]; values: (number | null)[]; target: any[]; unit: string }) {
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = el.current;
    if (!node) return;
    const xs = dates.map((d) => new Date(d + 'T12:00:00').getTime() / 1000);
    const lo = target.map((t) => t?.min ?? t?.target ?? null);
    const hi = target.map((t) => t?.max ?? null);
    const css = getComputedStyle(document.documentElement);
    const accent = css.getPropertyValue('--accent').trim() || '#1f6f5c';
    const plot = new uPlot({
      width: node.clientWidth, height: 220, legend: { show: false }, cursor: { show: true },
      scales: { x: { time: true, range: (_u, a, b) => [a - 43200, b + 43200] }, y: { range: (_u, _min, max) => [0, Math.max(1, (max ?? 0) * 1.1)] } },
      axes: [{ stroke: '#888', grid: { show: false }, space: 60, incrs: [86400, 2 * 86400, 7 * 86400, 14 * 86400, 30 * 86400],
        values: (_u, ts) => ts.map((t) => new Date(t * 1000).toLocaleDateString('en-CA', { month: 'short', day: 'numeric' })) }, { stroke: '#888', grid: { stroke: 'rgba(136,136,136,.2)', width: 1 }, ticks: { show: false }, size: 48, label: unit }],
      series: [
        {},
        { label: 'intake', stroke: accent, fill: accent + '33', paths: uPlot.paths.bars!({ size: [0.7, 40] }), points: { show: false } },
        { label: 'target (low)', stroke: '#c58a1a', dash: [4, 4], points: { show: false } },
        { label: 'limit / high', stroke: '#b3402e', dash: [2, 4], points: { show: false } },
      ],
    }, [xs, values as any, lo as any, hi as any], node);
    const ro = new ResizeObserver(() => { if (node.isConnected) plot.setSize({ width: node.clientWidth, height: 220 }); });
    ro.observe(node);
    return () => { ro.disconnect(); plot.destroy(); };
  }, [dates.join(), values.join(), JSON.stringify(target), unit]);
  return <div class="chart" ref={el} />;
}
