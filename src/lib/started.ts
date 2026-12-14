import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';

import { readKey, writeKey } from '@/lib/store';

/**
 * Get started (first-run polish, 14 Dec 2026): three first steps on Home for someone new, each ticked only when it
 * really happened on this phone (or, for a game, when the account has one): a turf page opened, a join request sent or
 * a game hosted, a match started on a scorer or scoreboard. Kept on the phone in one key; nothing is sent.
 */
export type Step = 'turf' | 'game' | 'score';
type State = { turf?: boolean; game?: boolean; score?: boolean; closed?: boolean };

const KEY = 'tapturf_get_started_v1';

async function read(): Promise<State> {
  try {
    const o = JSON.parse((await readKey(KEY)) || '{}') as unknown;
    return o && typeof o === 'object' ? (o as State) : {};
  } catch {
    return {};
  }
}

/** Note that a step happened. Never throws. */
export function markStep(step: Step): void {
  void read()
    .then((s) => (s[step] ? null : writeKey(KEY, JSON.stringify({ ...s, [step]: true }))))
    .catch(() => {});
}

/** The steps, read each time Home is shown. null while reading. */
export function useGetStarted() {
  const [state, setState] = useState<State | null>(null);
  useFocusEffect(
    useCallback(() => {
      void read().then(setState);
    }, []),
  );
  const close = useCallback(() => {
    setState((s) => {
      const next = { ...(s ?? {}), closed: true };
      void writeKey(KEY, JSON.stringify(next));
      return next;
    });
  }, []);
  return { state, close };
}
