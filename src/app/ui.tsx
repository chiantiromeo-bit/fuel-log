import { NUTRIENTS } from '../shared/nutrients.ts';
import { fmt, type Totals } from '../shared/nutrition.ts';
import type { Target } from '../shared/targets.ts';
import type { Badge as B } from './store.ts';
import { BADGES } from './util.ts';

export function Badge({ badge }: { badge: B }) {
  const b = BADGES[badge] ?? BADGES.custom;
  return <span class={'badge b-' + badge} title={b.title}>{b.label}</span>;
}

export const VISIBLE = NUTRIENTS.filter((n) => !n.hidden);

/** Bar against a target: green inside a range, amber below, red above an upper limit. */
export function Bar({ value, t }: { value: number; t: Target }) {
  const top = t.max ?? t.target ?? t.min ?? 1;
  const scaleMax = Math.max(top, t.target ?? 0) * 1.15;
  const pct = Math.min(100, (value / scaleMax) * 100);
  let cls = 'ok';
  if (t.kind === 'range' && t.min != null && value < t.min) cls = 'low';
  if (t.kind === 'goal' && t.target != null && value < t.target) cls = 'low';
  if (t.max != null && value > t.max) cls = 'high';
  const mark = (v?: number) => (v != null ? <i style={{ left: `${Math.min(100, (v / scaleMax) * 100)}%` }} /> : null);
  return (
    <div class={'bar ' + cls}>
      <b style={{ width: pct + '%' }} />
      {mark(t.min)}
      {mark(t.kind === 'goal' ? t.target : undefined)}
      {mark(t.max)}
    </div>
  );
}

export function targetText(t?: Target) {
  if (!t) return '';
  if (t.kind === 'range' && t.min != null && t.max != null) return `${t.min}–${t.max}`;
  if (t.target != null && t.max != null) return `${t.target} (max ${t.max})`;
  return String(t.target ?? t.min ?? '');
}

/** All tracked nutrients. "no data" when nothing is known; "≥" when some foods had no data. */
export function NutrientTable({ totals, targets, compact }: { totals: Totals; targets?: Target[] | null; compact?: boolean }) {
  const groups = compact ? [VISIBLE] : [VISIBLE.filter((n) => n.group === 'energy' || n.group === 'macro' || n.group === 'other'), VISIBLE.filter((n) => n.group === 'mineral'), VISIBLE.filter((n) => n.group === 'vitamin')];
  const names = ['Energy & macros', 'Minerals', 'Vitamins'];
  return (
    <div class="ntable">
      {groups.map((g, i) => (
        <section>
          {!compact && <h4>{names[i]}</h4>}
          {g.map((n) => {
            const a = totals[n.key];
            const t = targets?.find((x) => x.key === n.key);
            const missing = a && a.missing > 0 && a.missing < a.of;
            return (
              <div class="nrow">
                <span class="nn">{n.name_en}</span>
                <span class={'nv' + (fmt(a, n.decimals) === 'no data' ? ' nodata' : '')}>
                  {fmt(a, n.decimals)}{fmt(a, n.decimals) !== 'no data' && <small> {n.unit}</small>}
                </span>
                {targets && <span class="nt">{targetText(t)}</span>}
                {t && a && a.of > a.missing && <Bar value={a.value} t={t} />}
                {missing && <span class="nmiss" title="Some foods have no data for this nutrient, so the real total is at least this much.">{a.missing} food{a.missing > 1 ? 's' : ''} no data</span>}
              </div>
            );
          })}
        </section>
      ))}
    </div>
  );
}

export function Field({ label, children, hint }: { label: string; children: any; hint?: string }) {
  return (
    <label class="field">
      <span>{label}</span>
      {children}
      {hint && <small class="hint">{hint}</small>}
    </label>
  );
}
