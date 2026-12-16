import { normalRepeat, type Repeat } from '@/shared/games/repeat';
import { api } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import { markStep } from '@/lib/started';

/**
 * Hosting a game, as the website's create flow does it (components/game/
 * CreateGameFlow.tsx, lib/games/payload.ts parseCreate): POST /api/games
 * with the sign-in, at a TapTurf turf (turf_id) or a venue the host types
 * in, never both. The server checks every field again.
 */

export const HOST_SPORTS = [
  { name: 'Cricket', max: 22 },
  { name: 'Box Cricket', max: 12 },
  { name: 'Football', max: 14 },
  { name: '5v5 Football', max: 10 },
  { name: 'Basketball', max: 10 },
  { name: 'Tennis', max: 4 },
  { name: 'Pickleball', max: 4 },
  { name: 'Badminton', max: 4 },
] as const;

export type Skill = 'all' | 'beginner' | 'intermediate' | 'advanced';
export const MAX_PLAYERS = 50;
export const MAX_PRICE = 10_000;
export const NOTES_MAX = 500;

export type TurfPick = { id: string; name: string; area: string | null; city: string | null };
export type TypedVenue = { name: string; address: string; area: string; city: string };

export type HostGame = {
  sport: string;
  skill: Skill;
  maxPlayers: number;
  date: string;
  start: string;
  end: string;
  price: number;
  notes: string;
  booked: boolean;
  place: { turf: TurfPick } | { venue: TypedVenue };
};

/** TapTurf turfs by name or address, as the website's turf search (active ones, at most 20). */
export async function searchTurfs(query: string, claimedOnly = false): Promise<TurfPick[]> {
  const q = query.replace(/[%_\\(),"'.*]/g, '').trim();
  if (q.length < 2) return [];
  // Browsing (the global search) shows claimed turfs only, as the Turfs tab does; picking a game's venue searches them all.
  let req = supabase().from('turfs').select('id, name, area, city').eq('is_active', true);
  if (claimedOnly) req = req.eq('claimed', true);
  const { data } = await req.or(`name.ilike.%${q}%,address.ilike.%${q}%`).order('name').limit(20);
  return (data ?? []) as TurfPick[];
}

const FIELD_WORDS: Record<string, string> = {
  date: 'Pick a day from today to a year ahead.',
  start_time: 'Pick a start time.',
  end_time: 'Pick an end time.',
  max_players: `Players must be 2 to ${MAX_PLAYERS}.`,
  price_per_player: `Price must be ₹0 to ₹${MAX_PRICE.toLocaleString('en-IN')}.`,
  description: `Notes can be at most ${NOTES_MAX} characters.`,
  turf_id: 'Pick the turf again.',
  venue_name: 'Check the venue name: 2 to 80 characters, no phone numbers, emails or links.',
  venue_address: 'Check the address: 5 to 200 characters, no phone numbers, emails or links.',
  venue_area: 'Check the area: no phone numbers, emails or links.',
  venue_city: 'Check the city.',
  sport: 'Pick a sport.',
  repeat: 'Check how the game repeats.',
  rule: 'Check how the game repeats.',
  interval: 'Pick every 1 to 4 weeks.',
  days: 'Pick at least one day of the week.',
  month: 'Pick how the game repeats each month again.',
  ends: 'Check when the repeat ends: it needs at least 2 games within a year.',
};

const REASON_WORDS: Record<string, string> = {
  many: 'You have 3 repeating games running already. Stop one on the website first, or post this as a one-off.',
  not_ready: 'Repeating games are not on yet. Post this as a one-off.',
  venue_off: 'TapTurf does not take typed venues yet. Pick a TapTurf turf.',
  venue: 'That turf cannot take games right now. Pick another.',
};

/** Posts the game. ok: its id. */
/**
 * Posts the game. ok: its id. With a repeat it goes to POST /api/game-series (the website's repeats,
 * lib/games/repeat.ts): the first games go up at once and the website's daily job keeps it 4 weeks ahead;
 * ok is then the first game's id.
 */
export async function hostGame(g: HostGame, repeat?: Repeat | null): Promise<{ ok: true; id: string } | { ok: false; login: boolean; error: string }> {
  const place =
    'turf' in g.place
      ? { turf_id: g.place.turf.id }
      : {
          venue_name: g.place.venue.name.trim(),
          venue_address: g.place.venue.address.trim(),
          ...(g.place.venue.area.trim() ? { venue_area: g.place.venue.area.trim() } : {}),
          venue_city: g.place.venue.city.trim(),
        };
  const body = {
    ...place,
    sport: g.sport,
    skill_level: g.skill,
    max_players: g.maxPlayers,
    date: g.date,
    start_time: g.start,
    end_time: g.end,
    price_per_player: g.price,
    description: g.notes.trim() || null,
    turf_booked: g.booked,
    host_phone: '',
  };
  const r = repeat
    ? await api<{ r?: string; game?: { id?: unknown }; games?: { id?: unknown }[] }>('/api/game-series', { method: 'POST', body: JSON.stringify({ game: body, repeat: normalRepeat(repeat) }), auth: true })
    : await api<{ r?: string; game?: { id?: unknown }; games?: { id?: unknown }[] }>('/api/games', { method: 'POST', body: JSON.stringify(body), auth: true });
  if (r.ok) {
    const id = repeat ? r.body?.games?.[0]?.id : r.body?.game?.id;
    if (typeof id === 'string') markStep('game');
    return typeof id === 'string' ? { ok: true, id } : { ok: false, login: false, error: 'The game was made, but TapTurf did not say which. Check the Me tab.' };
  }
  if (r.status === 401) return { ok: false, login: true, error: 'Sign in again to host a game.' };
  const field = r.field;
  return {
    ok: false,
    login: false,
    error: (field && FIELD_WORDS[field]) || (r.reason && REASON_WORDS[r.reason]) || (r.error && r.error.length > 12 ? r.error : 'TapTurf could not save the game. Check the details and try again.'),
  };
}

/** "HH:MM" plus minutes, kept within the day (at most 23:59). */
export function addMinutes(t: string, mins: number): string {
  const [h, m] = t.split(':').map(Number);
  const total = Math.min(23 * 60 + 59, h * 60 + m + mins);
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

// ── The host's own game ─────────────────────────────────────────────────

export const UPDATE_CHARS = 300;

const REFUSAL_WORDS: Record<string, string> = {
  not_host: 'Only the host can do this.',
  gone: 'This game is not on TapTurf any more.',
  closed: 'This game is over or called off already.',
  updates_off: 'TapTurf does not take updates yet.',
  updates_full: 'This game has 20 updates, the most it can have.',
};

const why = (r: { status: number; error: string; reason?: string }) =>
  r.status === 401 ? 'Sign in again first.' : (r.reason && REFUSAL_WORDS[r.reason]) || REFUSAL_WORDS[r.error] || (r.error.length > 12 ? r.error : 'TapTurf could not do that. Try again.');

/** Post an update to the game (its players and waiting requests are told). */
export async function postUpdate(gameId: string, text: string): Promise<{ ok: true; notified: number } | { ok: false; error: string }> {
  const t = text.trim();
  if (!t || t.length > UPDATE_CHARS) return { ok: false, error: `An update is 1 to ${UPDATE_CHARS} characters.` };
  const r = await api<{ notified?: number }>(`/api/games/${encodeURIComponent(gameId)}/updates`, { method: 'POST', body: JSON.stringify({ text: t }), auth: true });
  return r.ok ? { ok: true, notified: typeof r.body?.notified === 'number' ? r.body.notified : 0 } : { ok: false, error: why(r) };
}

/** Call the game off (its players are told). */
export async function callOff(gameId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const r = await api(`/api/games/${encodeURIComponent(gameId)}/cancel`, { method: 'POST', body: '{}', auth: true });
  return r.ok ? { ok: true } : { ok: false, error: why(r) };
}

// ── Repeats (the website's GET /api/game-series and POST /api/game-series/<id>/stop) ──

export type MySeries = { id: string; sport: string; repeat: Repeat; startsOn: string; start: string; end: string; active: boolean; upcoming: number; unstarted: number; nextId: string | null };

export async function fetchMySeries(): Promise<MySeries[] | null> {
  const r = await api<{ ready?: boolean; series?: unknown[] }>('/api/game-series', { auth: true });
  if (!r.ok || !r.body?.ready) return null;
  return (r.body.series ?? [])
    .map((x) => x as Record<string, unknown>)
    .filter((x) => typeof x.id === 'string' && x.rule && x.ends && typeof x.starts_on === 'string')
    .map((x) => {
      const next = x.next as { id?: unknown } | null | undefined;
      return {
        id: x.id as string,
        sport: typeof x.sport === 'string' ? x.sport : 'Game',
        repeat: { rule: x.rule, ends: x.ends } as Repeat,
        startsOn: x.starts_on as string,
        start: typeof x.start_time === 'string' ? x.start_time : '',
        end: typeof x.end_time === 'string' ? x.end_time : '',
        active: x.active === true,
        upcoming: typeof x.upcoming === 'number' ? x.upcoming : 0,
        unstarted: typeof x.unstarted === 'number' ? x.unstarted : 0,
        nextId: next && typeof next.id === 'string' ? next.id : null,
      };
    });
}

/** cancel: also call off its games that have not started (their players are told). */
export async function stopSeries(id: string, cancel: boolean): Promise<{ ok: true; cancelled: number } | { ok: false; error: string }> {
  const r = await api<{ cancelled?: number }>(`/api/game-series/${encodeURIComponent(id)}/stop`, { method: 'POST', auth: true, body: JSON.stringify({ cancel }) });
  if (r.ok) return { ok: true, cancelled: typeof r.body?.cancelled === 'number' ? r.body.cancelled : 0 };
  return { ok: false, error: why(r) };
}
