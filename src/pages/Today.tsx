import React from 'react';
import { useApp } from '../ctx';
import { dayNumber, fmtDay, phaseLabel, allTasks, ymd, fmtNum, kpis, konzeptTable, KONZEPTE } from '../logic';
import { Icon, Spark, Count } from '../ui';
import { Header, NextUpload } from './parts';
import { NowPlaying } from '../music';
import { useHomeData } from '../Ambient';
import { enterAmbient, setIdleEnabled, useIdle } from '../idle';
import { isDesktop } from '../bridge';
import { reportChips } from '../briefing';
import { Day24, AutopilotTile, GoalsCard, WeekCard, ReadyCard, FeedCard, Metric } from '../homeV2';

/** Home: numbers first, then the next 24 hours, then the details. */
export default function Today() {
  const { snap, go } = useApp();
  const d = useHomeData();
  const idle = useIdle(() => undefined);
  const now = new Date(snap.now), today = ymd(now);
  const dn = dayNumber(now, snap.state.settings.day1);
  const k = kpis(snap), kt = konzeptTable(snap);
  const due = allTasks(snap).filter((t) => t.col !== 'done' && (!t.due || t.due <= today)).length;
  const sub = dn < 1 ? `${fmtDay(now)} · warm-up not started` : `${fmtDay(now)} · Day ${dn} · ${phaseLabel(dn, now)}`;
  const chips = reportChips(snap, now);
  return <>
    <Header title="Today" sub={sub} center={<NowPlaying />} right={<>
      {due > 0 && <button className="btn v2-top-btn" onClick={() => go('board')}><Icon name="check" size={15} /> {due} due</button>}
      {isDesktop && <button className="btn v2-iconbtn" onClick={enterAmbient} title="Screen saver" aria-label="Screen saver"><Icon name="sparkle" size={16} /></button>}
      {isDesktop && <button className={`btn v2-iconbtn ${idle.enabled ? 'white' : ''}`} onClick={() => setIdleEnabled(!idle.enabled)} title={`Screen saver after 60 s idle: ${idle.enabled ? 'on' : 'off'}`} aria-label="Idle screen saver"><Icon name="moon" size={16} /></button>}
    </>} />
    <section className="glass card phone-first" aria-label="Up next"><h2>Up next</h2><NextUpload manual /></section>
    <div className="v2-grid">
      <section className="glass card v2-card s8 m8" aria-label="Report">
        <div className="v2-h"><span className="v2-ico"><Icon name="chart" size={15} /></span><h2>Report</h2><span className="sp" />
          {!k.hasData && <span className="v2-pill warn">no channel data yet</span>}</div>
        <div className="v2-report">
          <Metric icon="users" tint="info" label="Followers" foot={<>{k.followers7 != null ? <span className={k.followers7 >= 0 ? 'up' : 'down'}>{k.followers7 >= 0 ? '↑' : '↓'} {Math.abs(k.followers7)} · 7d</span> : 'goal 10,000'}</>}>
            <div className="v num"><Count value={k.followers} format={fmtNum} /></div>
            <Spark values={d.followers14} color="var(--glow)" height={30} />
          </Metric>
          <Metric icon="play" tint="warn" label="Views · 30 days" foot={k.views30 >= 100000 ? 'goal reached' : 'goal 100,000'}>
            <div className="v num"><Count value={k.hasData ? k.views30 : null} format={fmtNum} /></div>
            <Spark values={d.views14} color="var(--accent)" height={30} />
          </Metric>
          <Metric icon="film" tint="ok" label="Watched to the end" foot={k.avgWatch != null ? `avg ${k.avgWatch.toFixed(1)} s` : 'from the CSV'}>
            <div className="v num">{k.fullWatch != null ? `${k.fullWatch.toFixed(0)}%` : '–'}</div>
            <div className="v2-bar"><i style={{ width: `${Math.min(100, k.fullWatch ?? 0)}%`, ['--c' as string]: '#7FD9A8' }} /></div>
          </Metric>
          <Metric icon="star" tint="violet" label="Best concept" foot={kt[0] ? `${fmtNum(Math.round(kt[0].avgViews))} avg views` : 'needs matched posts'}>
            <div className="v txt">{kt[0] ? `K${kt[0].k} ${KONZEPTE[kt[0].k]?.name}` : '–'}</div>
          </Metric>
        </div>
        <div className="v2-chips">
          {chips.map((c) => <button key={c.id} className="v2-chip-btn" onClick={() => c.go && go(c.go)}><span className={`v2-ico ${c.tone}`}><Icon name={c.icon} size={13} /></span>{c.value}<small>{c.label}</small></button>)}
        </div>
      </section>
      <div className="s4 m4"><AutopilotTile d={d} go={go} /></div>
      <section className="glass card v2-card s12">
        <div className="v2-h"><span className="v2-ico info"><Icon name="clock" size={15} /></span><h2>Next 24 hours</h2><span className="sp" /><span className="v2-pill">{d.today.uploaded}/{d.today.total} posted today</span></div>
        <Day24 d={d} />
      </section>
      <div className="s4 m6"><GoalsCard d={d} /></div>
      <div className="s5 m6"><WeekCard d={d} /></div>
      <div className="s3 m12"><ReadyCard d={d} go={go} /></div>
      <div className="s12"><FeedCard d={d} /></div>
    </div>
  </>;
}
