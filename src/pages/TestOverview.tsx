/* Test overview (Automation > Control Room): one card per concept with its plain / job form / leopard arms,
   how many posts each already has, and a rough estimate how many videos and days the testing phase still needs. (Mo 2026-11-30) */
import React, { useMemo } from 'react';
import type { Snapshot } from '../types';
import { CID_NAME, autoOf, cidOf, scorePosts } from '../autopilot';
import { armKey, armStats, type ArmStat } from '../dayPlan';
import { fmtNum, kColor } from '../logic';

const VCOL: Record<string, string> = { testing: '#AAC3F0', keep: '#7FD9A8', winner: '#FFC63A', drop: '#FF8F7A', retest: '#B8A2FF' };
const ARM_NAME = (s: ArmStat) => (s.variant === 'job' ? 'Job form' : s.variant === 'cat' ? 'Leopard' : 'Plain');
const SLOTS = 5;   // videos per day
export const AUTOMATION_FROM = 35;   // Mo 2026-11-30: only videos made by the automation (#35 and up) count here, older ones are other versions

/** Videos made or planned but not posted yet, per arm (same counting as the day planner). */
function pendingOf(snap: Snapshot): Record<string, number> {
  const au = autoOf(snap.state), out: Record<string, number> = {};
  const add = (cid: string | null, variant?: string | null) => { if (cid) { const k = armKey(cid, (variant as 'job' | 'cat' | null) ?? null); out[k] = (out[k] || 0) + 1; } };
  for (const v of snap.videos) if (v.num >= AUTOMATION_FROM && !snap.state.uploads[String(v.num)]) add(cidOf(v), v.variant ?? null);
  const have = new Set(snap.videos.map((v) => v.num));
  for (const pl of Object.values(au.plans ?? {})) for (const i of pl.items) if (!have.has(i.num)) add(i.cid, i.variant ?? null);
  return out;
}

/** Days until every open arm has enough posts, using the planner's own test share per day (+1 day so the last posts can be judged). */
function estimate(stats: ArmStat[]) {
  const open = stats.filter((s) => s.verdict === 'testing');
  const videosLeft = open.reduce((n, s) => n + Math.max(0, s.target - s.posts), 0);   // still to be posted (made-but-unposted ones included)
  const toMake = open.reduce((n, s) => n + Math.max(0, s.target - s.committed), 0);   // still to render, nothing planned yet
  let left = toMake, days = 0;
  while (left > 0 && days < 120) { const t = left > 20 ? 4 : left > 8 ? 3 : 2; left -= Math.min(left, t); days++; }   // same steps as testShare in dayPlan.ts
  return { videosLeft, toMake, days: toMake > 0 ? days + 2 : videosLeft > 0 ? 2 : 0, armsOpen: open.length, armsAll: stats.length };
}

const MAX_DOTS = 6;   // more dots than this would not fit the card: the rest is shown as a number
const Dots = ({ s }: { s: ArmStat }) => {
  const posted = Math.max(0, s.posts - s.judged), planned = s.pending;
  return <span style={{ display: 'inline-flex', gap: 4, alignItems: 'center', minWidth: 0 }} title={`${s.judged} judged · ${posted} posted, too fresh to judge · ${planned} made or planned, not posted`}>
    {Array.from({ length: Math.min(MAX_DOTS, Math.max(s.target, s.posts + s.pending)) }, (_, i) => {
      const st = i < s.judged ? 'j' : i < s.judged + posted ? 'p' : i < s.committed ? 'q' : 'e';
      const c = VCOL.keep;
      return <span key={i} style={{ width: 11, height: 11, borderRadius: 99, boxSizing: 'border-box', flex: '0 0 auto',
        background: st === 'j' ? c : st === 'p' ? 'color-mix(in srgb,' + c + ' 45%, transparent)' : 'transparent',
        border: st === 'e' ? '1.5px solid rgba(var(--wrgb),.25)' : st === 'q' ? `1.5px dashed ${c}` : `1.5px solid ${c}` }} />;
    })}
    {s.posts + s.pending > MAX_DOTS && <span className="small dim" style={{ marginLeft: 2 }}>{s.posts + s.pending} posts</span>}
  </span>;
};

export default function TestOverview({ snap, now }: { snap: Snapshot; now: Date }) {
  const stats = useMemo(() => armStats(snap, now, pendingOf(snap), scorePosts(snap).filter((s) => s.num != null && s.num >= AUTOMATION_FROM)), [snap, now]);
  const est = useMemo(() => estimate(stats), [stats]);
  const done = est.armsAll - est.armsOpen;
  const byCid = useMemo(() => { const m = new Map<string, ArmStat[]>(); for (const s of stats) m.set(s.cid, [...(m.get(s.cid) ?? []), s]); return [...m.entries()]; }, [stats]);
  const pct = Math.round((done / Math.max(1, est.armsAll)) * 100);

  return <>
    <div className="row" style={{ gap: 18, flexWrap: 'wrap', alignItems: 'center', marginBottom: 12 }}>
      <div><div className="small dim">Testing phase</div><div style={{ fontSize: 26, fontWeight: 800 }}>{est.armsOpen === 0 ? 'Done' : `~${est.days} days`}</div></div>
      <div><div className="small dim">Test posts still to go</div><div style={{ fontSize: 26, fontWeight: 800 }}>{est.videosLeft}</div></div>
      <div><div className="small dim">Still to render</div><div style={{ fontSize: 26, fontWeight: 800 }}>{est.toMake}</div></div>
      <div style={{ flex: 1, minWidth: 180 }}>
        <div className="small dim">{done} of {est.armsAll} tests finished ({pct}%)</div>
        <div style={{ height: 8, borderRadius: 99, background: 'rgba(var(--wrgb),.1)', marginTop: 6, overflow: 'hidden' }}><div style={{ width: `${pct}%`, height: '100%', background: VCOL.keep }} /></div>
      </div>
    </div>
    <p className="small dim" style={{ marginTop: 0 }}>Only videos made by the automation (#35 and up) count. Rough estimate: plain = 3 posts per concept, each variant = 2 posts, {SLOTS} videos a day with the planner's test share, plus about 2 days so the last posts can be judged. Filled dot = judged, soft dot = posted but too fresh, dashed = made or planned, empty = still missing.</p>
    <div className="grid g-auto">
      {byCid.map(([cid, arms]) => <div key={cid} className="glass card" style={{ padding: 12, minWidth: 0, overflow: 'hidden' }}>
        <div style={{ fontWeight: 800, color: kColor(parseInt(cid.slice(1), 10)) }}>{cid} <span style={{ fontWeight: 600 }}>{CID_NAME[cid] ?? ''}</span></div>
        {arms.map((s) => <div key={s.key} className="row between" style={{ gap: 8, flexWrap: 'wrap', padding: '5px 0', borderTop: '1px solid rgba(var(--wrgb),.07)', alignItems: 'center' }} title={s.why}>
          <span className="small" style={{ minWidth: 62 }}>{ARM_NAME(s)}</span>
          <Dots s={s} />
          <span className="small dim" style={{ minWidth: 40, textAlign: 'right' }}>{s.medianViews != null ? fmtNum(Math.round(s.medianViews)) : '–'}</span>
          <span className="cr-badge" style={{ ['--bc' as string]: VCOL[s.verdict] }}>{s.verdict === 'testing' ? `${s.judged}/${s.target}` : s.verdict.toUpperCase()}{s.hot ? ' 🔥' : ''}</span>
        </div>)}
      </div>)}
    </div>
  </>;
}
