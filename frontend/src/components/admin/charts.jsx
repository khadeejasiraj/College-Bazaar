// Small dependency-free chart components for the admin analytics page.
// Palette: validated reference categorical slots 1 (blue) and 2 (orange); hairline
// gridlines, ≤24px bars with 4px rounded data-ends, hover tooltips, and a table
// alternative for every chart (identity is never carried by colour alone).
import { useId, useLayoutEffect, useRef, useState } from 'react';
import { BarChart3 } from 'lucide-react';

export const SERIES_COLORS = ['#257de0', '#f47230'];
const GRID = '#e7e7e7';
const AXIS = '#c2c2c2';
const INK_2 = '#666666';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const parts = (b) => {
  const [y, m, d] = b.split('-').map(Number);
  return { y, m, d };
};
/** Axis label for a bucket start date ('YYYY-MM-DD'). */
export const bucketLabel = (b, unit) => {
  const { y, m, d } = parts(b);
  if (unit === 'month') return `${MONTHS[m - 1]} ${y}`;
  if (unit === 'week') return `w/c ${d} ${MONTHS[m - 1]}`;
  return `${d} ${MONTHS[m - 1]}`;
};
/** Longer label for tooltips and tables. */
export const bucketLongLabel = (b, unit) => {
  const { y, m, d } = parts(b);
  if (unit === 'month') return `${MONTHS[m - 1]} ${y}`;
  if (unit === 'week') return `Week commencing ${d} ${MONTHS[m - 1]} ${y}`;
  return `${d} ${MONTHS[m - 1]} ${y}`;
};

/** Round an axis maximum up to 1/2/5 × 10ⁿ with ~4 integer ticks. */
function niceScale(max) {
  if (max <= 0) return { top: 1, ticks: [0, 1] };
  const rough = max / 4;
  const pow = 10 ** Math.floor(Math.log10(rough));
  const step = Math.max(1, [1, 2, 5, 10].map((f) => f * pow).find((s) => s >= rough));
  const top = Math.ceil(max / step) * step;
  const ticks = [];
  for (let v = 0; v <= top + 1e-9; v += step) ticks.push(Math.round(v));
  return { top, ticks };
}

function useWidth() {
  const ref = useRef(null);
  const [w, setW] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    setW(el.clientWidth);
    const ro = new ResizeObserver(([e]) => setW(Math.floor(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

/** Column path with a 4px rounded top and a square base. */
const colPath = (x, y, w, h) => {
  const r = Math.min(4, w / 2, h);
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
};

export function ChartCard({ title, description, children, className = '' }) {
  return (
    <section className={`card min-w-0 p-5 ${className}`}>
      <h3 className="text-base font-semibold text-ink">{title}</h3>
      {description && <p className="mt-0.5 text-sm text-muted">{description}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

export function NoActivity({ text = 'No activity in this period.' }) {
  return (
    <div className="flex h-44 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-line text-sm text-muted">
      <BarChart3 className="h-6 w-6 text-muted/70" aria-hidden />
      {text}
    </div>
  );
}

function DataTable({ caption, columns, rows }) {
  return (
    <details className="mt-3 text-sm">
      <summary className="cursor-pointer select-none text-xs font-medium text-brand-700 hover:underline">View data</summary>
      <div className="mt-2 max-h-64 overflow-auto rounded-lg border border-line">
        <table className="w-full text-left text-xs">
          <caption className="sr-only">{caption}</caption>
          <thead className="sticky top-0 bg-gray-50 text-muted">
            <tr>{columns.map((c, i) => <th key={c} scope="col" className={`px-3 py-2 font-semibold ${i ? 'text-right' : ''}`}>{c}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((r) => (
              <tr key={r[0]}>{r.map((v, i) => <td key={i} className={`px-3 py-1.5 ${i ? 'text-right tabular-nums' : ''} text-ink`}>{v}</td>)}</tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

/** Single-series column chart over time buckets, with hover tooltip and a data table. */
export function TimeColumnChart({ title, data, unit, color = SERIES_COLORS[0], valueLabel = 'Count', height = 200 }) {
  const [ref, width] = useWidth();
  const [hover, setHover] = useState(null);
  const tipId = useId();
  const total = data.reduce((a, b) => a + b.count, 0);
  const table = <DataTable caption={`${title} by ${unit}`} columns={[unit === 'week' ? 'Week commencing' : unit === 'month' ? 'Month' : 'Day', valueLabel]} rows={data.map((d) => [bucketLongLabel(d.bucket, unit), d.count])} />;
  if (!data.length || total === 0) return (<><NoActivity />{data.length > 0 && table}</>);

  const pad = { top: 10, right: 4, bottom: 26, left: 32 };
  const plotW = Math.max(0, width - pad.left - pad.right);
  const plotH = height - pad.top - pad.bottom;
  const max = Math.max(...data.map((d) => d.count));
  const { top, ticks } = niceScale(max);
  const band = data.length ? plotW / data.length : 0;
  const barW = Math.max(2, Math.min(24, band * 0.62));
  const every = Math.max(1, Math.ceil(data.length / Math.max(1, Math.floor(plotW / 64))));
  const y = (v) => pad.top + plotH - (v / top) * plotH;
  const h = hover !== null ? data[hover] : null;

  return (
    <div>
      <div ref={ref} className="relative w-full" style={{ height }} onMouseLeave={() => setHover(null)}>
        {width > 0 && (
          <svg width={width} height={height} role="img" aria-label={`${title}: ${total} in total. Full data in the table below.`}>
            {ticks.map((t) => (
              <g key={t}>
                <line x1={pad.left} x2={width - pad.right} y1={y(t)} y2={y(t)} stroke={t === 0 ? AXIS : GRID} strokeWidth="1" shapeRendering="crispEdges" />
                <text x={pad.left - 6} y={y(t)} dy="0.32em" textAnchor="end" fontSize="11" fill={INK_2} style={{ fontVariantNumeric: 'tabular-nums' }}>{t}</text>
              </g>
            ))}
            {data.map((d, i) => {
              const cx = pad.left + band * i + band / 2;
              const bh = (d.count / top) * plotH;
              return (
                <g key={d.bucket}>
                  {hover === i && <rect x={pad.left + band * i} y={pad.top} width={band} height={plotH} fill="#17152b" opacity="0.04" />}
                  {d.count > 0 && <path d={colPath(cx - barW / 2, y(d.count), barW, bh)} fill={color} opacity={hover === null || hover === i ? 1 : 0.55} />}
                  {i % every === 0 && (
                    <text x={cx} y={height - 8} textAnchor="middle" fontSize="11" fill={INK_2}>{bucketLabel(d.bucket, unit)}</text>
                  )}
                  <rect x={pad.left + band * i} y={pad.top} width={band} height={plotH} fill="transparent"
                    onMouseEnter={() => setHover(i)} aria-hidden />
                </g>
              );
            })}
          </svg>
        )}
        {h && (
          <div id={tipId} role="tooltip" className="pointer-events-none absolute z-10 -translate-x-1/2 whitespace-nowrap rounded-lg border border-line bg-white px-2.5 py-1.5 text-xs shadow-pop"
            style={{ left: Math.min(Math.max(pad.left + band * hover + band / 2, 70), width - 70), top: 0 }}>
            <p className="font-semibold text-ink">{bucketLongLabel(h.bucket, unit)}</p>
            <p className="flex items-center gap-1.5 text-muted"><span className="h-2 w-2 rounded-sm" style={{ background: color }} aria-hidden />{valueLabel}: <b className="text-ink">{h.count}</b></p>
          </div>
        )}
      </div>
      {table}
    </div>
  );
}

/**
 * Horizontal grouped bars for ranked categories (e.g. listings vs requests per category).
 * `series` = [{ key, label }]; colours follow the fixed series order.
 */
export function RankedBars({ title, rows, series, labelKey = 'name', limit = 8, extra }) {
  const [hover, setHover] = useState(null);
  const shown = rows.slice(0, limit);
  const max = Math.max(0, ...shown.flatMap((r) => series.map((s) => r[s.key] || 0)));
  const table = (
    <DataTable caption={title} columns={['Name', ...series.map((s) => s.label), ...(extra ? [extra.label] : [])]}
      rows={rows.map((r) => [r[labelKey], ...series.map((s) => r[s.key] || 0), ...(extra ? [r[extra.key] ?? 0] : [])])} />
  );
  if (!shown.length || max === 0) return (<><NoActivity />{rows.length > 0 && table}</>);

  return (
    <div>
      {series.length > 1 && (
        <ul className="mb-3 flex flex-wrap gap-4 text-xs text-muted" aria-label="Legend">
          {series.map((s, i) => (
            <li key={s.key} className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: SERIES_COLORS[i] }} aria-hidden />{s.label}</li>
          ))}
        </ul>
      )}
      <ul className="space-y-3" aria-label={`${title}. Full data in the table below.`}>
        {shown.map((r, idx) => (
          <li key={r[labelKey]} className={`rounded-lg px-1.5 py-1 transition-colors ${hover === idx ? 'bg-gray-50' : ''}`}
            onMouseEnter={() => setHover(idx)} onMouseLeave={() => setHover(null)}>
            <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
              <span className="min-w-0 truncate text-ink" title={r[labelKey]}>{r[labelKey]}</span>
              {extra && <span className="shrink-0 text-xs text-muted">{r[extra.key] ?? 0} {extra.label.toLowerCase()}</span>}
            </div>
            <div className="space-y-[2px]">
              {series.map((s, i) => {
                const v = r[s.key] || 0;
                return (
                  <div key={s.key} className="flex items-center gap-2" title={`${r[labelKey]} — ${s.label}: ${v}`}>
                    <div className="h-3 min-w-0 flex-1">
                      {v > 0 && <div className="h-full rounded-r" style={{ width: `${(v / max) * 100}%`, minWidth: 3, background: SERIES_COLORS[i] }} />}
                    </div>
                    <span className="w-16 shrink-0 text-right text-xs tabular-nums text-muted">
                      <b className="text-ink">{v}</b>{series.length > 1 ? <span className="sr-only"> {s.label}</span> : null}
                    </span>
                  </div>
                );
              })}
            </div>
          </li>
        ))}
      </ul>
      {rows.length > limit && <p className="mt-2 text-xs text-muted">Showing the top {limit} of {rows.length}. All rows are in the data table.</p>}
      {table}
    </div>
  );
}
