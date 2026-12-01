import gsap from 'gsap';
import React, { useRef, useEffect, useState } from 'react';
import { useApp } from '../ctx';
import { addDays, automationStart, cleanDays, consistency, etaText, fmtNum, isAutomationVideo, konzeptTable, kpis, matchPosts, MILESTONES, rewardsEstimate, slotTable, ymd, KONZEPTE, parseYmd, type CsvResult } from '../logic';
import { Header } from './parts';
import { Icon, Rings, Count } from '../ui';
import { bb, isDesktop } from '../bridge';
import { importCsvTexts } from '../csvImport';
import { TikTokLogo } from '../logos';
import { Line } from './AnalyticsCharts';

const eur = (x: number) => (x >= 100 ? `€${Math.round(x / 10) * 10}` : `€${x.toFixed(x < 10 ? 2 : 0)}`);
const fd = (d: Date) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const median = (a: number[]) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

/* Analysis: facts read from the data, one line each (value first, a few words after). */
interface Insight { icon: string; tone: 'ok' | 'warn' | 'bad' | 'info'; head: string; text: string }
function insights(snap: ReturnType<typeof useApp>['snap'], now: Date): Insight[] {
  const out: Insight[] = [], k = kpis(snap), kt = konzeptTable(snap), sl = slotTable(snap), m = matchPosts(snap).filter((x) => (x.post.views || 0) > 0);
  const days = cleanDays(snap.state.stats.days);
  const all = m.map((x) => x.post.views || 0), avg = all.length ? all.reduce((s, v) => s + v, 0) / all.length : 0;
  if (k.viewsPrev7 >= 100) { const ch = ((k.views7 - k.viewsPrev7) / k.viewsPrev7) * 100; out.push({ icon: ch >= 0 ? 'trend' : 'bell', tone: ch >= 0 ? 'ok' : 'bad', head: `${ch >= 0 ? '+' : ''}${ch.toFixed(0)}%`, text: 'views vs previous week' }); }
  if (kt.length > 1 && avg > 0) { const b = kt[0]; out.push({ icon: 'star', tone: 'ok', head: `K${b.k} ${KONZEPTE[b.k]?.name ?? ''}`, text: `${(b.avgViews / avg).toFixed(1)}x the average video` }); const w = kt[kt.length - 1]; if (w.k !== b.k && w.posts >= 2) out.push({ icon: 'target', tone: 'warn', head: `K${w.k} ${KONZEPTE[w.k]?.name ?? ''}`, text: `weakest, ${(w.avgViews / avg).toFixed(1)}x average` }); }
  const bs = [...sl].filter((s) => s.posts >= 2).sort((a, b) => b.avg - a.avg)[0];
  if (bs) out.push({ icon: 'clock', tone: 'info', head: bs.slot, text: `best slot, ${fmtNum(Math.round(bs.avg))} avg views` });
  const auto = m.filter((x) => x.num != null && isAutomationVideo(x.num)), man = m.filter((x) => x.num != null && !isAutomationVideo(x.num));
  if (auto.length >= 3 && man.length >= 3) { const a = median(auto.map((x) => x.post.views!)), b = median(man.map((x) => x.post.views!)); out.push({ icon: 'bolt', tone: a >= b ? 'ok' : 'warn', head: `${a >= b ? '+' : ''}${b ? Math.round(((a - b) / b) * 100) : 0}%`, text: `automation median ${fmtNum(Math.round(a))} vs manual ${fmtNum(Math.round(b))}` }); }
  const recent = days.filter((d) => d.views != null && d.date >= ymd(addDays(now, -29)));
  if (recent.length >= 7) { const med = median(recent.map((d) => d.views!)), top = recent.reduce((b, d) => ((d.views || 0) > (b.views || 0) ? d : b), recent[0]); if (med > 0 && (top.views || 0) > med * 3) out.push({ icon: 'sparkle', tone: 'ok', head: fmtNum(top.views || 0), text: `spike on ${fd(parseYmd(top.date))}, ${((top.views || 0) / med).toFixed(1)}x a normal day` }); }
  if (k.followersPer1k != null) out.push({ icon: 'users', tone: k.followersPer1k >= 2 ? 'ok' : k.followersPer1k >= 1 ? 'info' : 'warn', head: k.followersPer1k.toFixed(1), text: 'new followers per 1K views' });
  if (k.fullWatch != null) out.push({ icon: 'film', tone: k.fullWatch >= 25 ? 'ok' : 'warn', head: `${k.fullWatch.toFixed(0)}%`, text: `watch to the end${k.avgWatch != null ? `, avg ${k.avgWatch.toFixed(0)} s` : ''}` });
  return out.slice(0, 7);
}

export default function Analytics() {
  const { snap, update, toast } = useApp();
  const [range, setRange] = useState(30);
  const [over, setOver] = useState(false);
  const [last, setLast] = useState<CsvResult[] | null>(null);
  const now = new Date(snap.now);
  const k = kpis(snap), cons0 = consistency(snap, 56), rw = rewardsEstimate(snap);
  const firstOn = cons0.days.findIndex((d) => d.planned >= 0), cons = { ...cons0, days: firstOn > 0 ? cons0.days.slice(firstOn) : cons0.days };
  const cAll = cons.days.filter((d) => d.planned > 0 && d.done >= d.planned).length, cMiss = cons.days.filter((d) => d.planned > 0 && d.done === 0 && d.date < ymd(new Date(snap.now))).length, cPlan = cons.days.filter((d) => d.planned > 0 && d.date <= ymd(new Date(snap.now))).length;
  const days = cleanDays(snap.state.stats.days);
  const auto0 = automationStart(snap);
  const pace = k.pace, f = k.followers ?? 0;
  const ni = MILESTONES.findIndex((m) => f < m), next = ni < 0 ? null : MILESTONES[ni];
  const fol = days.filter((d) => d.followers != null && d.date >= ymd(addDays(now, -range + 1))).map((d) => [parseYmd(d.date).getTime(), d.followers!] as [number, number]);
  const nf = days.filter((d) => d.newFollowers != null && d.date >= ymd(addDays(now, -range + 1)));
  const nfSum = nf.reduce((s, d) => s + d.newFollowers!, 0), nfMax = Math.max(1, ...nf.map((d) => d.newFollowers!));
  const ins = insights(snap, now);
  const pace30 = k.views7 * (30 / 7);
  const importFiles = async (files: FileList | File[]) => {
    const list = await Promise.all(Array.from(files).map(async (x) => ({ name: x.name, text: /\.(csv|txt)$/i.test(x.name) ? await x.text() : '' })));
    const res = await importCsvTexts(list, update, toast);
    if (res.length) setLast(res);
  };
  const fileIn = useRef<HTMLInputElement>(null);
  const imp = snap.state.stats.importedAt;
  return <div onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={(e) => { if (e.currentTarget === e.target) setOver(false); }} onDrop={(e) => { e.preventDefault(); setOver(false); importFiles(e.dataTransfer.files); }} className={`v2-page ${over ? 'v2-dropping' : ''}`}>
    <Header title="Analytics" sub={imp ? `Updated ${new Date(imp).toLocaleString('en-GB', { weekday: 'short', hour: '2-digit', minute: '2-digit' })}` : 'No data yet'} right={<>
      <div className="v2-seg">{[7, 30, 90].map((r) => <button key={r} className={range === r ? 'on' : ''} onClick={() => setRange(r)}>{r}D</button>)}</div>
      {isDesktop && bb.csvFetch && <button className="btn accent v2-top-btn" onClick={() => { bb.csvFetch?.(); toast('Fetching the CSV in the background'); }}><Icon name="download" size={15} sw={2.4} /> Fetch</button>}
      <button className="btn v2-top-btn" onClick={() => fileIn.current?.click()} title="Choose or drop CSV files"><Icon name="csv" size={15} /> Import</button>
      <button className="btn v2-iconbtn" onClick={() => bb.openUrl('https://www.tiktok.com/tiktokstudio/analytics')} title="TikTok Studio" aria-label="TikTok Studio"><TikTokLogo size={16} /></button>
      <input ref={fileIn} type="file" accept=".csv,text/csv" multiple style={{ display: 'none' }} onChange={(e) => e.target.files && importFiles(e.target.files)} />
    </>} />
    {last && <div className="glass v2-card small muted">{last.map((r, i) => <div key={i}>File {i + 1}: {r.kind === 'unknown' ? 'not recognised' : `${r.kind}, ${r.rows} rows`}</div>)}</div>}

    <div className="v2-grid">
      {/* Creator Rewards */}
      <section className="glass card v2-card s4 m5 v2-center">
        <div className="v2-h"><span className="v2-ico warn"><Icon name="star" size={15} /></span><h2>Creator Rewards</h2></div>
        <div className="row" style={{ gap: 18 }}>
          <Rings size={108} rings={[{ frac: f / 10000, color: 'var(--glow)' }, { frac: k.views30 / 100000, color: 'var(--accent)' }]} />
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 }}>
            <div><div className="v2-note">Followers</div><div className="v2-big" style={{ fontSize: 22 }}>{fmtNum(f)}<span className="dim" style={{ fontSize: 14, fontWeight: 500 }}> / 10K</span></div></div>
            <div><div className="v2-note">Views · 30 days</div><div className="v2-big" style={{ fontSize: 22, color: 'var(--yellow-text)' }}>{fmtNum(k.views30)}<span className="dim" style={{ fontSize: 14, fontWeight: 500 }}> / 100K</span></div></div>
          </div>
        </div>
        <span className="v2-note">Only videos over 1 minute pay.</span>
      </section>

      {/* New followers */}
      <section className="glass card v2-card s8 m7">
        <div className="v2-h"><span className="v2-ico info"><Icon name="users" size={15} /></span><h2>New followers</h2><span className="sp" />
          <span className="v2-pill ok">{nf.length ? `+${nfSum} · ${range}d` : k.followers7 != null ? `+${k.followers7} · 7d` : '–'}</span>
          {k.followersPer1k != null && <span className="v2-pill" title="New followers per 1,000 views">{k.followersPer1k.toFixed(1)} / 1K views</span>}</div>
        {fol.length >= 2 ? <Line lines={[{ name: 'Followers', color: 'var(--accent)', pts: fol }]} fx={(x) => new Date(x).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })} xl={[fd(new Date(fol[0][0])), 'Today']} h={130} /> : <div className="v2-empty"><Icon name="trend" size={22} />Builds up day by day</div>}
        {nf.length > 1 && <div className="v2-nfbars" title="New followers per day">{nf.map((d) => <i key={d.date} title={`${fd(parseYmd(d.date))}: +${d.newFollowers}`} style={{ height: `${Math.max(6, (d.newFollowers! / nfMax) * 100)}%` }} />)}</div>}
      </section>

      {/* Forecast */}
      <section className="glass card v2-card s4 m6">
        <div className="v2-h"><span className="v2-ico violet"><Icon name="trend" size={15} /></span><h2>Forecast</h2></div>
        <div className="v2-rows">
          <div className="v2-r"><span className="v2-ico info"><Icon name="users" size={13} /></span><div><b>{pace.perDay != null ? `${pace.perDay >= 0 ? '+' : ''}${pace.perDay.toFixed(1)} / day` : '–'}</b><small>follower pace, 7 days</small></div></div>
          <div className="v2-r"><span className="v2-ico warn"><Icon name="flag" size={13} /></span><div><b>{next ? fmtNum(next) : 'All reached'}</b><small>{next ? etaText(next - f, pace.perDay, now) : 'next milestone'}</small></div></div>
          <div className="v2-r"><span className="v2-ico ok"><Icon name="star" size={13} /></span><div><b>10K followers</b><small>{f >= 10000 ? 'reached' : etaText(10000 - f, pace.perDay, now)}</small></div></div>
          <div className="v2-r"><span className="v2-ico warn"><Icon name="play" size={13} /></span><div><b>{fmtNum(Math.round(pace30))} / 30 d</b><small>{pace30 >= 100000 ? 'on track for 100K' : `needs ${fmtNum(Math.max(0, Math.round((100000 - k.views30) / 30)))} more per day`}</small></div></div>
        </div>
        {pace.spiky && <span className="v2-pill warn" style={{ alignSelf: 'flex-start' }}>one spike day, read as a rough guide</span>}
      </section>

      {/* Analysis */}
      <section className="glass card v2-card s4 m6">
        <div className="v2-h"><span className="v2-ico violet"><Icon name="sparkle" size={15} /></span><h2>Analysis</h2></div>
        {ins.length ? <div className="v2-rows">{ins.map((i, n) => <div key={n} className="v2-r"><span className={`v2-ico ${i.tone}`}><Icon name={i.icon} size={13} /></span><div><b>{i.head}</b><small>{i.text}</small></div></div>)}</div>
          : <div className="v2-empty"><Icon name="sparkle" size={22} />Insights appear after the first posts have data</div>}
      </section>

      {/* Income */}
      <section className="glass card v2-card s4 m12">
        <div className="v2-h"><span className="v2-ico ok"><Icon name="coin" size={15} /></span><h2>Income estimate</h2><span className="sp" /><span className="v2-pill" title="If you were in the program, last 30 days">30 days</span></div>
        {rw ? <>
          <div className="v2-big" style={{ color: 'var(--yellow-text)' }}>{eur(rw.revenue[0])} – {eur(rw.revenue[1])}</div>
          <div className="v2-rows tight">
            {([['Over 1 min', rw.len], ['For You', rw.fyp], ['Valid', rw.qual], ['Program countries', rw.elig]] as [string, [number, number]][]).map(([l, v]) => <div key={l} className="v2-fun"><span>{l}</span><div className="v2-bar"><i style={{ width: `${v[1] * 100}%`, ['--c' as string]: 'rgba(183,196,255,.35)' }} /><i className="lo" style={{ width: `${v[0] * 100}%`, ['--c' as string]: 'var(--muted)' }} /></div><b className="num">{Math.round(v[0] * 100)}–{Math.round(v[1] * 100)}%</b></div>)}
          </div>
          <div className="v2-btn-row"><span className="v2-pill">RPM {eur(rw.rpm[0])}–{eur(rw.rpm[1])}</span><span className="v2-pill">{fmtNum(Math.round(rw.qualified[0]))}–{fmtNum(Math.round(rw.qualified[1]))} paid views</span></div>
        </> : <div className="v2-empty"><Icon name="coin" size={22} />Needs views and audience countries</div>}
      </section>

      <div className="s12"><Milestones followers={k.followers} perDay={k.pace.perDay} now={now} /></div>

      {/* Consistency with automation days */}
      <section className="glass card v2-card s12">
        <div className="v2-h"><span className="v2-ico ok"><Icon name="calendar" size={15} /></span><h2>Consistency</h2><span className="sp" />
          <span className="v2-pill warn"><Icon name="bolt" size={12} />{cons.streak} day streak</span></div>
        <div className="v2-cal-wrap">
        <div className="v2-cal" role="img" aria-label="Days the plan was kept">
          {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <small key={d}>{d}</small>)}
          {Array.from({ length: (parseYmd(cons.days[0].date).getDay() + 6) % 7 }, (_, i) => <span key={`p${i}`} />)}
          {cons.days.map((d) => {
            const isAuto = auto0 != null && d.date >= auto0, st = d.planned < 0 ? 'off' : d.planned === 0 ? 'warm' : d.done >= d.planned ? 'all' : d.done > 0 ? 'some' : d.date === ymd(now) ? 'today' : 'none';
            return <div key={d.date} className={`v2-day-dot ${st} ${isAuto ? 'auto' : ''} ${d.date === auto0 ? 'start' : ''}`} title={`${d.date}: ${d.done}/${d.planned < 0 ? 0 : d.planned}${isAuto ? ' · automation' : ''}${d.date === auto0 ? ' · automation starts' : ''}`}><em>{parseYmd(d.date).getDate()}</em></div>;
          })}
        </div>
        <div className="v2-cal-side">
          <div className="v2-mini"><b>{cAll}<span>/{cPlan}</span></b><small>days fully posted</small></div>
          <div className="v2-mini"><b>{cMiss}</b><small>days missed</small></div>
          <div className="v2-mini"><b>{auto0 ? cons.days.filter((d) => d.date >= auto0 && d.done > 0).length : 0}</b><small>automation days posted</small></div>
        </div>
        </div>
        <div className="v2-legend">
          {[['#7FD9A8', 'all posted'], ['#FFC63A', 'some'], ['#FF8F7A', 'none'], ['rgba(183,196,255,.4)', 'warm-up']].map(([c, l]) => <span key={l}><i style={{ background: c }} />{l}</span>)}
          <span className="auto-l"><i />automation days{auto0 ? ` · since ${fd(parseYmd(auto0))}` : ''}</span>
        </div>
      </section>
    </div>
  </div>;
}

function Milestones({ followers, perDay, now }: { followers: number | null; perDay: number | null; now: Date }) {
  const f = followers ?? 0;
  const ni = MILESTONES.findIndex((m) => f < m);
  const next = ni < 0 ? null : MILESTONES[ni];
  const prev = ni <= 0 ? 0 : MILESTONES[ni - 1];
  const part = next ? (f - prev) / (next - prev) : 1;
  const lineW = Math.max(0, Math.min(100, ni < 0 ? 100 : ni === 0 ? 0 : ((ni - 1 + part) / (MILESTONES.length - 1)) * 100));
  return <div className="glass card">
    <div className="between">
      <h2>Milestones</h2>
      <span className="small dim">{followers == null ? 'Import a CSV with followers to start' : `${fmtNum(f)} followers now`}</span>
    </div>
    <div className="row" style={{ gap: 18, alignItems: 'center' }}>
      <Ring value={part} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div className="small dim">{next ? 'Next milestone' : 'All milestones reached'}</div>
        <div style={{ fontSize: 26, fontWeight: 800, letterSpacing: '-.02em' }}>{next ? `${fmtNum(next)} followers` : '100K ★'}</div>
        <div className="small muted">{next ? `${fmtNum(next - f)} to go · ${etaText(next - f, perDay, now)}` : 'Time for new goals, Sir.'}</div>
      </div>
    </div>
    <RouteTracker stops={MILESTONES.map((m) => ({ label: fmtNum(m), hit: f >= m }))} progress={ni < 0 ? 1 : ni === 0 ? 0 : (ni - 1 + part) / (MILESTONES.length - 1)} />
  </div>;
}

function Ring({ value }: { value: number }) {
  const r = 30, c = 2 * Math.PI * r, v = Math.max(0, Math.min(1, value));
  return <svg width="76" height="76" viewBox="0 0 76 76" role="img" aria-label={`${Math.round(v * 100)}% to next milestone`} style={{ flexShrink: 0 }}>
    <circle cx="38" cy="38" r={r} fill="none" style={{ stroke: 'rgba(var(--wrgb),.1)' }} strokeWidth="7" />
    <circle cx="38" cy="38" r={r} fill="none" stroke="var(--accent)" strokeWidth="7" strokeLinecap="round" strokeDasharray={`${c * v} ${c}`} transform="rotate(-90 38 38)" style={{ filter: 'drop-shadow(0 0 6px rgba(var(--acc-rgb),.6))' }} />
    <text x="38" y="43" textAnchor="middle" style={{ fill: 'var(--text)' }} fontSize="15" fontWeight="700">{Math.round(v * 100)}%</text>
  </svg>;
}

/** Stage tracker: a route line with checkpoints; a glowing ball travels along the SVG path to the current progress (GSAP). */
const ROUTE = 'M20 70 C 120 20, 200 20, 300 55 S 480 100, 560 60 S 760 10, 860 50 S 960 80, 980 60';
function RouteTracker({ stops, progress }: { stops: { label: string; hit: boolean }[]; progress: number }) {
  const path = useRef<SVGPathElement>(null), done = useRef<SVGPathElement>(null), ball = useRef<SVGGElement>(null);
  const [pts, setPts] = useState<{ x: number; y: number }[]>([]);
  useEffect(() => {
    const p = path.current; if (!p) return;
    const L = p.getTotalLength();
    setPts(stops.map((_, i) => { const q = p.getPointAtLength((i / (stops.length - 1)) * L); return { x: q.x, y: q.y }; }));
    const st = { t: 0 };
    const place = () => {
      const l = st.t * L, q = p.getPointAtLength(l), q2 = p.getPointAtLength(Math.min(L, l + 1));
      ball.current?.setAttribute('transform', `translate(${q.x} ${q.y}) rotate(${Math.atan2(q2.y - q.y, q2.x - q.x) * 180 / Math.PI})`);
      done.current?.setAttribute('stroke-dasharray', `${l} ${L}`);
    };
    const target = Math.max(0, Math.min(1, progress));
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { st.t = target; place(); return; }
    const tw = gsap.to(st, { t: target, duration: 1.6, ease: 'power3.inOut', delay: .2, onUpdate: place });
    place();
    return () => { tw.kill(); };
  }, [progress, stops.length]);
  return <div className="route">
    <svg viewBox="0 0 1000 120" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
      <defs><radialGradient id="route-ball"><stop offset="0" stopColor="#fff" /><stop offset=".6" stopColor="#F4F6FF" /><stop offset="1" stopColor="#F4F6FF" stopOpacity="0" /></radialGradient></defs>
      <path ref={path} d={ROUTE} className="route-base" />
      <path ref={done} d={ROUTE} className="route-done" strokeDasharray="0 2000" />
      {pts.map((q, i) => <g key={i} transform={`translate(${q.x} ${q.y})`} className={`route-stop ${stops[i].hit ? 'hit' : ''}`}>
        <circle r="11" />{stops[i].hit && <path d="M-4.5 0 l3 3 l6 -6.5" />}
      </g>)}
      <g ref={ball} className="route-ball"><circle r="20" fill="url(#route-ball)" opacity=".55" /><circle r="8.5" /></g>
    </svg>
    <div className="route-labels">{pts.map((q, i) => <span key={i} className={stops[i].hit ? 'hit' : ''} style={{ left: `${q.x / 10}%` }}>{stops[i].label}</span>)}</div>
  </div>;
}
