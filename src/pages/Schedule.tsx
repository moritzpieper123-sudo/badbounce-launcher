import React, { useState } from 'react';
import { doUploadPack, markUploaded } from '../actions';
import { bb } from '../bridge';
import { Icon, Tick } from '../ui';
import { useApp } from '../ctx';
import { addDays, dayDiff, buildPlan, dayNumber, parseYmd, phaseLabel, ymd, kColor, KONZEPTE, postsForDay, bufferInfo, vn } from '../logic';
import { Header, Thumb } from './parts';

export default function Schedule() {
  const { snap, update, toast } = useApp();
  const [sel, setSel] = useState<string | null>(null);
  const now = new Date(snap.now);
  const [offset, setOffset] = useState(0);
  const monday = addDays(parseYmd(ymd(now)), -((now.getDay() + 6) % 7) + offset * 7);
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const start = offset > 0 ? parseYmd(ymd(now)) : monday;
  const plan = buildPlan(snap, start, dayDiff(addDays(monday, 6), start) + 1);
  const color = { uploaded: 'var(--st-ok)', ready: 'var(--st-info)', next: 'var(--st-warn)', missing: 'var(--st-bad)', overdue: 'var(--st-bad)', missed: 'var(--dim)' } as const;
  const label = { uploaded: 'Uploaded', ready: 'Ready', next: 'Next', missing: 'No video', overdue: 'Overdue', missed: 'Missed' } as const;
  const dn = dayNumber(now, snap.state.settings.day1);
  const b = bufferInfo(snap);
  // Skip a slot (Mo 2026-12-06): it disappears from the plan, so the next free slot comes first. A skipped slot can be restored.
  const skipKeys = async (keys: string[]) => {
    if (!keys.length) return;
    await update((st) => ({ ...st, settings: { ...st.settings, skipSlots: Array.from(new Set([...(st.settings.skipSlots || []), ...keys])) } }));
    toast(keys.length === 1 ? 'Slot skipped. Restore it with the small ↺ chip.' : `${keys.length} slots skipped. Restore them with the ↺ chips.`);
  };
  const unskip = async (key: string) => {
    await update((st) => ({ ...st, settings: { ...st.settings, skipSlots: (st.settings.skipSlots || []).filter((k) => k !== key) } }));
    toast('Slot restored');
  };
  const overdue = plan.filter((x) => x.state === 'overdue');
  const skippedOn = (ds: string) => (snap.state.settings.skipSlots || []).filter((k) => ymd(new Date(k)) === ds).sort().map((k) => ({ key: k, time: new Date(k).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) }));
  const skippedChips = (ds: string) => <>{skippedOn(ds).map((k) => <button key={k.key} className="v2-sl-undo" onClick={() => unskip(k.key)} title="Restore this slot">↺ {k.time} skipped</button>)}</>;
  const skippedWeek = days.flatMap((d) => skippedOn(ymd(d)).map((k) => k.key));
  const restoreWeek = async () => { await update((st) => ({ ...st, settings: { ...st.settings, skipSlots: (st.settings.skipSlots || []).filter((k) => !skippedWeek.includes(k)) } })); toast(`${skippedWeek.length} slots restored`); };
  return <>
    <Header title="Schedule" right={<>
      <span className={`v2-pill ${b.days < 1 ? 'bad' : b.days < 2 ? 'warn' : 'ok'}`} title="Videos in stock"><Icon name="film" size={12} />{b.readyCount} ready · {b.days} day{b.days === 1 ? '' : 's'}</span>
      {skippedWeek.length > 0 && <button className="btn sm" onClick={restoreWeek} title="Put every skipped slot of this week back">↺ Restore skipped ({skippedWeek.length})</button>}
      {overdue.length > 0 && <button className="btn sm" onClick={() => skipKeys(overdue.map((x) => x.when.toISOString()))} title="Skip every slot that is already overdue, so the next slot is the next free one"><Icon name="x" size={12} /> Skip overdue ({overdue.length})</button>}
      <div className="v2-seg">
        <button onClick={() => setOffset(offset - 1)} aria-label="Previous week">‹</button>
        <button className={offset === 0 ? 'on' : ''} onClick={() => setOffset(0)}>This week</button>
        <button onClick={() => setOffset(offset + 1)} aria-label="Next week">›</button>
      </div>
    </>} />

    {/* phone: week strip + one day at a time */}
    {(() => {
      const selDay = sel && days.some((d) => ymd(d) === sel) ? sel : (days.some((d) => ymd(d) === ymd(now)) ? ymd(now) : ymd(days[0]));
      const dd = parseYmd(selDay), slots = plan.filter((x) => x.date === selDay), n = dayNumber(dd, snap.state.settings.day1);
      return <div className="phone-only sched-phone">
        <div className="week-strip">
          {days.map((d) => { const ds = ymd(d), sl = plan.filter((x) => x.date === ds); return <button key={ds} className={`wday ${ds === selDay ? 'on' : ''} ${ds === ymd(now) ? 'today' : ''}`} onClick={() => setSel(ds)}>
            <span className="small">{d.toLocaleDateString('en-GB', { weekday: 'short' })}</span>
            <b>{d.getDate()}</b>
            <span className="wdots">{sl.map((x) => <i key={x.time} style={{ background: color[x.state] }} />)}</span>
          </button>; })}
        </div>
        <div className="glass card" style={{ gap: 12 }}>
          <div className="between"><b style={{ fontSize: 17 }}>{dd.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</b><span className="small dim">{n >= 1 ? `Day ${n}` : 'Before start'}</span></div>
          {n >= 1 && n <= 2 && <div className="small muted">Warm-up day: set up the profile and scroll For You for 20–30 min. No posts.</div>}
          {n >= 1 && !slots.length && n > 2 && <div className="small muted">No uploads planned.</div>}
          {n < 1 && <div className="small muted">The plan starts on {parseYmd(snap.state.settings.day1).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}.</div>}
          {slots.map((x) => <div key={x.time} className="pslot" style={{ borderLeftColor: color[x.state] }}>
            <div className="between" style={{ alignItems: 'center' }}><span className="num" style={{ fontSize: 22, fontWeight: 800 }}>{x.time}</span><span className="spill" style={{ color: color[x.state], borderColor: color[x.state] }}>{label[x.state]}</span></div>
            {x.video ? <div className="row small" style={{ gap: 8 }}><span className="dot" style={{ background: kColor(x.video.konzept) }} /><b>#{vn(x.video.num)}</b><span className="muted">K{x.video.konzept ?? '?'} {KONZEPTE[x.video.konzept ?? 0]?.name ?? ''}</span></div>
              : <div className="small muted">No video yet</div>}
            {!x.uploaded && x.state !== 'missed' && <div className="row" style={{ gap: 8 }}>
              {x.video ? <>
                <button className="btn sm" onClick={() => doUploadPack(x.video!.num, toast)}><Icon name="upload" size={13} /> Upload pack</button>
                <button className="btn sm" onClick={async () => { await update(markUploaded(snap, x.video!.num)); toast(`#${vn(x.video!.num)} marked uploaded`); }}><Tick size={11} color="currentColor" /> Done</button>
              </> : <button className="btn sm" onClick={() => { bb.runGen(1); toast('"Gen" copied'); }}><Icon name="play" size={12} /> Gen</button>}
              <button className="btn sm" onClick={() => skipKeys([x.when.toISOString()])}><Icon name="x" size={12} /> Skip</button>
            </div>}
          </div>)}
          {skippedChips(selDay)}
        </div>
      </div>;
    })()}

    <section className="hide-phone v2-sched">
      {days.map((d) => {
        const ds = ymd(d), slots = plan.filter((s) => s.date === ds), n = dayNumber(d, snap.state.settings.day1), isT = ds === ymd(now), past = ds < ymd(now);
        const posts = n >= 1 ? postsForDay(n, d) : 0, done = slots.filter((s) => s.uploaded).length;
        return <div key={ds} className={`glass v2-day-col ${isT ? 'today' : ''} ${past ? 'past' : ''}`}>
          <div className="v2-day-h">
            <div><div className="wd">{isT ? 'Today' : d.toLocaleDateString('en-GB', { weekday: 'short' })}</div><div className="dt num">{d.getDate()}</div></div>
            <div className="meta">{n >= 1 ? <span className="v2-pill">{n >= 1 && n <= 2 ? 'warm-up' : `${done}/${posts}`}</span> : <span className="v2-pill">–</span>}<small>{d.toLocaleDateString('en-GB', { month: 'short' })}{n >= 1 ? ` · D${n}` : ''}</small></div>
          </div>
          <div className="v2-day-b">
            {n >= 1 && n <= 2 && <div className="v2-slot-empty warm"><Icon name="sparkle" size={16} />Warm-up<small>profile + 20 min For You</small></div>}
            {slots.map((s) => <div key={s.time} className={`v2-sl ${s.state}`} style={{ ['--c' as string]: color[s.state] }} title={label[s.state]}>
              <div className="v2-sl-h"><b className="num">{s.time}</b><span className="v2-sl-act">{!s.uploaded && s.state !== 'missed' && <button className="v2-sl-skip" title="Skip this slot" aria-label="Skip this slot" onClick={() => skipKeys([s.when.toISOString()])}>Skip</button>}<span className="v2-sl-st"><Icon name={s.state === 'uploaded' ? 'check' : s.state === 'missing' || s.state === 'overdue' ? 'bell' : s.state === 'missed' ? 'x' : 'clock'} size={11} sw={2.8} /></span></span></div>
              {s.video ? <div className="v2-sl-v"><Thumb v={s.video} w={30} h={53} /><div><b className="num">#{vn(s.video.num)}</b><span><i className="dot" style={{ background: kColor(s.video.konzept) }} />K{s.video.konzept ?? '?'}</span></div></div>
                : <div className="v2-sl-none"><Icon name="plus" size={14} />{label[s.state]}</div>}
            </div>)}
            {skippedChips(ds)}
            {n > 2 && !slots.length && !skippedOn(ds).length && <div className="v2-slot-empty"><Icon name="calendar" size={16} />No posts</div>}
            {n < 1 && <div className="v2-slot-empty"><Icon name="calendar" size={16} />Before start</div>}
          </div>
        </div>;
      })}
    </section>
  </>;
}
