import { useCallback, useEffect, useRef, useState } from 'react';
import type { AppState, Snapshot } from './types';
import { bb } from './bridge';
import { sfx } from './sfx';

export function useSnapshot(refreshMs = 60000) {
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const latest = useRef<Snapshot | null>(null);
  const lastJson = useRef(''), lastNow = useRef(0);
  const load = useCallback(async () => {
    const s = await bb.getSnapshot();
    // nothing changed since the last poll: skip the whole re-render of the app
    const { now, ...rest } = s as Snapshot & { now?: string };
    const j = JSON.stringify(rest), t = now ? Date.parse(now) : Date.now();
    if (j === lastJson.current && t - lastNow.current < 5 * 60e3) return;
    lastJson.current = j; lastNow.current = t; latest.current = s; setSnap(s);
  }, []);
  useEffect(() => {
    load();
    const off = bb.onChange(load);
    const t = setInterval(load, refreshMs);
    return () => { off(); clearInterval(t); };
  }, [load, refreshMs]);
  const update = useCallback(async (fn: (st: AppState) => AppState) => {
    const cur = latest.current; if (!cur) return;
    const next = fn(cur.state);
    if (Object.keys(next.uploads).length > Object.keys(cur.state.uploads).length) sfx('bell');
    const s = { ...cur, state: next };
    latest.current = s; lastJson.current = ''; setSnap(s);
    await bb.saveState(next);
  }, []);
  return { snap, update, reload: load };
}
