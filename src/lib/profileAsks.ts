import { Alert } from 'react-native';

import { openPhoneSheet } from '@/components/phone-sign-in';
import { currentAuth } from '@/lib/auth';
import { fetchProfile, type Profile } from '@/lib/me';
import { readKey, writeKey } from '@/lib/store';

/**
 * The one-time asks after a sign-in (the site owner, 14 Dec 2026): a Google or Apple account is asked once for its
 * phone number (checked with an OTP); a phone account is asked once to add its email with Google. "No thanks" is kept
 * per account on this phone and Home then shows a "Complete your profile" card instead (src/components/complete-profile.tsx).
 * The email ask waits until the website has the app's add-Google route (emailLinkReady), so nothing is offered that
 * cannot be finished.
 */
type Asked = { phone?: 'done' | 'later'; email?: 'done' | 'later'; hideUntil?: number };
const KEY = 'tapturf_profile_asks_v1';

async function all(): Promise<Record<string, Asked>> {
  try {
    const o = JSON.parse((await readKey(KEY)) || '{}') as unknown;
    return o && typeof o === 'object' ? (o as Record<string, Asked>) : {};
  } catch {
    return {};
  }
}
export async function askedFor(uid: string): Promise<Asked> {
  return (await all())[uid] ?? {};
}
export async function noteAsked(uid: string, patch: Asked): Promise<void> {
  const a = await all();
  a[uid] = { ...(a[uid] ?? {}), ...patch };
  await writeKey(KEY, JSON.stringify(a));
}

/** Whether the website has the app's add-Google route yet (task for the next website deploy). */
export async function emailLinkReady(): Promise<boolean> {
  return false;
}

export type Missing = { phone: boolean; email: boolean };
export async function missingOf(p: Profile): Promise<Missing> {
  return { phone: !p.phone && p.phoneSettable, email: !p.email && !p.googleEmail && p.googleLinkable && (await emailLinkReady()) };
}

let running = false;
/** After a sign-in: ask once, a few seconds in, for what the account is missing. */
export async function askAfterSignIn(): Promise<void> {
  if (running) return;
  running = true;
  try {
    const auth = await currentAuth();
    if (!auth) return;
    const r = await fetchProfile();
    if (!r.ok) return;
    const miss = await missingOf(r.data);
    const asked = await askedFor(auth.userId);
    if (miss.phone && !asked.phone) {
      const yes = await new Promise<boolean>((resolve) =>
        Alert.alert('Add your phone number?', 'Log in with an OTP too, and let turfs and hosts know it is really you. Only you see your number.', [
          { text: 'No thanks', style: 'cancel', onPress: () => resolve(false) },
          { text: 'Add number', onPress: () => resolve(true) },
        ]),
      );
      const done = yes && (await openPhoneSheet('add'));
      await noteAsked(auth.userId, { phone: done ? 'done' : 'later' });
    }
  } finally {
    running = false;
  }
}
