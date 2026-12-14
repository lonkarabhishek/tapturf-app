import * as Location from 'expo-location';
import { useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';

import { API_BASE } from '@/config';
import { readKey, writeKey } from '@/lib/store';

/**
 * The weather at the very top of Home (the site owner, 14 Dec 2026): a soft sun when it is clear, the sun behind
 * clouds when it is cloudy or grey, light rain when it rains, nothing at night or when it can't be told.
 *
 * Only when location is already allowed for TapTurf: it never asks. The phone's last known position, rounded to
 * 2 decimals (about 1 km), goes to tapturf.in's GET /api/weather, which asks MET Norway's free forecast for that
 * square (their terms: apps go through a caching server that names itself; credit "Weather data from MET Norway",
 * shown in Settings) and shares the answer for 30 minutes. Kept 30 minutes on the phone too. Any failure: no
 * weather, Home as always.
 *
 * WEATHER_ON stays false until the privacy page says this (with the website deploy of 15 Dec 2026).
 */
export const WEATHER_ON = false;
export const WEATHER_CREDIT = 'Weather data from MET Norway';

export type Sky = 'sun' | 'clouds' | 'rain' | null;

const KEY = 'tapturf_weather_v1';
const KEEP_MS = 30 * 60 * 1000;

/** MET Norway's symbol codes, read in plain sky words. Night (and anything unknown) is nothing. */
export function skyOf(symbol: string | null | undefined): Sky {
  if (!symbol) return null;
  if (/rain|drizzle|sleet|shower|thunder/.test(symbol)) return 'rain';
  if (/_night$/.test(symbol)) return null;
  if (/^(clearsky|fair)/.test(symbol)) return 'sun';
  if (/^(partlycloudy|cloudy|fog|snow)/.test(symbol)) return 'clouds';
  return null;
}

async function fetchSky(): Promise<Sky> {
  const perm = await Location.getForegroundPermissionsAsync();
  if (!perm.granted) return null;
  const last = await Location.getLastKnownPositionAsync({ maxAge: 6 * 3600 * 1000 });
  if (!last) return null;
  const lat = last.coords.latitude.toFixed(2);
  const lon = last.coords.longitude.toFixed(2);
  try {
    const kept = JSON.parse((await readKey(KEY)) || 'null') as { lat: string; lon: string; at: number; sky: Sky } | null;
    if (kept && kept.lat === lat && kept.lon === lon && Date.now() - kept.at < KEEP_MS) return kept.sky;
  } catch {
    /* nothing kept */
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const r = await fetch(`${API_BASE}/api/weather?lat=${lat}&lon=${lon}`, { headers: { Accept: 'application/json' }, signal: controller.signal });
    if (!r.ok) return null;
    const j = (await r.json()) as { symbol?: string | null };
    const sky = skyOf(j.symbol);
    await writeKey(KEY, JSON.stringify({ lat, lon, at: Date.now(), sky }));
    return sky;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** The sky over Home, or null (off, no permission, web, night, or not known). */
export function useSky(): Sky {
  const [sky, setSky] = useState<Sky>(null);
  useEffect(() => {
    if (!WEATHER_ON || Platform.OS === 'web') return;
    let live = true;
    const read = () =>
      void fetchSky()
        .then((s) => live && setSky(s))
        .catch(() => {});
    read();
    const sub = AppState.addEventListener('change', (st) => st === 'active' && read());
    return () => {
      live = false;
      sub.remove();
    };
  }, []);
  return sky;
}
