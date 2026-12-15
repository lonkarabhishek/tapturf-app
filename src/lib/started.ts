import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';

import { currentAuth } from '@/lib/auth';
import { readKey, writeKey } from '@/lib/store';

/**
 * Get started (first-run polish, 14 Dec 2026; per account and for everyone, 15 Dec 2026: "By default anyone who signs
 * in for the first time on the app even from webapp should get this"). Home's checklist of real first steps, each
 * ticked only when it really happened: a photo on the account, a turf page opened, a join request sent or a game
 * hosted (or the account already has a game), a free tool used. Kept on the phone, one list per account ('' signed
 * out), so a second account on the same phone starts its own; nothing is sent.
 */
export type Step = 'photo' | 'turf' | 'game' | 'tool';
type State = Partial<Record<Step, boolean>> & { closed?: boolean };

const KEY = 'tapturf_get_started_v2';
/** The list from before it was per account: what this phone did signed out. */
const OLD_KEY = 'tapturf_get_started_v1';
const MAX_ACCOUNTS = 20;

const whoNow = async () => (await currentAuth().catch(() => null))?.userId ?? '';

async function readAll(): Promise<Record<string, State>> {
  try {
    const o = JSON.parse((await readKey(KEY)) || '{}') as unknown;
    return o && typeof o === 'object' ? (o as Record<string, State>) : {};
  } catch {
    return {};
  }
}

async function read(who: string): Promise<State> {
  const all = await readAll();
  if (all[who]) return all[who];
  if (who) return {};
  try {
    const old = JSON.parse((await readKey(OLD_KEY)) || '{}') as { turf?: boolean; game?: boolean; score?: boolean; closed?: boolean };
    return { turf: !!old.turf, game: !!old.game, tool: !!old.score, closed: !!old.closed };
  } catch {
    return {};
  }
}

async function write(who: string, s: State): Promise<void> {
  const all = await readAll();
  delete all[who];
  const keep = Object.entries(all).slice(-(MAX_ACCOUNTS - 1));
  await writeKey(KEY, JSON.stringify(Object.fromEntries([...keep, [who, s]])));
}

/** Note that a step happened, for whoever is signed in now. Never throws. */
export function markStep(step: Step): void {
  void (async () => {
    const who = await whoNow();
    const s = await read(who);
    if (!s[step]) await write(who, { ...s, [step]: true });
  })().catch(() => {});
}

/** This account's steps, read each time Home is shown. null while reading. */
export function useGetStarted() {
  const [state, setState] = useState<{ who: string; s: State } | null>(null);
  useFocusEffect(
    useCallback(() => {
      let live = true;
      void whoNow().then(async (who) => {
        const s = await read(who);
        if (live) setState({ who, s });
      });
      return () => {
        live = false;
      };
    }, []),
  );
  const close = useCallback(() => {
    setState((cur) => {
      if (!cur) return cur;
      const next = { ...cur.s, closed: true };
      void write(cur.who, next).catch(() => {});
      return { who: cur.who, s: next };
    });
  }, []);
  return { state: state?.s ?? null, close };
}
