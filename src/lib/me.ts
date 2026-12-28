import { api } from '@/lib/api';
import { blockedIds } from '@/lib/blocks';
import { ensureAccount } from '@/lib/auth';
import { toClosing } from '@/shared/account/close';
import { todayIST } from '@/lib/games';
import { supabase } from '@/lib/supabase';

/**
 * The Me screen's reads, the same ones the website's /dashboard makes
 * (components/dashboard/useMeData.ts, DashboardClient.tsx, lib/me/home.ts),
 * all as the signed-in person:
 *   GET /api/account/me            their profile (on 404 new, POST makes the account, as the website does)
 *   GET /api/me/played             streak, played counts, medals
 *   GET /api/me/home               auctions, live matches, tournaments, turfs contacted
 *   games / game_participants      games they host or joined (Supabase, anon key, as the website)
 *   GET /api/game-requests?mine=1 / ?incoming=1   requests sent and waiting for their answer
 *   GET /api/notifications?limit=50                alerts and the unread count
 * The only writes are the ones a person taps: accept or decline a request,
 * take back their own, and mark alerts read (the website's same routes).
 * Never host_phone, never the profile's phone or email on screen.
 */

export type Profile = {
  id: string;
  name: string;
  username: string | null;
  profile_image_url: string | null;
  verified: boolean | null;
  created_at: string;
  /** The account's own number (+91...), shown to its owner only; null when none. */
  phone: string | null;
  /** The Google or Apple email of an account that signs in with it; a Google account added to a phone account is googleEmail. */
  email: string | null;
  googleEmail: string | null;
  /** A Google or Apple account can add a number (POST /api/account/phone). */
  phoneSettable: boolean;
  /** A phone account can add Google. */
  googleLinkable: boolean;
  /** Set while the account waits to be deleted: the day it will be erased (GET /api/account/me closing.due). */
  closing?: string | null;
  /** Others may find and tag this profile (the website's "Let others find and tag me"; true unless switched off). */
  taggable?: boolean;
};

export type Played = {
  games: number;
  people: number;
  sports: number;
  medals: string[];
  /** weeks: the last 12 weeks, oldest first, this week last: whether each had a game. */
  streak: { current: number; best: number; thisWeek: boolean; weeks: boolean[] } | null;
};

export type HomeAuction = {
  code: string;
  name: string;
  status: 'setup' | 'live' | 'done';
  paused: boolean;
  organiser: boolean;
  teams: number;
  players: number;
  sold: number;
  waiting: number;
  player: { name: string; status: string; price: number | null; team: string | null } | null;
  owner: { team: string; left: number; squad: number } | null;
  unit: 'rupees' | 'points';
  /** The auction day, India's: YYYY-MM-DD or YYYY-MM-DDTHH:MM; null when none is set. */
  at: string | null;
  /** Last change (ms), for a finished auction with no day set. */
  updatedAt: number;
};
export type HomeLive = { code: string; tool: string; status: 'live' | 'done'; updatedAt: number; title: string; sport: string | null };
export type HomeTournament = { code: string; name: string; fixtures: number; played: number; liveNow: number };
export type HomeTurf = { id: string; name: string; place: string; lastAt: number; lastKind: 'call' | 'whatsapp' };
export type Home = {
  auctions: HomeAuction[];
  live: HomeLive[];
  tagged: HomeLive[];
  tournaments: HomeTournament[];
  /** Tournaments played in, not run (the website's playedIn, 20270124). */ playedIn: (HomeTournament & { team: string; matches: number })[];
  contacted: HomeTurf[];
};

export type MyGame = {
  id: string;
  title: string | null;
  sport: string | null;
  date: string;
  start_time: string | null;
  end_time: string | null;
  status: string;
  max_players: number | null;
  current_players: number | null;
  venue: string | null;
  hosting: boolean;
};

export type GameRequest = {
  id: string;
  game_id: string;
  status: 'pending' | 'accepted' | 'declined' | 'withdrawn';
  requester_name: string;
  /** Who asked (the website's request rows carry it): for Block. */
  user_id?: string | null;
  note?: string;
  created_at: string;
};

/** href: the screen it opens (an auction's alerts and a game's), else null. */
export type Alert = { id: string; title: string; message: string; is_read: boolean; created_at: string; type: string; href: string | null };

// ── Reading untrusted JSON ──────────────────────────────────────────────

const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const str = (v: unknown, max = 120): string => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
const CODE = /^[a-z0-9]{4,24}$/i;

export function toProfile(raw: unknown): Profile | null {
  const p = obj(obj(raw)?.profile);
  if (!p || typeof p.id !== 'string') return null;
  return {
    id: p.id,
    name: str(p.name, 60),
    username: str(p.username, 40) || null,
    taggable: p.taggable !== false,
    profile_image_url: typeof p.profile_image_url === 'string' && p.profile_image_url.startsWith('https://') ? p.profile_image_url : null,
    verified: typeof p.verified === 'boolean' ? p.verified : null,
    created_at: str(p.created_at, 40),
    phone: typeof p.phone === 'string' && p.phone ? p.phone : null,
    email: typeof p.email === 'string' && p.email ? p.email : null,
    googleEmail: typeof p.google_email === 'string' && p.google_email ? p.google_email : null,
    phoneSettable: p.phone_settable === true,
    googleLinkable: p.google_linkable === true,
  };
}

export function toPlayed(raw: unknown): Played | null {
  const o = obj(raw);
  if (!o) return null;
  const s = obj(o.streak);
  return {
    games: num(o.games),
    people: num(o.people),
    sports: num(o.sports),
    medals: list(o.medals).filter((m): m is string => typeof m === 'string'),
    streak: s
      ? {
          current: num(s.current),
          best: num(s.best),
          thisWeek: s.thisWeek === true,
          weeks: list(s.weeks)
            .slice(-12)
            .map((w) => w === true),
        }
      : null,
  };
}

function toLive(raw: unknown): HomeLive | null {
  const o = obj(raw);
  const code = o ? str(o.code, 24) : '';
  if (!o || !CODE.test(code)) return null;
  const title = str(o.title, 80) || [str(o.teamA, 40), str(o.teamB, 40)].filter(Boolean).join(' vs ') || 'Match';
  return { code, tool: str(o.tool, 10), status: o.status === 'live' ? 'live' : 'done', updatedAt: num(o.updatedAt), title, sport: str(o.sport, 30) || null };
}

function toAuction(raw: unknown): HomeAuction | null {
  const o = obj(raw);
  const code = o ? str(o.code, 24) : '';
  if (!o || !CODE.test(code)) return null;
  const status = o.status === 'live' || o.status === 'done' ? o.status : 'setup';
  const p = obj(o.player);
  const w = obj(o.owner);
  return {
    code,
    name: str(o.name, 80) || 'Auction',
    status,
    paused: o.paused === true,
    organiser: o.organiser === true,
    teams: num(o.teams),
    players: num(o.players),
    sold: num(o.sold),
    waiting: num(o.waiting),
    unit: o.unit === 'points' ? 'points' : 'rupees',
    updatedAt: num(o.updatedAt),
    at: typeof o.at === 'string' && /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?/.test(o.at) ? o.at.slice(0, 16) : null,
    player: p && str(p.name) ? { name: str(p.name, 40), status: str(p.status, 10), price: typeof p.price === 'number' ? p.price : null, team: str(p.team, 40) || null } : null,
    owner: w && str(w.team) ? { team: str(w.team, 40), left: num(w.left), squad: num(w.squad) } : null,
  };
}

export function toHome(raw: unknown): Home | null {
  const h = obj(obj(raw)?.home);
  if (!h) return null;
  const keep = <T>(xs: unknown, f: (x: unknown) => T | null): T[] =>
    list(xs)
      .map(f)
      .filter((x): x is T => x !== null);
  return {
    auctions: keep(h.auctions, toAuction),
    live: keep(h.live, toLive),
    tagged: keep(h.tagged, toLive),
    tournaments: keep(h.tournaments, (r) => {
      const o = obj(r);
      const code = o ? str(o.code, 24) : '';
      return o && CODE.test(code) ? { code, name: str(o.name, 80) || 'Tournament', fixtures: num(o.fixtures), played: num(o.played), liveNow: num(o.liveNow) } : null;
    }),
    playedIn: keep(h.playedIn, (r) => {
      const o = obj(r);
      const code = o ? str(o.code, 24) : '';
      return o && CODE.test(code) ? { code, name: str(o.name, 80) || 'Tournament', fixtures: num(o.fixtures), played: num(o.played), liveNow: num(o.liveNow), team: str(o.team, 40), matches: num(o.matches) } : null;
    }),
    contacted: keep(h.contacted, (r) => {
      const o = obj(r);
      return o && typeof o.id === 'string' ? { id: o.id, name: str(o.name, 80) || 'Turf', place: str(o.place, 80), lastAt: num(o.lastAt), lastKind: o.lastKind === 'whatsapp' ? 'whatsapp' : 'call' } : null;
    }),
  };
}

function toRequest(raw: unknown): GameRequest | null {
  const o = obj(raw);
  if (!o || typeof o.id !== 'string' || typeof o.game_id !== 'string') return null;
  const status = o.status === 'accepted' || o.status === 'declined' || o.status === 'withdrawn' ? o.status : 'pending';
  return {
    id: o.id,
    game_id: o.game_id,
    status,
    user_id: typeof o.user_id === 'string' ? o.user_id : null,
    requester_name: str(o.requester_name, 60) || 'A player',
    note: str(o.note, 200) || undefined,
    created_at: str(o.created_at, 40),
  };
}

function toAlert(raw: unknown): Alert | null {
  const o = obj(raw);
  if (!o || typeof o.id !== 'string') return null;
  const m = obj(o.metadata);
  const auction = typeof m?.auction === 'string' && /^[a-z0-9]{12}$/.test(m.auction) ? m.auction : null;
  const gameRaw = m ? (m.gameId ?? m.game_id) : null;
  const game = typeof gameRaw === 'string' && /^[0-9a-f-]{36}$/i.test(gameRaw) ? gameRaw.toLowerCase() : null;
  return { id: o.id, title: str(o.title, 120), message: str(o.message, 400), is_read: o.is_read === true, created_at: str(o.created_at, 40), type: str(o.type, 40), href: alertHref(str(o.type, 40), m, auction, game) };
}

/**
 * Where an alert opens, following the website's notificationLink (inventory Part 6 #13), mapped to app screens.
 * null: it only marks read. Codes and ids are checked; anything malformed opens nothing.
 */
function alertHref(type: string, m: Record<string, unknown> | null, auction: string | null, game: string | null): string | null {
  const code = typeof m?.code === 'string' && /^[a-z0-9]{12}$/.test(m.code) ? m.code : null;
  const turf = typeof m?.turfId === 'string' && /^[0-9a-f-]{36}$/i.test(m.turfId) ? m.turfId : null;
  // The organiser's own: the desk (a listing, a paused auction's warning, one marked finished by the clock).
  if ((type === 'auction_now_listed' || type === 'auction_pause_warning' || type === 'auction_auto_finished') && auction) return `/auction/${auction}/manage`;
  if (auction) return `/auction/${auction}`;
  if (game) return `/game/${game}`;
  if (type === 'game_tag_played_ask') return '/passport';
  if (type === 'booking_confirmed' || type === 'booking_declined' || type === 'booking_cancelled') return '/me';
  if (type === 'owner_claim_rejected' && turf) return `/turf/${turf}`;
  if (type === 'owner_photo_rights' && turf) return `/turf-photos/${turf}`;
  if (type === 'username_assigned' || type === 'username_public' || type === 'tournament_host_shown') return '/edit-profile';
  if (type === 'stats_added') return '/stats';
  // The morning reminder to mark free hours (20270201_slot_push.sql): the turf's Schedule, in Manage.
  if (type === 'slot_push') {
    const t = typeof m?.turf_id === 'string' && /^[0-9a-f-]{36}$/i.test(m.turf_id) ? m.turf_id : null;
    return t ? `/open-slots?turf=${t}` : '/open-slots';
  }
  if (type === 'live_now_public' && code) return m?.kind === 'tournament' ? `/tournament/${code}` : `/live/${code}`;
  if (code && (type.startsWith('tournament_') || type === 'tournament_note')) return `/tournament/${code}`;
  return null;
}

// ── Reads ───────────────────────────────────────────────────────────────

export type Read<T> = { ok: true; data: T } | { ok: false; login: boolean; error: string };

async function read<T>(path: string, parse: (b: unknown) => T | null): Promise<Read<T>> {
  const r = await api<unknown>(path, { auth: true });
  if (!r.ok) return { ok: false, login: r.status === 401, error: r.error };
  const data = parse(r.body);
  return data === null ? { ok: false, login: false, error: 'TapTurf sent something this app does not understand.' } : { ok: true, data };
}

/** A signed-in person TapTurf has no account for yet (404 new) gets one made, then the read again. */
export async function fetchProfile(): Promise<Read<Profile>> {
  const r = await api<unknown>('/api/account/me', { auth: true });
  if (r.ok) {
    const data = toProfile(r.body);
    const closing = toClosing((r.body as { closing?: unknown } | null)?.closing)?.due ?? null;
    return data === null ? { ok: false, login: false, error: 'TapTurf sent something this app does not understand.' } : { ok: true, data: { ...data, closing } };
  }
  if (r.status !== 404) return { ok: false, login: r.status === 401, error: r.error };
  await ensureAccount();
  return read('/api/account/me', toProfile);
}
export const fetchPlayed = () => read('/api/me/played', toPlayed);
/** home null on the website means "can't be read right now": an error here. */
export const fetchHome = () => read('/api/me/home', toHome);
export const fetchMyRequests = () =>
  read('/api/game-requests?mine=1', (b) =>
    list(obj(b)?.requests)
      .map(toRequest)
      .filter((x): x is GameRequest => !!x),
  );
/** Requests waiting on me, without those from people I block (lib/blocks.ts). */
export async function fetchIncoming(): Promise<Read<GameRequest[]>> {
  const [r, blocked] = await Promise.all([
    read('/api/game-requests?incoming=1', (b) =>
      list(obj(b)?.requests)
        .map(toRequest)
        .filter((x): x is GameRequest => !!x),
    ),
    blockedIds(),
  ]);
  return r.ok ? { ok: true, data: r.data.filter((x) => !x.user_id || !blocked.has(x.user_id)) } : r;
}
export const fetchAlerts = () =>
  read('/api/notifications?limit=50', (b) => {
    const o = obj(b);
    return o
      ? {
          alerts: list(o.notifications)
            .map(toAlert)
            .filter((x): x is Alert => !!x),
          unread: num(o.unread),
        }
      : null;
  });

const GAME_COLUMNS = 'id, title, sport, date, start_time, end_time, status, max_players, current_players, turf_id, venue_name';
type GameDb = Omit<MyGame, 'venue' | 'hosting'> & { turf_id: string | null; venue_name: string | null };

/** Games they host (creator_id) and games they were accepted into (game_participants), each once, by kick-off. */
export async function fetchMyGames(userId: string): Promise<{ data: MyGame[]; error: string | null }> {
  const db = supabase();
  const [hosted, joinedIds] = await Promise.all([
    db.from('games').select(GAME_COLUMNS).eq('creator_id', userId).order('date', { ascending: false }).limit(200),
    db.from('game_participants').select('game_id').eq('user_id', userId).limit(200),
  ]);
  if (hosted.error) return { data: [], error: hosted.error.message };
  const ids = [...new Set((joinedIds.data ?? []).map((p: { game_id: string }) => p.game_id))];
  const joined = ids.length ? await db.from('games').select(GAME_COLUMNS).in('id', ids.slice(0, 100)) : { data: [], error: null };
  const rows = new Map<string, MyGame & { turf_id: string | null }>();
  for (const g of (joined.data ?? []) as unknown as GameDb[]) rows.set(g.id, { ...g, venue: g.venue_name, hosting: false });
  for (const g of (hosted.data ?? []) as unknown as GameDb[]) rows.set(g.id, { ...g, venue: g.venue_name, hosting: true });
  const turfIds = [...new Set([...rows.values()].map((g) => g.turf_id).filter((x): x is string => !!x))];
  if (turfIds.length) {
    const { data: turfs } = await db.from('turfs').select('id, name').in('id', turfIds);
    const names = new Map((turfs ?? []).map((t: { id: string; name: string }) => [t.id, t.name]));
    for (const g of rows.values()) if (g.turf_id && names.has(g.turf_id)) g.venue = names.get(g.turf_id)!;
  }
  const out = [...rows.values()].map(({ turf_id: _t, ...g }) => g);
  out.sort((a, b) => `${a.date} ${a.start_time ?? ''}`.localeCompare(`${b.date} ${b.start_time ?? ''}`));
  return { data: out, error: joined.error?.message ?? null };
}

/** These games with their venue names (for requests sent to games they are not in yet). */
export async function fetchGamesByIds(ids: string[]): Promise<MyGame[]> {
  if (!ids.length) return [];
  const db = supabase();
  const { data } = await db.from('games').select(GAME_COLUMNS).in('id', ids.slice(0, 100));
  const rows = ((data ?? []) as unknown as GameDb[]).map((g) => ({ ...g, venue: g.venue_name, hosting: false }));
  const turfIds = [...new Set(rows.map((g) => g.turf_id).filter((x): x is string => !!x))];
  if (turfIds.length) {
    const { data: turfs } = await db.from('turfs').select('id, name').in('id', turfIds);
    const names = new Map((turfs ?? []).map((t: { id: string; name: string }) => [t.id, t.name]));
    for (const g of rows) if (g.turf_id && names.has(g.turf_id)) g.venue = names.get(g.turf_id)!;
  }
  return rows.map(({ turf_id: _t, venue_name: _v, ...g }) => g);
}

/** Games by id (title, sport, day), for requests sent to games they are not in yet. */
export async function fetchGameNames(ids: string[]): Promise<Map<string, Pick<MyGame, 'id' | 'title' | 'sport' | 'date' | 'status'>>> {
  if (!ids.length) return new Map();
  const { data } = await supabase().from('games').select('id, title, sport, date, status').in('id', ids.slice(0, 100));
  return new Map(((data ?? []) as Pick<MyGame, 'id' | 'title' | 'sport' | 'date' | 'status'>[]).map((g) => [g.id, g]));
}

/** Over: cancelled, or its day has gone (India's date). */
export function gameOver(g: Pick<MyGame, 'date' | 'status'>): boolean {
  return g.status === 'cancelled' || g.status === 'completed' || g.date < todayIST();
}

// ── Taps ────────────────────────────────────────────────────────────────

export async function answerRequest(id: string, accept: boolean): Promise<string | null> {
  const r = await api(`/api/game-requests/${encodeURIComponent(id)}`, { method: 'PATCH', auth: true, body: JSON.stringify({ action: accept ? 'accept' : 'decline' }) });
  return r.ok ? null : r.error;
}

export async function withdrawRequest(id: string): Promise<string | null> {
  const r = await api(`/api/game-requests/${encodeURIComponent(id)}`, { method: 'DELETE', auth: true });
  return r.ok ? null : r.error;
}

/** One alert read (POST /api/notifications { read: id }), when it is tapped. Never waited on. */
export function markRead(id: string): void {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return;
  void api('/api/notifications', { method: 'POST', auth: true, body: JSON.stringify({ read: id }) }).catch(() => {});
}

export async function markAllRead(): Promise<string | null> {
  const r = await api('/api/notifications', { method: 'POST', auth: true, body: JSON.stringify({ read: 'all' }) });
  return r.ok ? null : r.error;
}

/** "3h ago", "2d ago". */
export function ago(at: number, now: number): string {
  const m = Math.max(0, Math.round((now - at) / 60_000));
  if (m < 1) return 'just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.round(h / 24);
  return d < 30 ? `${d}d ago` : new Date(at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' });
}
