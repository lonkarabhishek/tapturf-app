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
