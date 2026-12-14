import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { readKey, writeKey } from '@/lib/store';

/**
 * The one live thing this phone looked at last (the site owner, 14 Dec 2026: "if someone was recently viewing some
 * live action, like tournament or score or auction just show them before the calendar ... Only last one"). Kept on
 * the phone only: what it was, its code, the words to show and when. Home shows it for 3 days.
 */
export type RecentLive = { kind: 'live' | 'tournament' | 'auction'; code: string; title: string; sub: string; at: number };

const KEY = 'tapturf_recent_live_v1';
const SHOW_MS = 3 * 24 * 3_600_000;
const CODE = /^[a-z0-9]{6,16}$/;

/** Note what is being viewed now (called by the live score, tournament and auction screens). Never throws. */
export function noteRecentLive(r: Omit<RecentLive, 'at'>): void {
  if (!CODE.test(r.code) || !r.title.trim()) return;
  void writeKey(KEY, JSON.stringify({ ...r, title: r.title.slice(0, 80), sub: r.sub.slice(0, 80), at: Date.now() })).catch(() => {});
}

async function read(): Promise<RecentLive | null> {
  try {
    const o = JSON.parse((await readKey(KEY)) || 'null') as RecentLive | null;
    if (!o || !CODE.test(o.code) || !['live', 'tournament', 'auction'].includes(o.kind) || typeof o.at !== 'number') return null;
    return Date.now() - o.at < SHOW_MS ? o : null;
  } catch {
    return null;
  }
}

/** The last one, read each time Home is shown. */
export function useRecentLive(): RecentLive | null {
  const [r, setR] = useState<RecentLive | null>(null);
  useFocusEffect(
    useCallback(() => {
      void read().then(setR);
    }, []),
  );
  return r;
}
