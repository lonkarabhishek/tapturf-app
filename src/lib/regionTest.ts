import * as Crypto from 'expo-crypto';
import { useEffect, useState, useSyncExternalStore } from 'react';

import { useSession } from '@/lib/auth';
import { abroadWith, deviceZone, isTesterId, type RegionTest } from '@/lib/region';
import { readKey, writeKey } from '@/lib/store';

/**
 * A test switch for the site owner alone (28 Dec 2026: "just for my account can u add the toggle for me to test india
 * vs outside of india"): Automatic (the phone's time zone, src/lib/region.ts), India, or Outside India. It changes what
 * his own phone shows and nothing else; nobody else sees it, and for anyone else, or signed out, it is Automatic.
 *
 * His account is known by a SHA-256 fingerprint of its id (a random id, so the fingerprint says nothing about it);
 * the id, his email and his number are not in the app. Display only: no permission rides on it.
 */
export type { RegionTest };

const KEY = 'tapturf_region_test_v1';

let choice: RegionTest = 'auto';
const subs = new Set<() => void>();
const tell = () => subs.forEach((f) => f());

void readKey(KEY).then((v) => {
  if ((v === 'india' || v === 'abroad') && v !== choice) {
    choice = v;
    tell();
  }
});

export function setRegionTest(t: RegionTest) {
  if (t === choice) return;
  choice = t;
  tell();
  void writeKey(KEY, t);
}

export function useRegionTest(): RegionTest {
  return useSyncExternalStore(
    (cb) => {
      subs.add(cb);
      return () => subs.delete(cb);
    },
    () => choice,
    () => 'auto',
  );
}

/** Signed in as the site owner: true; anyone else or signed out: false; undefined while the sign-in is still read. */
export function useTester(): boolean | undefined {
  const session = useSession();
  const id = session === undefined ? undefined : (session?.user?.id ?? null);
  const [known, setKnown] = useState<{ id: string | null; ok: boolean } | null>(null);
  useEffect(() => {
    if (id === undefined) return;
    let live = true;
    void isTesterId(id, (s) => Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, s))
      .catch(() => false)
      .then((ok) => live && setKnown({ id, ok }));
    return () => {
      live = false;
    };
  }, [id]);
  if (id === undefined || !known || known.id !== id) return undefined;
  return known.ok;
}

/** What the tab bar asks: outside India? His choice when he is signed in, else the phone's time zone. */
export function useAbroad(): boolean {
  const tester = useTester();
  const test = useRegionTest();
  const [zone] = useState(deviceZone);
  // Signed out, or someone else: a choice left on this phone goes back to Automatic.
  useEffect(() => {
    if (tester === false && test !== 'auto') setRegionTest('auto');
  }, [tester, test]);
  return abroadWith(zone, tester ? test : 'auto');
}
