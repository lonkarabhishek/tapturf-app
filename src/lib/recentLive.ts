import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { readAuction } from '@/lib/auctionApi';
import { currentAuth } from '@/lib/auth';
import { fetchFollowed } from '@/lib/follow';
import { readKey, writeKey } from '@/lib/store';
import { fetchTournament } from '@/lib/tournament';

/**
 * The one live thing this phone looked at last (the site owner, 14 Dec 2026: "if someone was recently viewing some
 * live action, like tournament or score or auction just show them before the calendar ... Only last one"). Kept on
 * the phone only: what it was, its code, the words to show and when. Home shows it for 3 days, and only to the account
 * that looked at it (who: the account id, '' signed out), so a second account on the same phone never sees the first
 * one's (his report, 15 Dec 2026: a brand-new account showed the other account's auction).
 */
export type RecentLive = { kind: 'live' | 'tournament' | 'auction'; code: string; title: string; sub: string; at: number; who?: string };

const whoNow = async () => (await currentAuth().catch(() => null))?.userId ?? '';

const KEY = 'tapturf_recent_live_v1';
const SHOW_MS = 3 * 24 * 3_600_000;
const CODE = /^[a-z0-9]{6,16}$/;

/** Note what is being viewed now (called by the live score, tournament and auction screens). Never throws. */
export function noteRecentLive(r: Omit<RecentLive, 'at'>): void {
  if (!CODE.test(r.code) || !r.title.trim()) return;
  void whoNow()
    .then((who) => writeKey(KEY, JSON.stringify({ ...r, title: r.title.slice(0, 80), sub: r.sub.slice(0, 80), at: Date.now(), who })))
    .catch(() => {});
}

async function read(): Promise<RecentLive | null> {
  try {
    const o = JSON.parse((await readKey(KEY)) || 'null') as RecentLive | null;
    if (!o || !CODE.test(o.code) || !['live', 'tournament', 'auction'].includes(o.kind) || typeof o.at !== 'number') return null;
    // Another account's (or one kept before accounts were noted): not shown.
    if (typeof o.who !== 'string' || o.who !== (await whoNow())) return null;
    return Date.now() - o.at < SHOW_MS ? o : null;
  } catch {
    return null;
  }
}

/** Forget it: the person deleted or took down this live score, tournament or auction (the site owner, 15 Dec 2026). */
export async function forgetRecentLive(code: string): Promise<void> {
  const r = await read();
  if (r && r.code === code) await writeKey(KEY, '').catch(() => {});
}

/** Whether it is still there on TapTurf (a deleted live score, a tournament or auction taken down is not). Unknown: kept. */
async function stillThere(r: RecentLive): Promise<boolean> {
  try {
    if (r.kind === 'live') {
      const f = await fetchFollowed(r.code);
      return f.ok ? f.value.status !== 'stopped' && f.value.status !== 'expired' : !/does not exist/.test(f.error);
    }
    if (r.kind === 'tournament') {
      const t = await fetchTournament(r.code);
      return t.ok || (t.status !== 404 && t.status !== 410);
    }
    const a = await readAuction(r.code);
    return a !== 'gone' && !(a && a.status === 'removed');
  } catch {
    return true;
  }
}

/** The last one, read each time Home is shown, and dropped once TapTurf says it is gone. */
export function useRecentLive(): RecentLive | null {
  const [r, setR] = useState<RecentLive | null>(null);
  useFocusEffect(
    useCallback(() => {
      let live = true;
      void read().then(async (x) => {
        if (!live) return;
        setR(x);
        if (x && !(await stillThere(x))) {
          await forgetRecentLive(x.code);
          if (live) setR(null);
        }
      });
      return () => {
        live = false;
      };
    }, []),
  );
  return r;
}
