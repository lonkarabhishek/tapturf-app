import Constants from 'expo-constants';
import { Platform } from 'react-native';

import { API_BASE } from '@/config';
import { currentAuth } from '@/lib/auth';
import { readKey, writeKey } from '@/lib/store';
import { supabase } from '@/lib/supabase';
import { auctionViewsOf, noteView, toViewCount, type ViewCount } from '@/lib/views';

/**
 * Counts the website keeps only from its own pages (the site owner, 14 Dec 2026, "Yes to all 3": app requests count
 * too): slot asks (/api/slot-ask) and live score and tournament views (/api/live|tournament/<code>/views). Those routes
 * read Origin to tell their own pages from anything else (lib/live/views.ts viewFromPage); the app is TapTurf's own,
 * so it says so. Each is fire and forget and never changes what the screen shows. No account is sent where the
 * website sends none.
 */
/**
 * The app says what it is. Without this an Android phone's requests go out as "okhttp/4.x", which the website's bot
 * rule (lib/live/views.ts isBotAgent) reads as a script, so no view from an Android phone was ever counted.
 */
const APP_AGENT = `TapTurf-App/${Constants.expoConfig?.version ?? '1'} (${Platform.OS})`;

function post(path: string, body: unknown): void {
  void fetch(`${API_BASE}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'https://www.tapturf.in', 'User-Agent': APP_AGENT },
    body: JSON.stringify(body),
  }).catch(() => {});
}

/** The "Ask for a slot" sheet's ask, as the website stores it (turf, day, start, length, sport, players; no message). */
export function countSlotAsk(a: { turf: string; date: string; hour: number; minute: number; minutes: number; sport: string | null; players: number | null }): void {
  void currentAuth()
    .then((auth) => {
      post('/api/slot-ask', {
        turf: a.turf,
        date: a.date,
        hour: a.hour,
        ...(a.minute ? { minute: a.minute } : {}),
        minutes: a.minutes,
        ...(a.sport ? { sport: a.sport } : {}),
        ...(a.players ? { players: a.players } : {}),
        signed: !!auth,
      });
    })
    .catch(() => {});
}

const SEEN_KEY = 'tapturf_views_seen_v1';
const counted = new Set<string>();

/** One view of a live score or tournament page per app run; unique the first time this phone opens that link on an
 * India day, as the website counts a browser's (src/lib/views.ts noteView). */
export function countPageView(kind: 'live' | 'tournament', code: string): void {
  if (!/^[a-z0-9]{6,16}$/.test(code) || counted.has(`${kind}:${code}`)) return;
  counted.add(`${kind}:${code}`);
  void readKey(SEEN_KEY)
    .then((raw) => {
      let seen: string[] = [];
      try {
        seen = (JSON.parse(raw || '[]') as unknown[]).filter((x): x is string => typeof x === 'string');
      } catch {
        seen = [];
      }
      const note = noteView(seen, kind, code, Date.now());
      const unique = note.unique;
      if (unique) void writeKey(SEEN_KEY, JSON.stringify(note.seen));
      const v = Array.from({ length: 16 }, () => '0123456789abcdef'[Math.floor(Math.random() * 16)]).join('');
      post(`/api/${kind}/${code}/views`, { unique, v });
    })
    .catch(() => {});
}

/** The count to show (GET, cached 30 s by the website), or null when there is none. */
export async function fetchViews(kind: 'live' | 'tournament', code: string): Promise<ViewCount | null> {
  if (!/^[a-z0-9]{6,16}$/.test(code)) return null;
  try {
    const r = await fetch(`${API_BASE}/api/${kind}/${code}/views`, { headers: { 'User-Agent': APP_AGENT } });
    return r.ok ? toViewCount(await r.json()) : null;
  } catch {
    return null;
  }
}

/** An auction's views since 5 Dec 2026 (src/lib/views.ts auctionViewsOf), read with the anon key; null when none came. */
export async function fetchAuctionViews(code: string): Promise<number | null> {
  if (!/^[a-z0-9]{12}$/.test(code)) return null;
  try {
    const { data, error } = await supabase().rpc('auction_views', { p_codes: [code] });
    return error ? null : auctionViewsOf(data, code);
  } catch {
    return null;
  }
}
