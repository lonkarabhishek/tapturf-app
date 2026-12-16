import { api } from '@/lib/api';
import { blockedIds } from '@/lib/blocks';
import { supabase } from '@/lib/supabase';
import { pitchFirst, rememberedTurf } from '@/lib/turfs';
import { CITIES } from '@/shared/cities';
import { callNumber, contactFieldsOf, contactLinks, whatsAppNumber } from '@/shared/utils/contact';
import type { NormalizedIndianPhone } from '@/shared/utils/phone';
import { ownerPhoto, ownerPhotos } from '@/lib/turfPhotos';

/**
 * Open games, read straight from Supabase with the anon key, as the
 * website's lib/queries/games.ts getAvailableGames does. Writes (join
 * requests, creating a game) go through the API once sign-in exists.
 */

export type GameRow = {
  id: string;
  creator_id?: string | null;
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
  turf?: { name: string; area: string | null; city: string | null; lat?: number | null; lng?: number | null } | null;
};

const COLUMNS = 'id, creator_id, title, sport, skill_level, max_players, current_players, date, start_time, end_time, price_per_player, status, host_name, turf_id, venue_name, venue_area, venue_city';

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
    .limit(200);
  if (error || !data) return { data: [], error: error?.message ?? 'Could not load games.' };

  // Games hosted by someone I block are left out (lib/blocks.ts).
  const blocked = await blockedIds();
  const rows = (data as unknown as GameRow[]).filter((g) => !g.creator_id || !blocked.has(g.creator_id));
  const turfIds = [...new Set(rows.map((g) => g.turf_id).filter((x): x is string => !!x))];
  if (turfIds.length) {
    // The turf's place too: the city filter and the distance from the phone.
    const { data: turfs } = await db.from('turfs').select('id, name, area, city, lat, lng').in('id', turfIds);
    const byId = new Map((turfs ?? []).map((t: { id: string; name: string; area: string | null; city: string | null; lat: number | null; lng: number | null }) => [t.id, t]));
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
  'id, creator_id, title, description, sport, skill_level, max_players, current_players, date, start_time, end_time, price_per_player, status, host_name, turf_id, turf_booked, venue_name, venue_address, venue_area, venue_city, venue_maps_url, confirmed_names, confirmed_extra, confirmed_tagged, updates, activity, created_at';

export type GameDetail = GameRow & {
  description: string | null;
  turf_booked: boolean | null;
  venue_address: string | null;
  venue_maps_url: string | null;
  confirmed_names: string[] | null;
  confirmed_extra: number | null;
  /** Tagged players still to answer (counted, never named here). */
  confirmed_tagged?: number | null;
  updates: unknown;
  creator_id: string;
  turfFull?: GameTurf | null;
};

/** The game's turf, for its card on the game page: public columns of the turfs table only. */
export type GameTurf = {
  id: string;
  name: string;
  address: string | null;
  area: string | null;
  city: string | null;
  lat: number | null;
  lng: number | null;
  rating: number | null;
  total_reviews: number | null;
  has_floodlights: boolean | null;
  surface_type: string | null;
  roof: string | null;
  /** https photos only, cover first. */
  photos: string[];
  /** The turf's public call number, chosen by the website's rules (as on the turf page). */
  call: NormalizedIndianPhone | null;
};

const TURF_COLUMNS = 'id, name, address, area, city, lat, lng, rating, total_reviews, has_floodlights, surface_type, roof, cover_image, images, owner_phone, contact_info, landline_phone, whatsapp_phone';

function gameTurf(row: Record<string, unknown> | null): GameTurf | null {
  if (!row || typeof row.id !== 'string' || typeof row.name !== 'string') return null;
  const str = (x: unknown) => (typeof x === 'string' && x.trim() ? x.trim() : null);
  const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : null);
  const list = (x: unknown): string[] => (Array.isArray(x) ? x.filter((u): u is string => typeof u === 'string') : []);
  const seen = rememberedTurf(row.id)?.images ?? [];
  const photos = pitchFirst(ownerPhotos([...new Set([...seen, ...[str(row.cover_image) ?? '', ...list(row.images)].filter((u) => u.startsWith('https://'))])]));
  const fields = contactFieldsOf(row);
  return {
    id: row.id,
    name: row.name,
    address: str(row.address),
    area: str(row.area),
    city: str(row.city),
    lat: num(row.lat),
    lng: num(row.lng),
    rating: num(row.rating),
    total_reviews: num(row.total_reviews),
    has_floodlights: typeof row.has_floodlights === 'boolean' ? row.has_floodlights : null,
    surface_type: str(row.surface_type),
    roof: str(row.roof),
    photos,
    call: contactLinks(callNumber(fields), whatsAppNumber(fields)).call,
  };
}

export type Player = { user_id: string; name: string | null; joined_at: string };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isGameId = (x: string) => UUID_RE.test(x);

/**
 * A game link as the website writes it (lib/utils/gamePath.ts): /game/<words>-<code>, where code is the
 * first 8 hex characters of the id, or /game/<words>-<uuid>. The id, or null when no game matches.
 * Two games sharing a code: the one whose words the link has is not knowable here, so the newest is taken.
 */
export async function resolveGameId(param: string): Promise<string | null> {
  const p = decodeURIComponent(param).toLowerCase().trim();
  if (isGameId(p)) return p;
  const whole = /([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/.exec(p);
  if (whole) return whole[1];
  const code = /(?:^|-)([0-9a-f]{8})$/.exec(p)?.[1];
  if (!code) return null;
  const { data } = await supabase().from('games').select('id').gte('id', `${code}-0000-0000-0000-000000000000`).lte('id', `${code}-ffff-ffff-ffff-ffffffffffff`).order('created_at', { ascending: false }).limit(1);
  const id = (data as { id: string }[] | null)?.[0]?.id;
  return id && isGameId(id) ? id : null;
}

export async function fetchGame(id: string): Promise<{ game: GameDetail | null; players: Player[]; error: string | null }> {
  const db = supabase();
  const { data, error } = await db.from('games').select(DETAIL_COLUMNS).eq('id', id).maybeSingle();
  if (error) return { game: null, players: [], error: 'Could not load this game. Pull down to try again.' };
  if (!data) return { game: null, players: [], error: 'This game is not on TapTurf any more.' };
  const game = data as unknown as GameDetail;

  const [turf, parts] = await Promise.all([
    game.turf_id ? db.from('turfs').select(TURF_COLUMNS).eq('id', game.turf_id).maybeSingle() : Promise.resolve({ data: null }),
    db.from('game_participants').select('user_id, joined_at').eq('game_id', id).order('joined_at', { ascending: true }),
  ]);
  game.turfFull = gameTurf(turf.data as Record<string, unknown> | null);

  const rows = ((parts as { data: { user_id: string; joined_at: string }[] | null }).data ?? []).slice(0, 60);
  let players: Player[] = rows.map((p) => ({ ...p, name: null }));
  if (rows.length) {
    const { data: users } = await db
      .from('users')
      .select('id, name')
      .in(
        'id',
        rows.map((r) => r.user_id),
      );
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
  const { data, error } = await db.from('games').select(PAST_COLUMNS).gte('date', addDaysIST(today, -PAST_DAYS)).lt('date', today).neq('status', 'cancelled').order('date', { ascending: false }).limit(200);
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

// ── Where a game is ─────────────────────────────────────────────────────

const CITY_ALIASES: Record<string, string> = {
  bengaluru: 'bangalore',
  gurugram: 'gurgaon',
  aurangabad: 'sambhajinagar',
  newdelhi: 'delhi',
  trivandrum: 'thiruvananthapuram',
  cochin: 'kochi',
  calicut: 'kozhikode',
  vizag: 'visakhapatnam',
  trichy: 'tiruchirappalli',
  bombay: 'mumbai',
  madras: 'chennai',
  calcutta: 'kolkata',
  baroda: 'vadodara',
};
const squash = (s: string) => s.toLowerCase().replace(/[^a-z]/g, '');
const CITY_BY_KEY = new Map(CITIES.flatMap((c) => [[c.id, c] as const, [squash(c.label), c] as const]));

/** The game's city (its turf's, else the venue typed in), matched to TapTurf's city list where it can be. */
export function gameCity(g: GameRow): { id: string; label: string } | null {
  const raw = (g.turf?.city ?? g.venue_city ?? '').trim();
  if (!raw) return null;
  const key = squash(raw);
  const known = CITY_BY_KEY.get(CITY_ALIASES[key] ?? key);
  if (known) return { id: known.id, label: known.label };
  const label = raw.replace(/_/g, ' ').replace(/\s+/g, ' ');
  return key ? { id: key, label: label[0].toUpperCase() + label.slice(1) } : null;
}

/** Where the game's turf is on the map, when it is a TapTurf turf with a pin. */
export function gamePoint(g: GameRow): { lat: number; lng: number } | null {
  const lat = Number(g.turf?.lat);
  const lng = Number(g.turf?.lng);
  return g.turf?.lat != null && g.turf?.lng != null && Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0) ? { lat, lng } : null;
}

/** Open games still to come at one turf, soonest first (as the list reads them, with the anon key). */
export async function fetchTurfGames(turfId: string): Promise<GameRow[]> {
  const { data, error } = await supabase()
    .from('games')
    .select(COLUMNS)
    .eq('turf_id', turfId)
    .in('status', ['open', 'upcoming', 'active'])
    .gte('date', todayIST())
    .order('date', { ascending: true })
    .order('start_time', { ascending: true })
    .limit(10);
  const blocked = await blockedIds();
  return error || !data ? [] : (data as unknown as GameRow[]).filter((g) => !g.creator_id || !blocked.has(g.creator_id));
}

// ── The player's side of a tag, and removing a host update (website lib/games/client.ts) ──

/** For a signed-in player who is not the host: a tag waiting for their answer ('pending'), or null. */
export async function myTag(gameId: string): Promise<'pending' | null> {
  const r = await api<{ host?: boolean; mine?: unknown }>(`/api/games/${encodeURIComponent(gameId)}/tags`, { auth: true });
  return r.ok && r.body.host === false && r.body.mine === 'pending' ? 'pending' : null;
}

/** answer: yes (I'm in), no (Remove me), played or not_played (Did you play?, after the game). */
export async function answerTag(gameId: string, answer: 'yes' | 'no' | 'played' | 'not_played'): Promise<boolean> {
  const r = await api<{ r?: string }>(`/api/games/${encodeURIComponent(gameId)}/tags`, { method: 'POST', auth: true, body: JSON.stringify({ answer }) });
  return r.ok && r.body.r === 'ok';
}

export async function removeUpdate(gameId: string, updateId: string): Promise<boolean> {
  const r = await api<{ r?: string }>(`/api/games/${encodeURIComponent(gameId)}/updates/${encodeURIComponent(updateId)}`, { method: 'DELETE', auth: true });
  return r.ok;
}
