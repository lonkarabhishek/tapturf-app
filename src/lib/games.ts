import { supabase } from '@/lib/supabase';

/**
 * Open games, read straight from Supabase with the anon key, as the
 * website's lib/queries/games.ts getAvailableGames does. Writes (join
 * requests, creating a game) go through the API once sign-in exists.
 */

export type GameRow = {
  id: string;
  title: string | null;
  sport: string | null;
  skill_level: string | null;
  max_players: number | null;
  current_players: number | null;
  date: string;
  start_time: string | null;
  end_time: string | null;
  price_per_player: number | null;
  status: string;
  host_name: string | null;
  turf_id: string | null;
  venue_name: string | null;
  venue_area: string | null;
  venue_city: string | null;
  turf?: { name: string; area: string | null; city: string | null } | null;
};

const COLUMNS =
  'id, title, sport, skill_level, max_players, current_players, date, start_time, end_time, price_per_player, status, host_name, turf_id, venue_name, venue_area, venue_city';

/** Today in India, as the website works it out ("en-CA" gives YYYY-MM-DD). */
export function todayIST() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

export async function fetchOpenGames(): Promise<{ data: GameRow[]; error: string | null }> {
  const db = supabase();
  const { data, error } = await db
    .from('games')
    .select(COLUMNS)
    .in('status', ['open', 'upcoming', 'active'])
    .gte('date', todayIST())
    .order('date', { ascending: true })
    .order('start_time', { ascending: true })
    .limit(50);
  if (error || !data) return { data: [], error: error?.message ?? 'Could not load games.' };

  const rows = data as unknown as GameRow[];
  const turfIds = [...new Set(rows.map((g) => g.turf_id).filter((x): x is string => !!x))];
  if (turfIds.length) {
    const { data: turfs } = await db.from('turfs').select('id, name, area, city').in('id', turfIds);
    const byId = new Map((turfs ?? []).map((t: { id: string; name: string; area: string | null; city: string | null }) => [t.id, t]));
    for (const g of rows) if (g.turf_id && byId.has(g.turf_id)) g.turf = byId.get(g.turf_id)!;
  }
  return { data: rows, error: null };
}

// ── One game ────────────────────────────────────────────────────────────

/**
 * The game page's columns. Never host_phone: the website shows the host's
 * number only to signed-in players in the game, and the app has no sign-in yet.
 */
const DETAIL_COLUMNS =
  'id, creator_id, title, description, sport, skill_level, max_players, current_players, date, start_time, end_time, price_per_player, status, host_name, turf_id, turf_booked, venue_name, venue_address, venue_area, venue_city, venue_maps_url, confirmed_names, confirmed_extra, updates, created_at';

export type GameDetail = GameRow & {
  description: string | null;
  turf_booked: boolean | null;
  venue_address: string | null;
  venue_maps_url: string | null;
  confirmed_names: string[] | null;
  confirmed_extra: number | null;
  updates: unknown;
  creator_id: string;
  turfFull?: { id: string; name: string; address: string | null; area: string | null; city: string | null; lat: number | null; lng: number | null } | null;
};

export type Player = { user_id: string; name: string | null; joined_at: string };

export async function fetchGame(id: string): Promise<{ game: GameDetail | null; players: Player[]; error: string | null }> {
  const db = supabase();
  const { data, error } = await db.from('games').select(DETAIL_COLUMNS).eq('id', id).maybeSingle();
  if (error) return { game: null, players: [], error: 'Could not load this game. Pull down to try again.' };
  if (!data) return { game: null, players: [], error: 'This game is not on TapTurf any more.' };
  const game = data as unknown as GameDetail;

  const [turf, parts] = await Promise.all([
    game.turf_id ? db.from('turfs').select('id, name, address, area, city, lat, lng').eq('id', game.turf_id).maybeSingle() : Promise.resolve({ data: null }),
    db.from('game_participants').select('user_id, joined_at').eq('game_id', id).order('joined_at', { ascending: true }),
  ]);
  game.turfFull = (turf.data as GameDetail['turfFull']) ?? null;

  const rows = ((parts as { data: { user_id: string; joined_at: string }[] | null }).data ?? []).slice(0, 60);
  let players: Player[] = rows.map((p) => ({ ...p, name: null }));
  if (rows.length) {
    const { data: users } = await db.from('users').select('id, name').in('id', rows.map((r) => r.user_id));
    const names = new Map((users ?? []).map((u: { id: string; name: string | null }) => [u.id, u.name]));
    players = rows.map((p) => ({ ...p, name: names.get(p.user_id) ?? null }));
  }
  return { game, players, error: null };
}

/**
 * The host's own title, or null when it only repeats the sport: a game
 * made without a title is saved as "Cricket Game", which a card that
 * already names the sport would say twice.
 */
export function ownTitle(title: string | null, sport: string | null): string | null {
  const t = (title ?? '').trim();
  if (!t) return null;
  const words = (s: string) => s.toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  const sp = words(sport ?? '');
  const plain = words(t).replace(/\s+(game|match)$/, '');
  return plain === sp || plain === 'game' ? null : t;
}

/** "Advanced", "All levels" (the website saves "all" for any level). */
export function skillWords(skill: string | null): string {
  if (!skill) return '';
  return skill.toLowerCase() === 'all' ? 'All levels' : skill[0].toUpperCase() + skill.slice(1);
}

/** India's day n days from this one (n may be negative). */
export function addDaysIST(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** How far back the calendar goes. */
export const PAST_DAYS = 365;

const PAST_COLUMNS = 'id, title, sport, skill_level, max_players, current_players, date, start_time, end_time, price_per_player, status, host_name, turf_id, venue_name, venue_area, venue_city';

/** Games on TapTurf from a year ago up to yesterday (the calendar's earlier days), newest first, cancelled ones left out. */
export async function fetchPastGames(): Promise<{ data: GameRow[]; error: string | null }> {
  const db = supabase();
  const today = todayIST();
  const { data, error } = await db
    .from('games')
    .select(PAST_COLUMNS)
    .gte('date', addDaysIST(today, -PAST_DAYS))
    .lt('date', today)
    .neq('status', 'cancelled')
    .order('date', { ascending: false })
    .limit(200);
  if (error || !data) return { data: [], error: error?.message ?? 'Could not load past games.' };
  const rows = data as unknown as GameRow[];
  const turfIds = [...new Set(rows.map((g) => g.turf_id).filter((x): x is string => !!x))];
  if (turfIds.length) {
    const { data: turfs } = await db.from('turfs').select('id, name, area, city').in('id', turfIds);
    const byId = new Map((turfs ?? []).map((t: { id: string; name: string; area: string | null; city: string | null }) => [t.id, t]));
    for (const g of rows) if (g.turf_id && byId.has(g.turf_id)) g.turf = byId.get(g.turf_id)!;
  }
  return { data: rows, error: null };
}
