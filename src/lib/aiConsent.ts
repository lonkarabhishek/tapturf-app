import { Alert, Platform } from 'react-native';

import { readKey, writeKey } from '@/lib/store';

/**
 * Permission to send what you give TapTurf's AI features to Anthropic, asked before the first time
 * (Apple's App Review Guideline 5.1.2(i): say where personal data goes, third-party AI included, and get
 * explicit permission first). One answer on this phone covers Ask TapTurf and the photo checks; Settings
 * has the switch to take it back, and the next use asks again. Nothing is sent before Allow.
 */

const KEY = 'tapturf_ai_consent_v1';

export type AiUse = 'ask' | 'photo' | 'turf-photos';

export const AI_COPY = {
  title: 'TapTurf uses Anthropic’s AI',
  ask: 'To answer your question, the last few questions in this chat (this one too), your city or location if you shared it, and what this page shows are sent to TapTurf and read by Claude, an AI made by Anthropic. Your name, phone number and email are not sent. Answers can be wrong.',
  photo: 'Before your photo shows, TapTurf sends it to Claude, an AI made by Anthropic, to check it is not offensive. Anthropic does not get your name, phone number or email.',
  'turf-photos': 'Before your photos show, TapTurf sends them to Claude, an AI made by Anthropic, to check each one shows the turf. Anthropic does not get your name, phone number or email.',
  more: 'You can turn this off in Settings, under Privacy and terms. Our privacy policy says more.',
  setting: 'Use Anthropic’s AI',
  settingBody: 'For Ask TapTurf and the checks on photos you upload. Off: TapTurf asks before it sends anything.',
} as const;

let cached: boolean | null = null;

export async function aiConsentGiven(): Promise<boolean> {
  if (cached !== null) return cached;
  cached = (await readKey(KEY)) === 'yes';
  return cached;
}

export async function setAiConsent(on: boolean): Promise<void> {
  cached = on;
  await writeKey(KEY, on ? 'yes' : '');
}

/**
 * The yes, asked here when it was not given yet: a native alert on the phones (the web build, used only for
 * tests, asks with the browser's confirm). True once allowed; false and nothing sent on Not now.
 */
export async function askAiConsent(use: Exclude<AiUse, 'ask'>): Promise<boolean> {
  if (await aiConsentGiven()) return true;
  const body = `${AI_COPY[use]}\n\n${AI_COPY.more}`;
  const yes = await (Platform.OS === 'web'
    ? Promise.resolve(!!globalThis.confirm?.(`${AI_COPY.title}\n\n${body}`))
    : new Promise<boolean>((done) =>
        Alert.alert(AI_COPY.title, body, [
          { text: 'Not now', style: 'cancel', onPress: () => done(false) },
          { text: 'Allow', onPress: () => done(true) },
        ]),
      ));
  if (yes) await setAiConsent(true);
  return yes;
}
