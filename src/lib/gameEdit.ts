import { api } from '@/lib/api';
import { MAX_PLAYERS, MAX_PRICE, type Skill, type TurfPick, type TypedVenue } from '@/lib/host';

/**
 * The host editing or deleting their own game, as the website does it
 * (tapturf-next components/game/GameDetailClient.tsx handleSaveEdit,
 * lib/games/payload.ts CHANGE_FIELDS, lib/games/confirmed.ts,
 * lib/games/remove.ts):
 *   PATCH  /api/games/<id> { changes }        the database's game_update checks the host and every field,
 *                                             and tells the players and waiting requests what changed.
 *   GET    /api/games/<id>/tags               the host's tagged players still to answer (to untag).
 *   GET    /api/players/search?q=             TapTurf players who let others tag them.
 *   GET    /api/games/<id>/removal            what deleting would do (changes nothing).
 *   DELETE /api/games/<id>                    called off first if not started, then hidden.
 * The server decides every time; this file only shapes the words.
 */

export type GameChanges = {
  date: string;
  start_time: string;
  end_time: string;
  max_players: number;
  price_per_player: number;
  skill_level: Skill;
  turf_booked: boolean;
  turf_id?: string;
  venue_name?: string;
  venue_address?: string;
  venue_area?: string;
  venue_city?: string;
  confirmed_names?: string[];
  confirmed_extra?: number;
  confirmed_tags?: string[];
  confirmed_untag?: string[];
};

/** A move: another TapTurf turf, or a ground the host types. */
export type Move = { turf: TurfPick } | { venue: TypedVenue };

export function moveFields(m: Move | null): Partial<GameChanges> {
  if (!m) return {};
  if ('turf' in m) return { turf_id: m.turf.id };
  return {
    venue_name: m.venue.name.trim(),
    venue_address: m.venue.address.trim(),
    ...(m.venue.area.trim() ? { venue_area: m.venue.area.trim() } : {}),
    venue_city: m.venue.city.trim(),
  };
}

// ── Already confirmed: names, people without names, tagged players ─────

export const NAME_MAX = 20;
export const NAMES_MAX = 20;
export const EXTRA_MAX = 30;
export const TAGS_MAX = 20;

const SPACES = /\s+/g;
const collapse = (s: string) => s.replace(SPACES, ' ').trim();
// The website's rule (lib/games/confirmed.ts, the database's private.game_confirmed_name_ok): letters of Latin,
// Arabic and India's scripts, spaces, . - ' only; no digits, no links.
const NAME_CHARS = /^[A-Za-zÀ-ÖØ-öø-ɏ؀-ۿऀ-ॣ०-ൿ‌‍ .'’-]+$/;
const NAME_LETTER = /[^ .'’-]/;
const NAME_LINK = /(www\.|\.(com|net|org|io|app|gl|ly|me|info|xyz|online|site|page|link|biz|in)(?![a-z]))/i;

/** Why a typed name can't go on the game page, or null when it can. */
export function nameProblem(raw: string): string | null {
  const x = collapse(raw);
  if (!x) return 'Type a first name or nickname.';
  if ([...x].length > NAME_MAX) return `Keep it to ${NAME_MAX} characters: a first name or nickname is enough.`;
  if (/[0-9٠-٩۰-۹०-९০-৯੦-੯૦-૯୦-୯௦-௯౦-౯೦-೯൦-൯]/.test(x)) return 'No numbers here: the game page is public. A first name or nickname is enough.';
  if (NAME_LINK.test(x)) return 'No links here. A first name or nickname is enough.';
  if (!NAME_CHARS.test(x) || !NAME_LETTER.test(x)) return 'Letters only: a first name or nickname.';
  return null;
}
export const cleanName = collapse;

/** A tagged player still to answer, as the host sees them. id: the tag's id (what an untag sends). */
export type WaitingTag = { id: string; name: string; photo: string | null; u: string | null };
/** A TapTurf player the host can tag. */
export type PlayerHit = { u: string; name: string; photo: string | null };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const USERNAME = /^[a-z][a-z0-9_]{2,19}$/;
const text = (x: unknown) => (typeof x === 'string' && x.trim() ? x.trim() : null);
const httpsPhoto = (x: unknown) => (typeof x === 'string' && x.startsWith('https://') ? x : null);

export async function fetchWaitingTags(gameId: string): Promise<WaitingTag[]> {
  const r = await api<{ host?: boolean; tags?: unknown }>(`/api/games/${encodeURIComponent(gameId)}/tags`, { auth: true });
  if (!r.ok || r.body?.host !== true || !Array.isArray(r.body.tags)) return [];
  return (r.body.tags as Record<string, unknown>[])
    .filter((t) => t && typeof t.id === 'string' && UUID.test(t.id))
    .map((t) => ({ id: (t.id as string).toLowerCase(), name: text(t.name) ?? 'Player', photo: httpsPhoto(t.photo), u: typeof t.u === 'string' && USERNAME.test(t.u) ? t.u : null }))
    .slice(0, TAGS_MAX);
}

export async function searchPlayers(q: string): Promise<PlayerHit[]> {
  const t = q.trim();
  if (t.replace(/^@/, '').length < 2 || t.length > 30) return [];
  const r = await api<{ players?: unknown }>(`/api/players/search?q=${encodeURIComponent(t)}`, { auth: true });
  if (!r.ok || !Array.isArray(r.body?.players)) return [];
  return (r.body.players as Record<string, unknown>[])
    .filter((p) => p && typeof p.u === 'string' && USERNAME.test(p.u) && typeof p.name === 'string')
    .map((p) => ({ u: p.u as string, name: (p.name as string).trim() || 'Player', photo: httpsPhoto(p.photo) }))
    .slice(0, 8);
}

// ── Saving ─────────────────────────────────────────────────────────────

const FIELD_WORDS: Record<string, string> = {
  date: 'Pick a day from today to a year ahead.',
  start_time: 'Pick a start time.',
  end_time: 'Pick an end time.',
  max_players: `Players must be 2 to ${MAX_PLAYERS}.`,
  price_per_player: `Price must be ₹0 to ₹${MAX_PRICE.toLocaleString('en-IN')}.`,
  skill_level: 'Pick a level.',
  turf_id: 'Pick the turf again.',
  venue_name: 'Check the venue name: 2 to 80 characters, no phone numbers, emails or links.',
  venue_address: 'Check the address: 5 to 200 characters, no phone numbers, emails or links.',
  venue_area: 'Check the area: no phone numbers, emails or links.',
  venue_city: 'Check the city.',
  confirmed_names: 'Check the names: a first name or nickname each, letters only.',
  confirmed_extra: `People without names: 0 to ${EXTRA_MAX}.`,
  confirmed_tags: 'Pick the players to tag again.',
  confirmed_untag: 'Open the game again and try once more.',
};

const REASON_WORDS: Record<string, string> = {
  not_host: 'Only the host can edit this game.',
  gone: 'This game is not on TapTurf any more.',
  closed: 'This game has started, is over or was called off, so it cannot be changed.',
  venue: 'That turf cannot take games right now. Pick another.',
  venue_off: 'TapTurf does not take typed venues yet. Pick a TapTurf turf.',
  confirmed_off: 'TapTurf cannot take confirmed players yet. Save without them.',
  full: 'That is more people than spots. Raise the players or take someone off.',
  many: 'You have tagged as many players as TapTurf allows today. Try tomorrow.',
};

const why = (r: { status: number; error: string; reason?: string; field?: string; body?: unknown }) => {
  if (r.status === 401) return 'Sign in again first.';
  if (r.reason === 'too_few') {
    const n = (r.body as { players?: unknown } | null)?.players;
    return typeof n === 'number' && n > 0 ? `${n} people are in already. Players cannot go below that.` : 'Players cannot go below the people already in.';
  }
  if (r.field && FIELD_WORDS[r.field]) return FIELD_WORDS[r.field];
  if (r.reason && REASON_WORDS[r.reason]) return REASON_WORDS[r.reason];
  if (r.error === 'limit') return 'Too many changes in a short time. Wait a minute and try again.';
  return r.error && r.error.length > 12 ? r.error : 'TapTurf could not save the changes. Try again.';
};

export async function saveGameEdit(gameId: string, changes: GameChanges): Promise<{ ok: true; notified: number } | { ok: false; error: string; login: boolean }> {
  const r = await api<{ notified?: unknown }>(`/api/games/${encodeURIComponent(gameId)}`, { method: 'PATCH', body: JSON.stringify(changes), auth: true });
  if (r.ok) return { ok: true, notified: typeof r.body?.notified === 'number' ? r.body.notified : 0 };
  return { ok: false, error: why(r), login: r.status === 401 };
}

// ── Deleting ───────────────────────────────────────────────────────────

export type Removal = { can: boolean; state: 'upcoming' | 'off' | 'played'; players: number; requests: number; tags: number };

const count = (x: unknown) => (typeof x === 'number' && Number.isInteger(x) && x >= 0 ? Math.min(x, 999) : 0);

export async function checkRemoval(gameId: string): Promise<{ ok: true; removal: Removal } | { ok: false; error: string }> {
  const r = await api<Record<string, unknown>>(`/api/games/${encodeURIComponent(gameId)}/removal`, { auth: true });
  if (!r.ok)
    return {
      ok: false,
      error: r.reason === 'remove_off' ? "Deleting a game isn't available yet." : r.status === 401 ? 'Sign in again first.' : (r.reason && REASON_WORDS[r.reason]) || "Couldn't check this game. Please try again.",
    };
  const o = r.body ?? {};
  const state = (['upcoming', 'off', 'played'] as const).find((s) => s === o.state);
  if (!state || typeof o.can !== 'boolean') return { ok: false, error: "Couldn't check this game. Please try again." };
  return { ok: true, removal: { can: o.can, state, players: count(o.players), requests: count(o.requests), tags: count(o.tags) } };
}

const many = (n: number, one: string, more: string) => `${n} ${n === 1 ? one : more}`;

/** "3 players and 1 waiting request will be told it's off." (the website's toldLine) */
export function toldLine(r: Pick<Removal, 'players' | 'requests' | 'tags'>): string {
  const parts = [
    r.players > 0 ? many(r.players, 'player', 'players') : '',
    r.requests > 0 ? many(r.requests, 'waiting request', 'waiting requests') : '',
    r.tags > 0 ? many(r.tags, 'player you added', 'players you added') : '',
  ].filter(Boolean);
  if (!parts.length) return 'Nobody else is in it yet, so there is nobody to tell.';
  const list = parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
  return `${list} will be told it's off.`;
}

export const REMOVE_BLOCKED = "It can't be deleted: other players were in it, and it counts on their Passports.";

export async function deleteGame(gameId: string): Promise<{ ok: true; told: number } | { ok: false; error: string }> {
  const r = await api<{ told?: unknown }>(`/api/games/${encodeURIComponent(gameId)}`, { method: 'DELETE', auth: true });
  if (r.ok) return { ok: true, told: count(r.body?.told) };
  if (r.reason === 'others') return { ok: false, error: REMOVE_BLOCKED };
  if (r.reason === 'remove_off') return { ok: false, error: "Deleting a game isn't available yet." };
  return { ok: false, error: why(r) };
}
