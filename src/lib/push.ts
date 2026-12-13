import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { router } from 'expo-router';
import { Platform } from 'react-native';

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

/** This phone stops getting pushes for the account (switch off, or before signing out). */
export async function turnPushOff(): Promise<void> {
  const token = await readKey(TOKEN_KEY);
  await writeKey(ON_KEY, '');
  if (!token) return;
  await api('/api/push/expo', { method: 'DELETE', auth: true, body: JSON.stringify({ token }) }).catch(() => null);
  await writeKey(TOKEN_KEY, '');
}

/** The app screen a notification's website page maps to. */
export function screenFor(url: unknown): string {
  if (typeof url !== 'string') return '/inbox';
  const game = /^\/game\/([0-9a-f-]{36})/i.exec(url)?.[1];
  if (game) return `/game/${game}`;
  // An auction's alerts (outbid, won a player, a sale, paused, back on, finished) open the auction.
  const auction = /^\/auction\/([a-z0-9]{12})(?:$|[/?#])/.exec(url)?.[1];
  if (auction) return `/auction/${auction}`;
  return '/inbox';
}

/** Tapping a notification opens its screen. Returns the unsubscribe. */
export function listenForTaps(): () => void {
  if (Platform.OS === 'web') return () => {};
  const sub = Notifications.addNotificationResponseReceivedListener((r) => {
    router.push(screenFor(r.notification.request.content.data?.url) as never);
  });
  return () => sub.remove();
}
