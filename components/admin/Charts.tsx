'use client';

import { useRef, useState } from 'react';

/*
 * Small, dependency-free SVG charts for the team dashboard.
 * One series per chart (no dual axes), thin marks, recessive grid,
 * a hover tooltip on every mark and a table view for every chart.
 */

const W = 640;
const PAD = { top: 16, right: 12, bottom: 26, left: 40 };

function niceMax(v: number): number {
  if (v <= 0) return 1;
  const pow = 10 ** Math.floor(Math.log10(v));
  const n = v / pow;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10;
  return step * pow;
}

function Tooltip({ x, y, title, value }: { x: number; y: number; title: string; value: string }) {
  return (
    <div className="chart-tip" style={{ left: `${(x / W) * 100}%`, top: y }}>
      <span>{title}</span>
      <b>{value}</b>
    </div>
  );
}

export interface Point {
  label: string;
  value: number | null;
}

function sparseLabels(n: number): Set<number> {
  if (n <= 8) return new Set(Array.from({ length: n }, (_, i) => i));
  return new Set([0, Math.floor((n - 1) / 2), n - 1]);
}

export function ColumnChart({ data, height = 200, format = (v) => String(v), reference, referenceLabel }: {
  data: Point[];
  height?: number;
  format?: (v: number) => string;
  reference?: number;
  referenceLabel?: string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const values = data.map((d) => d.value ?? 0);
  const max = niceMax(Math.max(...values, reference ?? 0, 1));
  const innerW = W - PAD.left - PAD.right;
  const innerH = height - PAD.top - PAD.bottom;
  const slot = innerW / Math.max(data.length, 1);
  const gap = Math.min(2 + slot * 0.25, 10);
  const barW = Math.min(48, Math.max(2, slot - gap));
  const y = (v: number) => PAD.top + innerH - (v / max) * innerH;
  const labels = sparseLabels(data.length);

  return (
    <div className="chart">
      <svg viewBox={`0 0 ${W} ${height}`} role="img" onMouseLeave={() => setHover(null)}>
        {[0, 0.5, 1].map((f) => (
          <g key={f}>
            <line className="grid" x1={PAD.left} x2={W - PAD.right} y1={y(max * f)} y2={y(max * f)} />
            <text className="axis" x={PAD.left - 6} y={y(max * f) + 4} textAnchor="end">{format(max * f)}</text>
          </g>
        ))}
        {data.map((d, i) => {
          const v = d.value ?? 0;
          const x = PAD.left + i * slot + (slot - barW) / 2;
          const top = y(v);
          const h = PAD.top + innerH - top;
          const r = Math.min(4, barW / 2, h);
          const path = h <= 0 ? '' : `M${x},${PAD.top + innerH} V${top + r} Q${x},${top} ${x + r},${top} H${x + barW - r} Q${x + barW},${top} ${x + barW},${top + r} V${PAD.top + innerH} Z`;
          return (
            <g key={d.label}>
              {path && <path d={path} className={`bar-mark${hover === i ? ' on' : ''}`} />}
              <rect
                x={PAD.left + i * slot} y={PAD.top} width={slot} height={innerH}
                fill="transparent" onMouseEnter={() => setHover(i)}
              />
              {labels.has(i) && (
                <text className="axis" x={x + barW / 2} y={height - 8} textAnchor="middle">{d.label}</text>
              )}
            </g>
          );
        })}
        {reference !== undefined && (
          <g>
            <line className="ref" x1={PAD.left} x2={W - PAD.right} y1={y(reference)} y2={y(reference)} />
            {referenceLabel && (
              <text className="axis" x={W - PAD.right} y={y(reference) - 6} textAnchor="end">{referenceLabel}</text>
            )}
          </g>
        )}
      </svg>
      {hover !== null && data[hover] && (
        <Tooltip
          x={PAD.left + hover * slot + slot / 2}
          y={Math.max(0, y(data[hover].value ?? 0) - 44)}
          title={data[hover].label}
          value={format(data[hover].value ?? 0)}
        />
      )}
    </div>
  );
}

export function LineChart({ data, height = 220, max = 100, format = (v) => `${v}%` }: {
  data: Point[];
  height?: number;
  max?: number;
  format?: (v: number) => string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const ref = useRef<SVGSVGElement>(null);
  const innerW = W - PAD.left - PAD.right;
  const innerH = height - PAD.top - PAD.bottom;
  const x = (i: number) => PAD.left + (data.length <= 1 ? innerW / 2 : (i / (data.length - 1)) * innerW);
  const y = (v: number) => PAD.top + innerH - (v / max) * innerH;
  const pts = data.map((d, i) => (d.value === null ? null : [x(i), y(d.value)] as const));
  const path = pts.reduce((acc, p) => (p ? `${acc}${acc ? 'L' : 'M'}${p[0]},${p[1]} ` : acc), '');

  function onMove(e: React.MouseEvent<SVGSVGElement>) {
    const box = ref.current?.getBoundingClientRect();
    if (!box || !data.length) return;
    const px = ((e.clientX - box.left) / box.width) * W;
    const i = Math.round(((px - PAD.left) / innerW) * (data.length - 1));
    setHover(Math.max(0, Math.min(data.length - 1, i)));
  }

  return (
    <div className="chart">
      <svg ref={ref} viewBox={`0 0 ${W} ${height}`} role="img" onMouseMove={onMove} onMouseLeave={() => setHover(null)}>
        {[0, 0.25, 0.5, 0.75, 1].map((f) => (
          <g key={f}>
            <line className="grid" x1={PAD.left} x2={W - PAD.right} y1={y(max * f)} y2={y(max * f)} />
            <text className="axis" x={PAD.left - 6} y={y(max * f) + 4} textAnchor="end">{format(max * f)}</text>
          </g>
        ))}
        {data.map((d, i) => (
          <text key={d.label} className="axis" x={x(i)} y={height - 8} textAnchor="middle">{d.label}</text>
        ))}
        {hover !== null && <line className="crosshair" x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={PAD.top + innerH} />}
        <path d={path} className="line-mark" />
        {pts.map((p, i) => p && (
          <circle key={i} cx={p[0]} cy={p[1]} r={hover === i ? 5 : 4} className="dot-mark" />
        ))}
      </svg>
      {hover !== null && data[hover]?.value !== null && (
        <Tooltip x={x(hover)} y={Math.max(0, y(data[hover].value ?? 0) - 48)} title={data[hover].label} value={format(data[hover].value ?? 0)} />
      )}
    </div>
  );
}

export function Heatmap({ rows, cols, value, rowLabel, colLabel }: {
  rows: string[];
  cols: string[];
  value: (r: string, c: string) => { v: number; n: number } | null;
  rowLabel: (r: string) => string;
  colLabel: (c: string) => string;
}) {
  return (
    <div className="heatmap-wrap">
      <table className="heatmap">
        <thead>
          <tr>
            <th />
            {cols.map((c) => <th key={c} scope="col">{colLabel(c)}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r}>
              <th scope="row">{rowLabel(r)}</th>
              {cols.map((c) => {
                const cell = value(r, c);
                if (!cell) return <td key={c} className="none">·</td>;
                const strong = cell.v >= 55;
                return (
                  <td
                    key={c}
                    title={`${rowLabel(r)} · ${colLabel(c)}: ${Math.round(cell.v)}% (n=${cell.n})`}
                    style={{ background: `color-mix(in oklab, var(--accent) ${Math.round(cell.v)}%, var(--paper-2))`, color: strong ? '#fff' : 'var(--ink)' }}
                  >
                    {Math.round(cell.v)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function DataTable({ columns, rows }: {
  columns: { key: string; label: string; align?: 'right' }[];
  rows: Record<string, React.ReactNode>[];
}) {
  return (
    <div className="data-table-wrap">
      <table className="data-table">
        <thead>
          <tr>{columns.map((c) => <th key={c.key} className={c.align === 'right' ? 'r' : ''}>{c.label}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>{columns.map((c) => <td key={c.key} className={c.align === 'right' ? 'r' : ''}>{r[c.key]}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
