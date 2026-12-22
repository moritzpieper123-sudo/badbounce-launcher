/* The day planner (Mo 2026-11-24): every evening it picks the videos for TOMORROW's slots.
   Pure functions, no UI, so the whole rule set can be tested without the app.
   - Score of a post: reach 50% + new followers 30% + watched to the end 20% (PostScore.pick).
   - Test slots: every concept plain until it has 3 posts, both variants on every eligible concept until each has 2 posts.
   - Best-guess slots: the arm with the best score (upper confidence bound), the hot arm first.
   - Early days 4 test + 1 best-guess; the test share shrinks as the tests get done.
   - A concept is dropped after 3 judged posts with a median below half the channel median; a variant after 2 judged posts both below the plain posts of its concept.
     Dropped arms get one re-test every 14 days. */
import type { Snapshot, Video } from './types';
import { CIDS, CID_NAME, autoOf, scorePosts, type AutoState, type PostScore } from './autopilot';
import { VARIANTS, VARIANT_CIDS, variantOn, type VariantId } from './variants';
import { addDays, at, parseYmd, slotsForDay, ymd } from './logic';

export const TEST_PLAIN = 0;       // posts per concept before it can be judged
export const TEST_VARIANT = 0;     // posts per variant on a concept before it can be judged
export const JUDGED_H = 12;        // a post younger than this is only provisional
export const RETEST_DAYS = 14;
export const MAX_PER_CONCEPT_DAY = 3;

export type ArmKey = string;       // "K10|plain" | "K10|job" | "K10|cat"
export const armKey = (cid: string, v?: VariantId | null): ArmKey => `${cid}|${v ?? 'plain'}`;
export const armOf = (k: ArmKey) => { const [cid, v] = k.split('|'); return { cid, variant: v === 'plain' ? null : (v as VariantId) }; };
export const armLabel = (k: ArmKey) => { const a = armOf(k); return `${a.cid} ${CID_NAME[a.cid] ?? ''}${a.variant ? ` · ${a.variant === 'job' ? 'job form' : 'leopard'}` : ''}`.trim(); };

export type Verdict = 'testing' | 'keep' | 'winner' | 'drop' | 'retest';
export interface ArmStat {
  key: ArmKey; cid: string; variant: VariantId | null;
  posts: number;          // posted or scheduled videos of this arm
  judged: number;         // of them older than JUDGED_H
  pending: number;        // made or planned, not posted yet
  committed: number;      // posts + pending
  target: number;         // posts wanted before a verdict
  meanScore: number | null; medianViews: number | null;
  lastPostMs: number | null;
  verdict: Verdict; uncertain: boolean; hot: boolean; why: string;
}
export interface PlanItem { slotIso: string; cid: string; variant?: VariantId; kind: 'mix' | 'hit'; reason: string }

const median = (a: number[]) => { const s = [...a].sort((x, y) => x - y); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null; };
const mean = (a: number[]) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);

/** Which arms exist: every concept plain, plus both variants on the eligible concepts that are switched on. */
export function allArms(au: AutoState): ArmKey[] {
  const out: ArmKey[] = [];
  for (const cid of CIDS) {
    out.push(armKey(cid));
    if (VARIANT_CIDS.has(cid)) for (const v of VARIANTS) if (variantOn(au, v.id)) out.push(armKey(cid, v.id));
  }
  return out;
}

/** Test board: one row per arm with its verdict. `pendingBy` = videos made or planned but not posted yet, per arm. */
export function armStats(snap: Snapshot, now: Date, pendingBy: Record<ArmKey, number> = {}, scores: PostScore[] = scorePosts(snap)): ArmStat[] {
  const au = autoOf(snap.state);
  const byNum = new Map<number, Video>(snap.videos.map((v) => [v.num, v]));
  const variantOfNum = (n: number | null): VariantId | null => (n != null ? ((byNum.get(n)?.variant as VariantId | undefined) ?? null) : null);
  const judgedAll = scores.filter((s) => s.cid && s.ageH >= JUDGED_H);
  const channelMed = median(judgedAll.map((s) => s.views));
  const arms = allArms(au);
  const mineOf = (key: ArmKey) => { const a = armOf(key); return scores.filter((s) => s.cid === a.cid && variantOfNum(s.num) === a.variant); };
  const raw = arms.map((key) => {
    const a = armOf(key), mine = mineOf(key), j = mine.filter((s) => s.ageH >= JUDGED_H);
    const picks = j.map((s) => s.pick).filter((x): x is number => x != null);
    const pend = pendingBy[key] || 0;
    const lastPostMs = mine.length ? Math.max(...mine.map((s) => now.getTime() - s.ageH * 3600e3)) : null;
    return { key, ...a, mine, j, picks, pend, lastPostMs };
  });
  const plainMedian = (cid: string) => median(raw.find((r) => r.cid === cid && r.variant == null)!.j.map((s) => s.views));
  return raw.map((r) => {
    const target = r.variant ? TEST_VARIANT : TEST_PLAIN;
    const mv = median(r.j.map((s) => s.views));
    let verdict: Verdict = 'keep', why = r.j.length ? `${r.j.length} judged posts` : 'no judged posts yet';
    const hot = r.mine.some((s) => s.status === 'hot' && s.ageH <= 48);
    if (r.j.length >= 2) {   // V2: no test phase, an arm is judged as soon as it has 2 judged posts
      if (!r.variant) {
        if (channelMed && mv != null && mv < channelMed * 0.5) { verdict = 'drop'; why = `median ${Math.round(mv)} views, under half the channel median (${Math.round(channelMed)})`; }
        else if (channelMed && mv != null && mv >= channelMed * 1.5) { verdict = 'winner'; why = `median ${Math.round(mv)} views, ${(mv / channelMed).toFixed(1)}x the channel`; }
        else { verdict = 'keep'; why = mv != null ? `median ${Math.round(mv)} views` : 'judged'; }
      } else {
        const pm = plainMedian(r.cid);
        if (pm != null && r.j.length >= 2 && r.j.every((s) => s.views < pm)) { verdict = 'drop'; why = `both posts under the plain ${r.cid} median (${Math.round(pm)})`; }
        else if (pm != null && mv != null && mv >= pm * 1.3) { verdict = 'winner'; why = `median ${Math.round(mv)} views vs ${Math.round(pm)} plain`; }
        else { verdict = 'keep'; why = mv != null ? `median ${Math.round(mv)} views` : 'judged'; }
      }
      if (verdict === 'drop' && r.lastPostMs != null && now.getTime() - r.lastPostMs > RETEST_DAYS * 86400e3 && r.pend === 0) { verdict = 'retest'; why += ` · dropped, re-test after ${RETEST_DAYS} days`; }
    }
    return { key: r.key, cid: r.cid, variant: r.variant, posts: r.mine.length, judged: r.j.length, pending: r.pend, committed: r.mine.length + r.pend, target,
      meanScore: mean(r.picks), medianViews: mv, lastPostMs: r.lastPostMs, verdict, uncertain: r.j.length < 3, hot, why };
  });
}

/** Share of test slots from how much testing is still open: 4 of 5 early, then fewer, at least 1 while any arm is open or re-testable. */
export function testShare(stats: ArmStat[], n: number): number {
  const open = stats.reduce((s, a) => s + (a.verdict === 'testing' || a.verdict === 'retest' ? Math.max(0, a.target - a.committed) : 0), 0);
  const t = open > 20 ? 4 : open > 8 ? 3 : open > 0 ? 2 : 1;
  return Math.min(n, Math.round((t * n) / 5));
}

/** Launcher V2 day planner (Mo 2026-12-22): no test phase. 5 posts a day = 3 MIX + 2 HIT.
 *  HIT: chosen by performance. A hot arm (concept + variant going viral) is posted again as it is, else the arm with the best score.
 *  MIX: spread over all concepts and variants, the arm that was posted longest ago first, never the same concept twice in a row. */
export const HITS_PER_DAY = 2;
/** Concepts Mo wants more of (V4 Column Break, V5 Math Duel, V6 Jackpot, test review 2026-12-22). */
export const CONCEPT_WEIGHT: Record<string, number> = { K5c: 1.5, K6a: 1.5, K10: 1.5 };

/** Plan one day: returns one item per slot (in slot order). */
/** Slots that already hold an upload (Mo posts by hand and marks them). */
const heldSlots = (st: Snapshot['state']) => new Set(Object.values(st.uploads || {}).map((u) => new Date(u.slot || u.at).getTime()));

/** Free slots of a day (not yet passed, not holding an upload). */
export const openSlots = (snap: Snapshot, now: Date, day: Date) => slotsForDay(day, snap.state.settings.day1, snap.state.settings.skipSlots).map((t) => at(day, t)).filter((d) => d.getTime() > now.getTime() && !heldSlots(snap.state).has(d.getTime()));

export function planDay(snap: Snapshot, now: Date, day: Date, pendingBy: Record<ArmKey, number> = {}, lastCid?: string | null, reserve = 0): { items: PlanItem[]; stats: ArmStat[]; hits: number } {
  const stats = armStats(snap, now, pendingBy);
  const slots = openSlots(snap, now, day).slice(reserve);   // slots that hold an upload (by hand) are not planned again; the first `reserve` slots will be filled by videos that already exist or are planned
  const n = slots.length;
  if (!n) return { items: [], stats, hits: 0 };
  const dayCount: Record<string, number> = {}, armCount: Record<ArmKey, number> = {};
  const take = (s: ArmStat) => { dayCount[s.cid] = (dayCount[s.cid] || 0) + 1; armCount[s.key] = (armCount[s.key] || 0) + 1; s.committed += 1; };
  const nHit = Math.min(n, Math.round((HITS_PER_DAY * n) / 5));

  // 1. hits: hot arms first (same concept and variant again), then the best scoring arms
  const hitPicks: { s: ArmStat; why: string }[] = [];
  const live = stats.filter((s) => s.verdict !== 'drop');
  const totalJudged = Math.max(2, stats.reduce((s, a) => s + a.judged, 0));
  const value = (s: ArmStat) => (s.meanScore == null ? -1 : s.meanScore / 100 + 0.2 * Math.sqrt(Math.log(totalJudged) / Math.max(1, s.judged)));
  for (let i = 0; i < nHit; i++) {
    const hot = live.filter((s) => s.hot && (armCount[s.key] || 0) < 2).sort((a, b) => (b.meanScore ?? 0) - (a.meanScore ?? 0))[0];
    let pick = hot, why = hot ? `HIT: ${armLabel(hot.key)} is going viral, posted again` : '';
    if (!pick) {
      const c = live.filter((s) => s.judged >= 1 && !armCount[s.key] && (dayCount[s.cid] || 0) < 2).sort((a, b) => value(b) - value(a));
      pick = c.find((s) => s.cid !== hitPicks[hitPicks.length - 1]?.s.cid) ?? c[0];
      if (pick) why = `HIT: ${armLabel(pick.key)} scores ${pick.meanScore != null ? Math.round(pick.meanScore) : '?'} over ${pick.judged} post${pick.judged === 1 ? '' : 's'}${pick.verdict === 'winner' ? ', a winner' : ''}`;
    }
    if (!pick) break;   // not enough data: the remaining hit slots become mix slots
    hitPicks.push({ s: pick, why }); take(pick);
  }

  // 2. mix: every arm in turn, longest since its last post first (unposted arms first), V4/V5/V6 weighted, one arm per concept per day while possible
  const mixPicks: { s: ArmStat; why: string }[] = [];
  const idle = (s: ArmStat) => (s.lastPostMs == null ? 1e4 : Math.max(1, (now.getTime() - s.lastPostMs) / 3600e3)) / (1 + s.committed - s.posts);
  const nMix = n - hitPicks.length;
  for (let i = 0; i < nMix; i++) {
    const free = stats.filter((s) => !dayCount[s.cid] && !armCount[s.key]);
    const pool = free.length ? free : stats.filter((s) => !armCount[s.key]);
    const c = pool.length ? pool : stats;
    c.sort((a, b) => idle(b) * (CONCEPT_WEIGHT[b.cid] ?? 1) - idle(a) * (CONCEPT_WEIGHT[a.cid] ?? 1));
    const prev = mixPicks[mixPicks.length - 1]?.s.cid;
    const pick = c.find((s) => s.cid !== prev) ?? c[0];
    mixPicks.push({ s: pick, why: `MIX: ${armLabel(pick.key)}, ${pick.lastPostMs == null ? 'not posted yet' : `last post ${Math.round((now.getTime() - pick.lastPostMs) / 3600e3)} h ago`}` }); take(pick);
  }

  // 3. order: hits spread through the day, mix in between
  const kinds: ('mix' | 'hit')[] = Array(n).fill('mix');
  hitPicks.forEach((_, i) => { kinds[Math.min(n - 1, Math.floor(((i + 0.5) * n) / Math.max(1, hitPicks.length)))] = 'hit'; });
  const hq = [...hitPicks], mq = [...mixPicks], items: PlanItem[] = [];
  for (let i = 0; i < n; i++) {
    const wantHit = kinds[i] === 'hit';
    const src = wantHit ? (hq.shift() ?? mq.shift()) : (mq.shift() ?? hq.shift());
    if (!src) break;
    items.push({ slotIso: slots[i].toISOString(), cid: src.s.cid, variant: src.s.variant ?? undefined, kind: hitPicks.includes(src) ? 'hit' : 'mix', reason: src.why });
  }
  // never the same concept in two neighbouring slots (also across midnight)
  for (let i = 0; i < items.length; i++) {
    const prev = i === 0 ? lastCid ?? null : items[i - 1].cid;
    if (items[i].cid !== prev) continue;
    const j = items.findIndex((x, k) => k > i && x.cid !== prev && x.cid !== (items[i + 1]?.cid));
    if (j > i) [items[i], items[j]] = [{ ...items[j], slotIso: items[i].slotIso }, { ...items[i], slotIso: items[j].slotIso }];
  }
  return { items, stats, hits: hitPicks.length };
}

/** Day to plan: tomorrow, unless the evening has not started and today still has open slots (then today). */
/** From 22:00 the plan is for tomorrow; before that it is for today (its remaining open slots), so a day never goes unplanned after midnight. */
export const planTarget = (now: Date) => now.getHours() >= 22 ? addDays(parseYmd(ymd(now)), 1) : parseYmd(ymd(now));
