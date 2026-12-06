/* Small SVG line chart with hover read-out (moved out of AnalyticsExtra when the Analytics page was reworked, 2026-11-30). */
import React, { useState } from 'react';
import { fmtNum } from '../logic';

export type LineDef = { name?: string; color: string; pts: [number, number][]; dot?: boolean };
/** Line chart. Move the mouse over it: a guide line + a box show the exact value of every line at that point. */
export function Line({ lines, h = 150, xl, fx, fy = fmtNum, unit = '' }: { lines: LineDef[]; h?: number; xl?: [string, string]; fx?: (x: number) => string; fy?: (y: number) => string; unit?: string }) {
  const [hv, setHv] = useState<number | null>(null);
  const all = lines.flatMap((l) => l.pts); if (all.length < 2) return <div className="empty">Not enough points yet.</div>;
  const x0 = Math.min(...all.map((p) => p[0])), x1 = Math.max(...all.map((p) => p[0])), y1 = Math.max(1e-9, ...all.map((p) => p[1])), y0 = Math.min(0, ...all.map((p) => p[1]));
  const X = (x: number) => 8 + ((x - x0) / Math.max(1e-9, x1 - x0)) * 584, Y = (y: number) => h - 10 - ((y - y0) / Math.max(1e-9, y1 - y0)) * (h - 24);
  const near = (l: LineDef, x: number) => l.pts.reduce((b, p) => (Math.abs(p[0] - x) < Math.abs(b[0] - x) ? p : b), l.pts[0]);
  const snapX = hv == null ? null : near({ color: '', pts: all }, hv)[0];
  return <div style={{ position: 'relative' }}>
    <svg viewBox={`0 0 600 ${h}`} preserveAspectRatio="none" style={{ width: '100%', height: h, cursor: 'crosshair' }} role="img"
      onMouseMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); setHv(x0 + (((e.clientX - r.left) / r.width) * 600 - 8) / 584 * (x1 - x0)); }} onMouseLeave={() => setHv(null)}>
      {[0, 0.5, 1].map((f) => <line key={f} x1="0" x2="600" y1={Y(y0 + (y1 - y0) * f)} y2={Y(y0 + (y1 - y0) * f)} stroke="rgba(170,195,240,.12)" strokeWidth="1" vectorEffect="non-scaling-stroke" />)}
      {lines.map((l, i) => { const d = l.pts.map((p, j) => `${j ? 'L' : 'M'}${X(p[0]).toFixed(1)} ${Y(p[1]).toFixed(1)}`).join(' '); const e = l.pts[l.pts.length - 1];
        return <g key={i}><path d={d} fill="none" stroke={l.color} strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" style={{ filter: `drop-shadow(0 0 5px ${l.color})` }} />
          {l.dot !== false && <circle cx={X(e[0])} cy={Y(e[1])} r="4" fill={l.color} vectorEffect="non-scaling-stroke" />}</g>; })}
      {snapX != null && <line x1={X(snapX)} x2={X(snapX)} y1="0" y2={h} stroke="rgba(255,255,255,.35)" strokeWidth="1" vectorEffect="non-scaling-stroke" />}
    </svg>
    {snapX != null && <div className="small" style={{ position: 'absolute', top: 0, left: `${Math.min(80, Math.max(20, (X(snapX) / 600) * 100))}%`, transform: 'translateX(-50%)', background: 'rgba(14,18,32,.94)', color: '#F4F6FF', border: '1px solid rgba(170,195,240,.3)', borderRadius: 10, padding: '6px 9px', pointerEvents: 'none', whiteSpace: 'nowrap', zIndex: 5 }}>
      <div style={{ opacity: 0.7 }}>{fx ? fx(snapX) : fy(snapX)}</div>
      {lines.map((l, i) => { const p = near(l, snapX); return <div key={i} className="row" style={{ gap: 6 }}><span style={{ width: 8, height: 8, borderRadius: 3, background: l.color }} />{l.name ? `${l.name}: ` : ''}<b>{fy(p[1])}{unit}</b></div>; })}</div>}
    <div className="between small dim"><span>{xl?.[0]}</span><span>{xl?.[1]} · peak {fy(y1)}{unit}</span></div>
  </div>;
}
