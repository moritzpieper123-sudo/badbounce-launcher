/* Home page building blocks (redesign 2026-11-30). The screen saver keeps using homeWidgets.tsx. */
import React from 'react';
import { Icon, Spark, Count, Rings } from './ui';
import { Thumb } from './pages/parts';
import { fmtNum, fmtIn, minsUntil, kColor, ymd } from './logic';
import type { HomeData } from './homeData';

const SC: Record<string, string> = { uploaded: 'var(--st-ok)', ready: 'var(--st-info)', next: 'var(--st-warn)', missing: 'var(--st-bad)', overdue: 'var(--st-bad)', missed: 'rgba(255,255,255,.4)' };
const SL: Record<string, string> = { uploaded: 'Posted', ready: 'Ready', next: 'Next', missing: 'No video', overdue: 'Overdue', missed: 'Missed' };

/** The next 24 hours as equal cards in time order. A thin bar on top shows how far the day has run. */
export function Day24({ d }: { d: HomeData }) {
  const now = d.now.getTime();
  const items = d.slots.filter((s) => s.when.getTime() >= now - 3 * 3600e3 && s.when.getTime() <= now + 24 * 3600e3);
  const firstNext = items.find((s) => s.state === 'next' || s.state === 'ready' || s.state === 'missing') ?? null;
  if (!items.length) return <div className="v2-empty"><Icon name="calendar" size={22} />No slots in the next 24 hours</div>;
  return <div className="v2-day" aria-label="Next 24 hours">
    {items.map((s) => {
      const isNext = firstNext === s, mins = minsUntil(s.when, d.now);
      const day = ymd(s.when) === ymd(d.now) ? 'Today' : s.when.toLocaleDateString('en-GB', { weekday: 'short' });
      return <div key={s.when.toISOString()} className={`v2-slot ${s.state} ${isNext ? 'next' : ''}`} style={{ ['--c' as string]: SC[s.state] ?? 'var(--st-info)' }} title={SL[s.state]}>
        <span className="st"><Icon name={s.state === 'uploaded' ? 'check' : s.state === 'missing' || s.state === 'overdue' ? 'bell' : s.state === 'missed' ? 'x' : 'clock'} size={12} color="currentColor" sw={2.6} /></span>
        <span className="d">{day}</span>
        <span className="t">{s.time}</span>
        <span className="w">{s.num != null ? <><b className="num">#{s.num}</b><span>{s.auto ? 'auto' : ''}</span></> : <span>{SL[s.state]}</span>}</span>
        {isNext && <span className="v2-pill warn" style={{ alignSelf: 'flex-start' }}>{fmtIn(mins).replace(/^in /, '')}</span>}
      </div>;
    })}
  </div>;
}

export function AutopilotTile({ d, go }: { d: HomeData; go: (p: string) => void }) {
  const bad = d.problems.length > 0, state = bad ? 'bad' : d.rendering ? 'busy' : d.enabled ? 'on' : '';
  return <div className="glass card v2-card v2-ap">
    <div className="v2-h"><span className="v2-ico ok"><Icon name="radar" size={16} /></span><h2>Autopilot</h2><span className="sp" />{d.autoApprove && <span className="v2-pill ok"><Icon name="check" size={11} sw={3} />auto-approve</span>}</div>
    <div className="v2-ap-main">
      <span className={`v2-orb ${state}`}><Icon name={bad ? 'bell' : d.rendering ? 'film' : 'radar'} size={26} /></span>
      <div style={{ minWidth: 0 }}>
        <div className="v2-big" style={{ fontSize: 24 }}>{d.rendering ?? (bad ? `${d.problems.length} alert${d.problems.length > 1 ? 's' : ''}` : d.enabled ? 'Ready' : 'Off')}</div>
        <div className="v2-note" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{bad ? d.problems[0].title : d.paused ? `Paused: ${d.paused}` : d.rendering ? 'rendering now' : d.queued ? `${d.queued} queued` : 'idle'}</div>
      </div>
    </div>
    <div className="v2-ap-stats">
      <div title="To review"><b>{d.pending}</b><small>review</small></div>
      <div title="Approved and ready"><b>{d.approved}</b><small>approved</small></div>
      <div title="Rendering queue"><b>{d.queued}</b><small>queued</small></div>
    </div>
    <button className="btn tint sm" style={{ alignSelf: 'flex-start' }} onClick={() => go('control')}>Control Room <Icon name="external" size={12} /></button>
  </div>;
}

export function GoalsCard({ d }: { d: HomeData }) {
  const f = d.k.followers ?? 0, v = d.k.hasData ? d.k.views30 : 0;
  const rows: [string, string, number, string][] = [
    ['Followers', `${fmtNum(f)} / 10K`, f / 10000, 'var(--muted)'],
    ['Views · 30 days', `${fmtNum(v)} / 100K`, v / 100000, 'var(--accent)'],
    ['Posted today', `${d.today.uploaded} / ${d.today.total}`, d.today.total ? d.today.uploaded / d.today.total : 0, '#7FD9A8'],
  ];
  return <div className="glass card v2-card">
    <div className="v2-h"><span className="v2-ico warn"><Icon name="target" size={16} /></span><h2>Goals</h2></div>
    <div className="row" style={{ gap: 18, alignItems: 'center' }}>
      <Rings size={116} rings={rows.map((r) => ({ frac: r[2], color: r[3] }))} />
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 10, minWidth: 0 }}>
        {rows.map((r) => <div key={r[0]} className="v2-goal"><div className="row-h"><span>{r[0]}</span><b>{r[1]}</b></div><div className="v2-bar"><i style={{ width: `${Math.min(100, r[2] * 100)}%`, ['--c' as string]: r[3] }} /></div></div>)}
      </div>
    </div>
    <div className="v2-chips">
      <span className="v2-pill info" title="Estimated date for 10,000 followers"><Icon name="calendar" size={12} />{d.followerEta.replace(/ \(.*\)/, '').replace('about ', '')}</span>
      {d.perDay != null && <span className="v2-pill" title="Followers per day"><Icon name="trend" size={12} />{d.perDay >= 0 ? '+' : ''}{d.perDay.toFixed(1)}/day</span>}
      {d.income && <span className="v2-pill" title="Estimated Creator Rewards, 30 days"><Icon name="coin" size={12} />{Math.round(d.income[0])}–{Math.round(d.income[1])} €</span>}
    </div>
  </div>;
}

/** This week: one column per day with the value on top, a total and the change against the day before. */
export function WeekCard({ d }: { d: HomeData }) {
  const max = Math.max(1, ...d.week.map((w) => w.v)), total = d.week.reduce((s, w) => s + w.v, 0);
  const best = d.week.reduce((b, w) => (w.v > b.v ? w : b), d.week[0]);
  return <div className="glass card v2-card">
    <div className="v2-h"><span className="v2-ico info"><Icon name={d.weekViews ? 'play' : 'upload'} size={15} /></span><h2>This week</h2><span className="sp" /><span className="v2-pill">{d.weekViews ? 'views' : 'posts'}</span></div>
    <div className="v2-week-sum"><span className="v2-big"><Count value={total} format={fmtNum} /></span>{best && best.v > 0 && <span className="v2-note">best day {best.today ? 'today' : best.label} · {fmtNum(best.v)}</span>}</div>
    <div className="v2-week">{d.week.map((w, i) => <div key={i} className={w.today ? 'on' : ''}>
      <b>{w.v ? fmtNum(w.v) : ''}</b>
      <div className="col"><i style={{ height: `${Math.max(w.v ? 6 : 0, (w.v / max) * 100)}%`, animationDelay: `${i * 60}ms` }} /></div>
      <small>{w.label}</small></div>)}</div>
  </div>;
}

export function ReadyCard({ d, go }: { d: HomeData; go: (p: string) => void }) {
  return <div className="glass card v2-card">
    <div className="v2-h"><span className="v2-ico ok"><Icon name="film" size={15} /></span><h2>Ready to post</h2><span className="sp" /><span className="v2-pill">{d.queue.length}</span></div>
    {d.queue.length ? <div className="v2-thumbs">{d.queue.map((q) => <div key={q.v.num}><Thumb v={q.v} w={58} h={103} /><b>{q.day} {q.time}</b><small>#{q.v.num}</small></div>)}</div>
      : <div className="v2-empty"><Icon name="film" size={22} />Nothing ready yet</div>}
    <button className="btn tint sm" style={{ alignSelf: 'flex-start' }} onClick={() => go('upload')}>Upload page <Icon name="external" size={12} /></button>
  </div>;
}

export function FeedCard({ d }: { d: HomeData }) {
  const col: Record<string, string> = { plan: 'var(--st-info)', render: 'var(--st-warn)', upload: 'var(--st-ok)', info: 'var(--dim)', warn: 'var(--st-bad)' };
  return <div className="glass card v2-card">
    <div className="v2-h"><span className="v2-ico violet"><Icon name="bolt" size={15} /></span><h2>Autopilot log</h2></div>
    {d.log.length ? <div className="v2-feed">{d.log.map((l, i) => <div key={i}><i style={{ background: col[l.kind] ?? 'var(--st-info)' }} /><time>{new Date(l.t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</time><span>{l.text}</span></div>)}</div>
      : <div className="v2-empty"><Icon name="radar" size={22} />No actions yet</div>}
  </div>;
}

export function Metric({ icon, tint, label, children, foot }: { icon: string; tint: string; label: string; children: React.ReactNode; foot?: React.ReactNode }) {
  return <div className="v2-metric"><div className="top-row"><span className={`v2-ico ${tint}`}><Icon name={icon} size={14} /></span>{label}</div>{children}<div className="foot">{foot}</div></div>;
}
export { Spark, kColor };
