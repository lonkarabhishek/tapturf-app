import { API_BASE } from '@/config';
import { supabase } from '@/lib/supabase';
import { readKey, writeKey } from '@/lib/store';

/**
 * Counts the website keeps only from its own pages (the site owner, 14 Dec 2026, "Yes to all 3": app requests count
 * too): slot asks (/api/slot-ask) and live score and tournament views (/api/live|tournament/<code>/views). Those routes
 * read Origin to tell their own pages from anything else (lib/live/views.ts viewFromPage); the app is TapTurf's own,
 * so it says so. Each is fire and forget and never changes what the screen shows. No account is sent where the
 * website sends none.
 */
function post(path: string, body: unknown): void {
  void fetch(`${API_BASE}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'https://www.tapturf.in' },
    body: JSON.stringify(body),
  }).catch(() => {});
}

/** The "Ask for a slot" sheet's ask, as the website stores it (turf, day, start, length, sport, players; no message). */
export function countSlotAsk(a: { turf: string; date: string; hour: number; minute: number; minutes: number; sport: string | null; players: number | null }): void {
  void supabase()
    .auth.getSession()
    .then(({ data }) => {
      post('/api/slot-ask', {
        turf: a.turf,
        date: a.date,
        hour: a.hour,
        ...(a.minute ? { minute: a.minute } : {}),
        minutes: a.minutes,
        ...(a.sport ? { sport: a.sport } : {}),
        ...(a.players ? { players: a.players } : {}),
        signed: !!data.session,
      });
    })
    .catch(() => {});
}

const SEEN_KEY = 'tapturf_views_seen_v1';
const counted = new Set<string>();

/** One view of a live score or tournament page per app run; unique the first time this phone opens that link. */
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
      const key = `${kind}:${code}`;
      const unique = !seen.includes(key);
      if (unique) void writeKey(SEEN_KEY, JSON.stringify([key, ...seen].slice(0, 300)));
      const v = Array.from({ length: 16 }, () => '0123456789abcdef'[Math.floor(Math.random() * 16)]).join('');
      post(`/api/${kind}/${code}/views`, { unique, v });
    })
    .catch(() => {});
}
