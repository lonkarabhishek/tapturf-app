import { useEffect, useState } from 'react';

import { whereAmI } from '@/lib/location';
import { readKey, writeKey } from '@/lib/store';
import { CITY_KEY } from '@/lib/turfList';
import { CITIES, type City } from '@/shared/cities';

/**
 * Where the Turfs tab looks from, shared by Explore and the search screen so a change in one shows in the other:
 * the phone's location (used for sorting only, never stored or sent beyond the website's own reads) or a city
 * (remembered on the phone). Starts from the location if already allowed (no prompt), else the city picked last.
 */

export type Source = { kind: 'gps'; lat: number; lng: number } | { kind: 'city'; city: City };
type State = { source: Source | null; starting: boolean };

let state: State = { source: null, starting: true };
let started = false;
const listeners = new Set<(s: State) => void>();

function set(next: State) {
  state = next;
  for (const l of listeners) l(next);
}

async function start() {
  if (started) return;
  started = true;
  const here = await whereAmI(false);
  if (here && here !== 'denied') return set({ source: { kind: 'gps', ...here }, starting: false });
  const id = await readKey(CITY_KEY);
  const city = CITIES.find((c) => c.id === id);
  set({ source: city ? { kind: 'city', city } : null, starting: false });
}

export function useTurfPlace(): State {
  const [s, setS] = useState(state);
  useEffect(() => {
    listeners.add(setS);
    void start();
    return () => {
      listeners.delete(setS);
    };
  }, []);
  return s;
}

export function pickCity(city: City) {
  void writeKey(CITY_KEY, city.id);
  set({ source: { kind: 'city', city }, starting: false });
}

/** Asks for the location (a prompt if not yet answered). */
export async function locateMe(): Promise<'ok' | 'denied' | 'failed'> {
  const here = await whereAmI(true);
  if (here === 'denied') return 'denied';
  if (!here) return 'failed';
  set({ source: { kind: 'gps', ...here }, starting: false });
  return 'ok';
}

export const centreOf = (s: Source) => (s.kind === 'gps' ? { lat: s.lat, lng: s.lng } : { lat: s.city.lat, lng: s.city.lng });
export const placeName = (s: Source) => (s.kind === 'gps' ? 'near you' : `in ${s.city.label}`);
