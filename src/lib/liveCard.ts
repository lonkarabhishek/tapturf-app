import { useEffect, useRef } from 'react';
import { AppState, Platform } from 'react-native';

import { writeKey } from '@/lib/store';

/**
 * The lock-screen live card (iPhone Live Activity and Dynamic Island) for what you were just following: an auction,
 * a live score, a tournament's live match. It appears when you leave the screen or put the app away while the event is
 * live, keeps changing while TapTurf is running, opens the screen when tapped, and ends when the event does (or after
 * 4 hours: Apple's own limit is 8). One card at a time: following something else replaces it.
 *
 * Built on expo-live-activity (Software Mansion; its start/update code, with its lock-screen layout kept in TapTurf's one
 * widget target, targets/widget/LA_*.swift, since its own setup step clashes with the widgets'), which needs our own app build: Expo Go has no Live Activity, so
 * everything here quietly does nothing there and on Android. While the app is closed iPhone pauses it, so only a push
 * from our server can move the card then; that is a website change of its own (docs/live-card.md). Until it exists
 * the card shows the last state it had, and an auction's countdown keeps running by itself.
 */

export type CardState = { title: string; subtitle?: string; endsAt?: number | null };

type LiveActivityModule = typeof import('expo-live-activity');
let mod: LiveActivityModule | null | undefined;
function liveActivity(): LiveActivityModule | null {
  if (mod !== undefined) return mod;
  if (Platform.OS !== 'ios') return (mod = null);
  try {
    // Loaded only here: in Expo Go the native part is missing and loading it throws.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    mod = require('expo-live-activity') as LiveActivityModule;
  } catch {
    mod = null;
  }
  return mod;
}

const LOOK = {
  backgroundColor: '#03200F',
  titleColor: '#FFFFFF',
  subtitleColor: '#B9F2C8',
  progressViewTint: '#A3F04B',
  progressViewLabelColor: '#FFFFFF',
  timerType: 'digital' as const,
};
const MAX_MS = 4 * 60 * 60 * 1000;
export const CARD_TOKEN_KEY = 'tapturf_live_card_token_v1';

let current: { key: string; id: string; startedAt: number } | null = null;
let tokenSub: { remove: () => void } | null = null;

function toState(s: CardState) {
  return {
    title: s.title.slice(0, 80),
    // No logo picture (the site owner, 14 Dec 2026: "no need to add logo it looks bad"): TapTurf's name leads the line instead.
    subtitle: s.subtitle ? `TapTurf · ${s.subtitle}`.slice(0, 120) : 'TapTurf',
    progressBar: s.endsAt && s.endsAt > Date.now() ? { date: s.endsAt } : {},
  };
}

function listenForToken(m: LiveActivityModule) {
  if (tokenSub) return;
  try {
    // The card's own push token, for the server to move it while the app is closed (docs/live-card.md). Kept on the
    // phone until the website takes it.
    tokenSub =
      m.addActivityTokenListener?.((e: { activityID?: string; activityPushToken?: string }) => {
        if (current && e.activityID === current.id && e.activityPushToken) void writeKey(CARD_TOKEN_KEY, JSON.stringify({ key: current.key, token: e.activityPushToken }));
      }) ?? null;
  } catch {
    tokenSub = null;
  }
}

/**
 * Off for now (the site owner, 15 Dec 2026: "lets just not give live notifications, I'll tell you when to enable").
 * While false no card is started or moved on; every screen still calls these as before. Set true to bring it back.
 */
export const LIVE_CARD_ON = false;

/** Shows the card for key with this state (starting it, or replacing another card). */
export function showCard(key: string, s: CardState, deepLinkUrl: string): void {
  if (!LIVE_CARD_ON) return;
  const m = liveActivity();
  if (!m) return;
  try {
    if (current && current.key === key && Date.now() - current.startedAt < MAX_MS) {
      m.updateActivity(current.id, toState(s));
      return;
    }
    if (current) endCard();
    listenForToken(m);
    const id = m.startActivity(toState(s), { ...LOOK, deepLinkUrl });
    if (id) current = { key, id, startedAt: Date.now() };
  } catch {
    current = null;
  }
}

/** Moves the card on, only if it is this key's. */
export function updateCard(key: string, s: CardState): void {
  if (!LIVE_CARD_ON) return;
  const m = liveActivity();
  if (!m || !current || current.key !== key) return;
  try {
    if (Date.now() - current.startedAt > MAX_MS) return endCard(s);
    m.updateActivity(current.id, toState(s));
  } catch {
    /* the card was dismissed */
  }
}

/** Ends the card, with its last words. */
export function endCard(last?: CardState): void {
  const m = liveActivity();
  if (!m || !current) return;
  try {
    m.stopActivity(current.id, toState(last ?? { title: 'TapTurf' }));
  } catch {
    /* already gone */
  }
  current = null;
}

/**
 * For a screen following something live: the card appears when you leave the screen or put the app away while it is
 * live, follows every change the screen sees, and ends with the event. state null: nothing to say yet.
 */
export function useLiveCard(key: string | null, state: CardState | null, live: boolean, deepLinkUrl: string): void {
  const latest = useRef({ key, state, live, deepLinkUrl });
  useEffect(() => {
    latest.current = { key, state, live, deepLinkUrl };
    if (!key || !state) return;
    if (live) updateCard(key, state);
    else if (current?.key === key) endCard(state);
  }, [key, state, live, deepLinkUrl]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => {
      const l = latest.current;
      if (st === 'background' && l.key && l.state && l.live) showCard(l.key, l.state, l.deepLinkUrl);
    });
    return () => {
      sub.remove();
      // Left the screen while it is live: the card keeps it in view.
      const l = latest.current;
      if (l.key && l.state && l.live) showCard(l.key, l.state, l.deepLinkUrl);
    };
  }, []);
}
