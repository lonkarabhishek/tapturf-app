import { readKey, writeKey } from '@/lib/store';
import { deriveBoard, sanitizeBoard } from '@/shared/board/index';
import type { Board } from '@/shared/board/types';
import { derive, restoreMatch, type Match } from '@/shared/cricket/scoring';

/**
 * Every cricket match scored on this phone, kept until its scorer deletes it (the site owner, 16 Dec 2026: "when i
 * was scoring it was overwriting previous games ... we should be able to save"). Until then the scorer kept one
 * match (tapturf_app_match_v1) and "Start a new match" cleared it from the phone and turned its live link off,
 * which also clears the scorecard online. Now a new match puts the old one on this shelf, its live link is left on
 * (followers keep its score; TapTurf keeps a linked scorecard until its scorer turns the link off), and the match can be
 * opened again, link and all, from "Your matches".
 *
 * Kept: an index (newest first, MAX at most) and each match under its own key, with a copy of its live link's
 * record when it had one (code, secret, revs: src/lib/liveSend.ts), so reopening it sends to the same link.
 */
export type ShelfEntry = {
  id: string;
  title: string;
  /** The score line or the result, as the scorer's own words have it. */
  line: string;
  status: 'live' | 'done';
  /** Cricket: the type of cricket (lib kind). */
  kind: string | null;
  /** A scoreboard's sport, as it is named ("Football"); absent for cricket. */
  sport?: string;
  createdAt: number;
  updatedAt: number;
  /** The live link's code, when the match had one: also saved online. */
  code: string | null;
};

const ID_RE = /^[a-z0-9_-]{1,40}$/i;
const MAX = 100;

/** One shelf: an index under `index`, each item under `item(id)` and its live link record under `link(id)`. */
function makeShelf<T extends { id: string }>(
  keys: { index: string; item: (id: string) => string; link: (id: string) => string },
  entryOf: (x: T, code: string | null) => ShelfEntry | null,
  restore: (raw: unknown) => T | null,
) {
  async function readIndex(): Promise<ShelfEntry[]> {
    try {
      const raw = JSON.parse((await readKey(keys.index)) || '[]') as unknown;
      if (!Array.isArray(raw)) return [];
      return raw.filter((e): e is ShelfEntry => !!e && typeof e === 'object' && typeof (e as ShelfEntry).id === 'string' && ID_RE.test((e as ShelfEntry).id));
    } catch {
      return [];
    }
  }
  const writeIndex = (list: ShelfEntry[]) => writeKey(keys.index, JSON.stringify(list.slice(0, MAX)));

  /** Keep (or bring up to date) an item. `link`: its live link's record now, if it has one. */
  async function shelve(x: T, link: { matchId: string; code: string } | null): Promise<void> {
    if (!ID_RE.test(x.id)) return;
    const mine = link && link.matchId === x.id ? link : null;
    const e = entryOf(x, mine?.code ?? null);
    if (!e) return;
    const list = await readIndex();
    await writeKey(keys.item(x.id), JSON.stringify(x));
    // The link as it is now: none (never on, or turned off) clears the kept record, so the list never says "online"
    // for a match whose scorecard is gone.
    await writeKey(keys.link(x.id), mine ? JSON.stringify(mine) : '');
    const next = [e, ...list.filter((y) => y.id !== x.id)];
    await writeIndex(next);
    // Past the limit: the oldest fall off the index; their own keys go with them.
    for (const gone of next.slice(MAX)) {
      await writeKey(keys.item(gone.id), '');
      await writeKey(keys.link(gone.id), '');
    }
  }

  /** A kept item and its live link's record (null when it had none or the record is unreadable). */
  async function open(id: string): Promise<{ item: T; link: unknown } | null> {
    if (!ID_RE.test(id)) return null;
    try {
      const raw = await readKey(keys.item(id));
      const item = raw ? restore(JSON.parse(raw)) : null;
      if (!item) return null;
      const l = await readKey(keys.link(id));
      return { item, link: l ? JSON.parse(l) : null };
    } catch {
      return null;
    }
  }

  /** Take an item off this phone (its live link, if any, is left as it is online). */
  async function remove(id: string): Promise<void> {
    if (!ID_RE.test(id)) return;
    await writeKey(keys.item(id), '');
    await writeKey(keys.link(id), '');
    await writeIndex((await readIndex()).filter((x) => x.id !== id));
  }

  async function clearAll(): Promise<void> {
    for (const e of await readIndex()) {
      await writeKey(keys.item(e.id), '');
      await writeKey(keys.link(e.id), '');
    }
    await writeKey(keys.index, '[]');
  }

  return { list: readIndex, shelve, open, remove, clearAll };
}

const lastAt = (events: { at?: number }[], createdAt: number) => [...events].reverse().find((e) => typeof e.at === 'number')?.at ?? createdAt;

/** Cricket matches (the keys the first version used, so matches kept then are still here). */
export const cricketShelf = makeShelf<Match>(
  { index: 'tapturf_app_matches_v1', item: (id) => `tapturf_app_match_v1_${id}`, link: (id) => `tapturf_app_match_link_v1_${id}` },
  (m, code) => {
    try {
      const v = derive(m);
      return {
        id: m.id,
        title: `${m.setup.teamA} vs ${m.setup.teamB}`,
        line: v.result?.text ?? v.headline,
        status: v.status === 'done' ? 'done' : 'live',
        kind: m.setup.kind ?? null,
        createdAt: m.createdAt,
        updatedAt: lastAt(m.events, m.createdAt),
        code,
      };
    } catch {
      return null;
    }
  },
  (raw) => restoreMatch(raw),
);

/**
 * Scoreboards for the other sports (the site owner, 16 Dec 2026, "Do both": save matches for sports other than
 * cricket too), kept the same way: a new match puts the last one here, its live link left on.
 */
export const boardShelf = makeShelf<Board>(
  { index: 'tapturf_app_boards_v1', item: (id) => `tapturf_app_board_v1_${id}`, link: (id) => `tapturf_app_board_link_v1_${id}` },
  (b, code) => {
    try {
      const v = deriveBoard(b);
      return {
        id: b.id,
        title: `${v.teams.a.name} vs ${v.teams.b.name}`,
        line: v.headline,
        status: v.status === 'done' ? 'done' : 'live',
        kind: null,
        sport: v.sportName,
        createdAt: b.createdAt,
        updatedAt: lastAt(b.events as { at?: number }[], b.createdAt),
        code,
      };
    } catch {
      return null;
    }
  },
  (raw) => sanitizeBoard(raw),
);

// The cricket scorer's names, as before.
export const shelve = cricketShelf.shelve;
export const listShelf = cricketShelf.list;
export async function openShelved(id: string): Promise<{ match: Match; link: unknown } | null> {
  const got = await cricketShelf.open(id);
  return got ? { match: got.item, link: got.link } : null;
}
export const removeShelved = cricketShelf.remove;

/**
 * Clear what this phone keeps of the scoring and searching done on it (the site owner, 16 Dec 2026, agreed: sign-out
 * offers it, for a shared phone): every kept match, the match open in the scorer and the scoreboard, their live link
 * records on this phone, and recent searches. Online scorecards, stats and the account are not touched.
 */
export async function clearPhoneMatches(): Promise<void> {
  await cricketShelf.clearAll();
  await boardShelf.clearAll();
  for (const k of ['tapturf_app_match_v1', 'tapturf_app_board_v1', 'tapturf_app_live_link_v1_m', 'tapturf_app_live_link_v1_b', 'tapturf_recent_searches_v1_all', 'tapturf_recent_searches_v1_live']) await writeKey(k, '');
}
