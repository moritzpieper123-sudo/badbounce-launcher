import { matchPosts } from './logic';
import type { PostStat, Snapshot } from './types';

export type AutoKey = 'views' | 'followers' | 'comments' | 'engagement';
export interface AutoRating { views?: number; followers?: number; comments?: number; engagement?: number; overall?: number; young: boolean; post?: PostStat }
export const AUTO_WEIGHTS: Record<AutoKey, number> = { views: 0.4, followers: 0.3, engagement: 0.15, comments: 0.15 };
const MIN_AGE_H = 24;   // TikTok numbers are not settled before a day

const eng = (p: PostStat) => (p.views ? ((p.likes || 0) + 2 * (p.shares || 0) + 1.5 * (p.saves || 0) + (p.comments || 0)) / p.views : undefined);
const val: Record<AutoKey, (p: PostStat) => number | undefined> = {
  views: (p) => p.views, followers: (p) => p.newFollowers, comments: (p) => p.comments, engagement: eng,
};

/** 1-10 per video from the collected TikTok numbers: rank against every other judged video of the channel (10 = top 10%). */
export function autoRatings(snap: Snapshot): Record<string, AutoRating> {
  const now = new Date(snap.now).getTime();
  const rows = matchPosts(snap).filter((m) => m.num != null && m.post.views != null && (m.post.views || 0) > 0);
  const best = new Map<number, PostStat>();                      // one post per video number: the one with the most views
  for (const m of rows) { const o = best.get(m.num as number); if (!o || (m.post.views || 0) > (o.views || 0)) best.set(m.num as number, m.post); }
  const age = (p: PostStat) => (p.postTime ? (now - Date.parse(p.postTime)) / 3600000 : 0);
  const judged = [...best.values()].filter((p) => age(p) >= MIN_AGE_H);
  const out: Record<string, AutoRating> = {};
  for (const [num, p] of best) {
    const r: AutoRating = { young: age(p) < MIN_AGE_H, post: p };   // under 24 h: scores are provisional ("so far") and move as the numbers grow
    {
      let sum = 0, w = 0;
      for (const k of Object.keys(val) as AutoKey[]) {
        const x = val[k](p); if (x == null) continue;
        const all = judged.map(val[k]).filter((y): y is number => y != null);
        if (!all.length) continue;
        const below = all.filter((y) => y < x).length, same = all.filter((y) => y === x).length;
        const pct = (below + same / 2) / all.length;              // 0..1, ties share the middle
        const s = Math.min(10, Math.max(1, Math.ceil(pct * 10)));
        r[k] = s; sum += s * AUTO_WEIGHTS[k]; w += AUTO_WEIGHTS[k];
      }
      if (w) r.overall = Math.round((sum / w) * 10) / 10;
    }
    out[String(num)] = r;
  }
  return out;
}
