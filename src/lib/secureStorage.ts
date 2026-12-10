import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

/**
 * Storage for the Supabase session, kept in the phone's secure store
 * (Keychain on iOS, Keystore-backed on Android), as the plan asks.
 *
 * A Supabase session is often larger than the ~2 KB SecureStore is happy
 * with, so a value is split into chunks: `<key>.n` holds the chunk count and
 * `<key>.0`, `<key>.1`, ... the pieces. On the web build (only used for
 * local screenshots) it falls back to localStorage.
 */
const CHUNK = 1800;

// SecureStore keys may only hold letters, numbers, ".", "-" and "_".
const safe = (key: string) => key.replace(/[^A-Za-z0-9._-]/g, '_');

async function getItem(key: string): Promise<string | null> {
  if (Platform.OS === 'web') return globalThis.localStorage?.getItem(key) ?? null;
  const k = safe(key);
  const n = Number(await SecureStore.getItemAsync(`${k}.n`));
  if (!n) return null;
  const parts: string[] = [];
  for (let i = 0; i < n; i++) {
    const part = await SecureStore.getItemAsync(`${k}.${i}`);
    if (part == null) return null;
    parts.push(part);
  }
  return parts.join('');
}

async function removeItem(key: string): Promise<void> {
  if (Platform.OS === 'web') {
    globalThis.localStorage?.removeItem(key);
    return;
  }
  const k = safe(key);
  const n = Number(await SecureStore.getItemAsync(`${k}.n`));
  for (let i = 0; i < n; i++) await SecureStore.deleteItemAsync(`${k}.${i}`);
  await SecureStore.deleteItemAsync(`${k}.n`);
}

async function setItem(key: string, value: string): Promise<void> {
  if (Platform.OS === 'web') {
    globalThis.localStorage?.setItem(key, value);
    return;
  }
  await removeItem(key);
  const k = safe(key);
  const n = Math.ceil(value.length / CHUNK);
  for (let i = 0; i < n; i++) await SecureStore.setItemAsync(`${k}.${i}`, value.slice(i * CHUNK, (i + 1) * CHUNK));
  await SecureStore.setItemAsync(`${k}.n`, String(n));
}

export const secureStorage = { getItem, setItem, removeItem };
