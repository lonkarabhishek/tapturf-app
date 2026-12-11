import * as Haptics from 'expo-haptics';
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

import { readKey, writeKey } from '@/lib/store';

/**
 * Every haptic in the app goes through here, so one switch in Me ("Vibration
 * and haptics", on by default) turns them all off. The phone's own setting
 * still applies on top (iPhone: Settings, Sounds & Haptics, System Haptics).
 * The web has none.
 *
 * Kinds, by what happened:
 * - tap: a small physical press (a counter, a run, a bid button).
 * - select: a choice moved (a chip, a tab, a picker).
 * - bump: something weightier landed (a four, a goal, a coin landing).
 * - success / warning / error: an answer from TapTurf or a result.
 * - celebrate: the big moments (a six, a player sold, a game posted, a toss won).
 * - wicket: a sharp double knock.
 * - countdown: a timer reaching zero.
 */

const KEY = 'tapturf_haptics_v1';
let on = true;
const listeners = new Set<() => void>();

void readKey(KEY)
  .then((v) => {
    if (v === '0') {
      on = false;
      listeners.forEach((l) => l());
    }
  })
  .catch(() => {});

export function setHapticsOn(next: boolean) {
  on = next;
  listeners.forEach((l) => l());
  void writeKey(KEY, next ? '1' : '0').catch(() => {});
  if (next) haptic.success();
}

export function useHapticsOn(): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => on,
    () => on,
  );
}

const live = () => on && Platform.OS !== 'web';
const quiet = (p: Promise<unknown>) => void p.catch(() => {});
const later = (ms: number, f: () => void) => setTimeout(() => live() && f(), ms);
const impact = (s: Haptics.ImpactFeedbackStyle) => quiet(Haptics.impactAsync(s));
const note = (t: Haptics.NotificationFeedbackType) => quiet(Haptics.notificationAsync(t));
const I = Haptics.ImpactFeedbackStyle;
const N = Haptics.NotificationFeedbackType;

export const haptic = {
  tap() {
    if (live()) impact(I.Light);
  },
  select() {
    if (live()) quiet(Haptics.selectionAsync());
  },
  bump() {
    if (live()) impact(I.Medium);
  },
  heavy() {
    if (live()) impact(I.Heavy);
  },
  success() {
    if (live()) note(N.Success);
  },
  warning() {
    if (live()) note(N.Warning);
  },
  error() {
    if (live()) note(N.Error);
  },
  /** A rising thump-thump-ding: a six, a sale, a game posted. */
  celebrate() {
    if (!live()) return;
    impact(I.Heavy);
    later(110, () => impact(I.Heavy));
    later(260, () => note(N.Success));
  },
  /** Two hard knocks, close together: the stumps. */
  wicket() {
    if (!live()) return;
    impact(I.Rigid);
    later(90, () => impact(I.Heavy));
  },
  /** Three quick taps then a long one: a timer at zero. */
  countdown() {
    if (!live()) return;
    impact(I.Medium);
    later(150, () => impact(I.Medium));
    later(300, () => impact(I.Medium));
    later(480, () => note(N.Warning));
  },
};
