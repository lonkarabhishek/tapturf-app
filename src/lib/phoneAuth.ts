import AsyncStorage from '@react-native-async-storage/async-storage';
import { deleteApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import * as FA from 'firebase/auth';
import { Platform } from 'react-native';

import { API_BASE } from '@/config';

/**
 * Phone (OTP) sign-in, as the website does it (inventory Part 6 #2): Firebase Phone Auth on the website's own Firebase
 * project, then POST /api/account/me with the Firebase ID token; the server finds or makes the TapTurf account for that
 * verified +91 number. So someone who signed up on tapturf.in with their number lands in the same account here.
 *
 * Firebase asks for a reCAPTCHA before it sends a code. On the website that is an invisible one on the page; in the
 * app it is a small web page shown in a sheet (src/components/recaptcha-sheet.tsx) whose token is handed to Firebase
 * through the verifier below (the SDK's own reCAPTCHA v2 path: { type: 'recaptcha', verify() }).
 *
 * The web config is the website's, which it ships to every browser (lib/firebase/client.ts); it is not a secret.
 */
export const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyDQE1iEsJXZqqHLJw5WrtjkD5A0vwpvwxY',
  authDomain: 'tapturf.firebaseapp.com',
  projectId: 'tapturf',
  storageBucket: 'tapturf.firebasestorage.app',
  messagingSenderId: '22698492266',
  appId: '1:22698492266:web:3592ce331900ba64ea2513',
};

let mainAuth: FA.Auth | null = null;

/** The app's own Firebase sign-in (kept on the phone between launches). */
export function phoneAuth(): FA.Auth {
  if (mainAuth) return mainAuth;
  const app = getApps().find((a) => a.name === '[DEFAULT]') ?? initializeApp(FIREBASE_CONFIG);
  mainAuth = makeAuth(app, true);
  return mainAuth;
}

function makeAuth(app: FirebaseApp, keep: boolean): FA.Auth {
  // The React Native build of firebase/auth has getReactNativePersistence; the web build (the app's web preview) does not.
  const rnPersist = (FA as unknown as { getReactNativePersistence?: (s: typeof AsyncStorage) => FA.Persistence }).getReactNativePersistence;
  const persistence = !keep ? FA.inMemoryPersistence : Platform.OS !== 'web' && rnPersist ? rnPersist(AsyncStorage) : FA.browserLocalPersistence;
  try {
    const a = FA.initializeAuth(app, { persistence });
    a.languageCode = 'en';
    return a;
  } catch {
    return FA.getAuth(app);
  }
}

/** A reCAPTCHA token from the sheet, as the Firebase SDK's verifier. */
export function recaptchaVerifier(getToken: () => Promise<string>): FA.ApplicationVerifier {
  return { type: 'recaptcha', verify: getToken, _reset: () => {} } as unknown as FA.ApplicationVerifier;
}

/** A 10-digit Indian mobile, or null. Accepts spaces, +91 or a leading 0. */
export function indianMobile(input: string): string | null {
  const d = input.replace(/\D/g, '').replace(/^(91|0)(?=\d{10}$)/, '');
  return /^[6-9]\d{9}$/.test(d) ? d : null;
}

/** Firebase's errors in the website's words. */
export function otpError(e: unknown): string {
  const code = (e as { code?: string })?.code ?? '';
  if (code.includes('invalid-verification-code')) return "That code didn't work. Please try again.";
  if (code.includes('code-expired')) return 'Your code has expired. Send a new one.';
  if (code.includes('too-many-requests')) return 'Too many tries from this phone. Wait a while and try again.';
  if (code.includes('invalid-phone-number')) return 'Enter a valid 10-digit phone number';
  if (code.includes('quota-exceeded')) return 'TapTurf has sent too many codes today. Try again later.';
  if (code.includes('network')) return 'No connection. Check it and try again.';
  return "Couldn't send the code. Please try again.";
}

/** Step 1: send the code. Returns Firebase's verification id. */
export async function sendCode(mobile10: string, verifier: FA.ApplicationVerifier, auth: FA.Auth = phoneAuth()): Promise<string> {
  return new FA.PhoneAuthProvider(auth).verifyPhoneNumber(`+91${mobile10}`, verifier);
}

/** Step 2: the code. Signs this Firebase auth in and returns its ID token. */
export async function confirmCode(verificationId: string, code: string, auth: FA.Auth = phoneAuth()): Promise<string> {
  const cred = FA.PhoneAuthProvider.credential(verificationId, code.trim());
  const r = await FA.signInWithCredential(auth, cred);
  return r.user.getIdToken();
}

/** The phone sign-in's ID token now (refreshed by Firebase when old), or null. */
export async function phoneToken(): Promise<string | null> {
  const u = phoneAuth().currentUser;
  return u ? u.getIdToken().catch(() => null) : null;
}

export function onPhoneUser(cb: (signedIn: boolean) => void): () => void {
  return FA.onAuthStateChanged(phoneAuth(), (u) => cb(!!u));
}

export async function phoneSignOut(): Promise<void> {
  await FA.signOut(phoneAuth()).catch(() => {});
}

export type AccountAnswer = { ok: true; profile: Record<string, unknown>; created: boolean } | { name: true; wasUsed: boolean } | { conflict: true } | { error: string };

/** The website's POST /api/account/me with the phone sign-in's token: { name } only when it asked for one. */
export async function phoneAccount(token: string, name?: string): Promise<AccountAnswer> {
  try {
    const res = await fetch(`${API_BASE}/api/account/me`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(name ? { name } : {}),
    });
    const b = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    if (res.ok && b && typeof b.profile === 'object' && b.profile) return { ok: true, profile: b.profile as Record<string, unknown>, created: b.created === true };
    if (res.status === 422 && b?.error === 'name') return { name: true, wasUsed: b.wasUsed === true };
    if (b?.error === 'conflict') return { conflict: true };
    return { error: "Couldn't reach TapTurf. Check your connection and try again." };
  } catch {
    return { error: "Couldn't reach TapTurf. Check your connection and try again." };
  }
}

/**
 * A proof for adding a number to a Google or Apple account (inventory Part 6 #8: POST /api/account/phone { proof }):
 * the ID token of a fresh OTP, taken on a throwaway Firebase instance so the app's own sign-in never changes.
 */
export async function proofAuth(): Promise<{ auth: FA.Auth; done: () => Promise<void> }> {
  const app = initializeApp(FIREBASE_CONFIG, `phone-add-${Date.now()}`);
  const auth = makeAuth(app, false);
  return { auth, done: () => deleteApp(app).catch(() => {}) };
}
