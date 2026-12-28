import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { router } from 'expo-router';
import { Alert, Platform } from 'react-native';

import { api } from '@/lib/api';
import { readKey, writeKey } from '@/lib/store';

/**
 * Push notifications on the phone (website branch claude/expo-push-*,
 * not live yet). The phone asks Expo for a push token and sends it to
 * POST /api/push/expo for the signed-in account; the website sends each
 * new alert (join requests, replies, game changes) through Expo. Signing
 * out or switching it off sends DELETE so this phone stops getting them.
 *
 * Expo Go cannot get a push token on Android, and on iOS it is limited, so
 * real pushes need a development or store build. Until the website part is
 * deployed and its database file applied, the server answers that it is not
 * ready and the switch says so.
 */

const ON_KEY = 'tapturf_push_on_v1';
const TOKEN_KEY = 'tapturf_push_token_v1';

export type PushResult = 'on' | 'denied' | 'unsupported' | 'not_ready' | 'signin' | 'failed';

/** Shown while the app is open too, as a banner. */
Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

export const pushWanted = async () => (await readKey(ON_KEY)) === '1';

const inExpoGo = () => Constants.executionEnvironment === ExecutionEnvironment.StoreClient;

/** Turn push on for this phone and the signed-in account. Asks the phone's permission. */
export async function turnPushOn(): Promise<PushResult> {
  if (Platform.OS === 'web') return 'unsupported';
  const now = await Notifications.getPermissionsAsync();
  const perm = now.granted ? now : await Notifications.requestPermissionsAsync();
  if (!perm.granted) return 'denied';
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', { name: 'TapTurf', importance: AndroidImportance.HIGH }).catch(() => {});
  }
  let token: string;
  try {
    const projectId = (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId;
    token = (await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined)).data;
  } catch {
    return inExpoGo() ? 'unsupported' : 'failed';
  }
  const r = await api('/api/push/expo', { method: 'POST', auth: true, body: JSON.stringify({ token, platform: Platform.OS }) });
  if (!r.ok) return r.status === 401 ? 'signin' : r.status === 404 || r.status === 503 ? 'not_ready' : 'failed';
  await writeKey(TOKEN_KEY, token);
  await writeKey(ON_KEY, '1');
  return 'on';
}

/**
 * This phone stops getting pushes for the account. keepWish: signing out (the next person to sign in on this phone
 * must not get this account's alerts), but the person's own choice stays, so signing back in turns them on again
 * (resumePush). The Settings switch and an account waiting to be deleted forget it.
 */
export async function turnPushOff(keepWish = false): Promise<void> {
  const token = await readKey(TOKEN_KEY);
  if (!keepWish) await writeKey(ON_KEY, '');
  if (!token) return;
  await api('/api/push/expo', { method: 'DELETE', auth: true, body: JSON.stringify({ token }) }).catch(() => null);
  await writeKey(TOKEN_KEY, '');
}

const ASKED_KEY = 'tapturf_push_asked_v1';
const LAST_TAP_KEY = 'tapturf_push_last_tap_v1';

/**
 * Signed in: notifications back on when this phone wanted them (after a sign-out and sign-in, or a new sign-in on a
 * reinstalled app with the permission still given), without asking again. With no choice made yet on this phone,
 * the caller asks once (pushNeverAsked). Never asks the phone's permission by itself.
 */
export async function resumePush(): Promise<void> {
  if (Platform.OS === 'web' || !(await pushWanted())) return;
  const perm = await Notifications.getPermissionsAsync().catch(() => null);
  if (!perm?.granted) return;
  // Registering again is cheap and safe: the server keeps one row per token, and moves it to this account.
  await turnPushOn().catch(() => null);
}

/** True once per phone: no choice made yet and never asked. */
export async function pushNeverAsked(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  if ((await readKey(ON_KEY)) === '1' || (await readKey(ASKED_KEY)) === '1') return false;
  return true;
}
export const markPushAsked = () => writeKey(ASKED_KEY, '1');

/**
 * The app screen a tapped notification opens. Auction alerts open their auction; everything else (a join request, a
 * request let in or declined, a game's change) opens Requests and alerts, which lands on Requests when someone waits
 * for an answer, else on Alerts (src/app/inbox.tsx).
 */
export function screenFor(url: unknown, title?: unknown): string {
  if (typeof url === 'string') {
    const auction = /^\/auction\/([a-z0-9]{12})(?:$|[/?#])/.exec(url)?.[1];
    if (auction) return `/auction/${auction}`;
    // An invitation opens its game, where "I'm in" is (his ask, 15 Dec 2026: "When players are invited for a match
    // make sure they get the notification"). The push carries only its url, so it is known by the website's own title.
    const game = /^\/game\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:$|[/?#])/i.exec(url)?.[1];
    if (game && title === INVITE_TITLE) return `/game/${game.toLowerCase()}`;
  }
  // The morning reminder to mark free hours (20270201_slot_push.sql): its push carries no turf, so the Schedule opens on
  // the venue picked last. Known by its title, as an invitation is.
  if (title === SLOT_TITLE || title === `[Test] ${SLOT_TITLE}`) return '/open-slots';
  return '/inbox';
}

/** The title the website gives an invitation (private.game_notify in 20261211_game_invites.sql). */
const INVITE_TITLE = "You're invited";
/** The title of the morning reminder to mark free hours (private.slot_push_words in 20270201_slot_push.sql). */
const SLOT_TITLE = "Mark today's free hours";

const NUDGE_KEY = 'tapturf_push_nudge_v1';
const NUDGE_EVERY_MS = 14 * 24 * 3600 * 1000;
const NUDGE_WORDS = {
  ready: 'Hosts nearby can now invite you to their games. Turn on notifications to hear about an invite right away, not the next time you open TapTurf.',
} as const;

/**
 * Asks once in a while (14 days at most) to turn notifications on where they matter, as after saying you're ready to
 * play: hosts invite ready players, and an invitation only reaches a phone with notifications on. Never on the web,
 * never when they are on already.
 */
export async function askPushFor(why: 'ready'): Promise<void> {
  if (Platform.OS === 'web' || (await pushWanted())) return;
  const last = Number((await readKey(NUDGE_KEY)) || 0);
  if (Date.now() - last < NUDGE_EVERY_MS) return;
  await writeKey(NUDGE_KEY, String(Date.now()));
  const body = NUDGE_WORDS[why];
  Alert.alert('Get invites on this phone?', body, [
    { text: 'Not now', style: 'cancel' },
    { text: 'Turn on', onPress: () => void turnPushOn().then(sayPush) },
  ]);
}

/** What turning on said, in a line, when it did not work. */
export function sayPush(r: PushResult) {
  if (r === 'denied') Alert.alert('Notifications are off for TapTurf', "Turn them on in your phone's Settings, under TapTurf, then try again.");
  else if (r === 'unsupported') Alert.alert('Not in this version', 'Notifications work in the TapTurf app from the App Store or Play Store.');
  else if (r !== 'on') Alert.alert('Could not turn on notifications', 'Try again in a moment.');
}

/** Tapping a notification opens its screen, also when the tap launched the app from closed. Returns the unsubscribe. */
export function listenForTaps(): () => void {
  if (Platform.OS === 'web') return () => {};
  const open = (r: Notifications.NotificationResponse | null) => {
    if (!r || r.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
    void writeKey(LAST_TAP_KEY, r.notification.request.identifier);
    router.push(screenFor(r.notification.request.content.data?.url, r.notification.request.content.title) as never);
  };
  // The tap that opened the app from closed comes before this listener exists: read it once.
  // Kept by the phone after it is handled, so it is opened only once (remembered by the notification's id).
  void Notifications.getLastNotificationResponseAsync()
    .then(async (r) => {
      if (!r) return;
      const id = r.notification.request.identifier;
      if ((await readKey(LAST_TAP_KEY)) === id) return;
      await writeKey(LAST_TAP_KEY, id);
      setTimeout(() => open(r), 400);
    })
    .catch(() => {});
  const sub = Notifications.addNotificationResponseReceivedListener(open);
  return () => sub.remove();
}
