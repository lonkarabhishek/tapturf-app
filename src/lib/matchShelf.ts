import { readKey, writeKey } from '@/lib/store';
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
const INDEX_KEY = 'tapturf_app_matches_v1';
const matchKey = (id: string) => `tapturf_app_match_v1_${id}`;
const linkKey = (id: string) => `tapturf_app_match_link_v1_${id}`;
const MAX = 100;

export type ShelfEntry = {
  id: string;
  title: string;
  /** The score line or the result, as the scorer's own words have it. */
  line: string;
  status: 'live' | 'done';
  kind: string | null;
  createdAt: number;
  updatedAt: number;
  /** The live link's code, when the match had one: also saved online. */
  code: string | null;
};

const ID_RE = /^[a-z0-9_-]{1,40}$/i;

async function readIndex(): Promise<ShelfEntry[]> {
  try {
    const raw = JSON.parse((await readKey(INDEX_KEY)) || '[]') as unknown;
    if (!Array.isArray(raw)) return [];
    return raw.filter((e): e is ShelfEntry => !!e && typeof e === 'object' && typeof (e as ShelfEntry).id === 'string' && ID_RE.test((e as ShelfEntry).id));
  } catch {
    return [];
  }
}

const writeIndex = (list: ShelfEntry[]) => writeKey(INDEX_KEY, JSON.stringify(list.slice(0, MAX)));

function entryOf(m: Match, code: string | null): ShelfEntry | null {
  try {
    const v = derive(m);
    const last = [...m.events].reverse().find((e) => typeof e.at === 'number')?.at ?? m.createdAt;
    return {
      id: m.id,
      title: `${m.setup.teamA} vs ${m.setup.teamB}`,
      line: v.result?.text ?? v.headline,
      status: v.status === 'done' ? 'done' : 'live',
      kind: m.setup.kind ?? null,
      createdAt: m.createdAt,
      updatedAt: typeof last === 'number' ? last : m.createdAt,
      code,
    };
  } catch {
    return null;
  }
}

/** Keep (or bring up to date) a match on the shelf. `link`: its live link's record now, if it has one. */
export async function shelve(m: Match, link: { matchId: string; code: string } | null): Promise<void> {
  if (!ID_RE.test(m.id)) return;
  const mine = link && link.matchId === m.id ? link : null;
  const e = entryOf(m, mine?.code ?? null);
  if (!e) return;
  const list = await readIndex();
  await writeKey(matchKey(m.id), JSON.stringify(m));
  // The link as it is now: none (never on, or turned off) clears the kept record, so the list never says "online"
  // for a match whose scorecard is gone.
  await writeKey(linkKey(m.id), mine ? JSON.stringify(mine) : '');
  const next = [e, ...list.filter((x) => x.id !== m.id)];
  await writeIndex(next);
  // Past the limit: the oldest fall off the index; their own keys go with them.
  for (const gone of next.slice(MAX)) {
    await writeKey(matchKey(gone.id), '');
    await writeKey(linkKey(gone.id), '');
  }
}

export const listShelf = readIndex;

/** A kept match and its live link's record (null when it had none or the record is unreadable). */
export async function openShelved(id: string): Promise<{ match: Match; link: unknown } | null> {
  if (!ID_RE.test(id)) return null;
  try {
    const raw = await readKey(matchKey(id));
    const match = raw ? restoreMatch(JSON.parse(raw)) : null;
    if (!match) return null;
    const l = await readKey(linkKey(id));
    return { match, link: l ? JSON.parse(l) : null };
  } catch {
    return null;
  }
}

/** Delete a kept match from this phone (its live link, if any, is left as it is online). */
export async function removeShelved(id: string): Promise<void> {
  if (!ID_RE.test(id)) return;
  await writeKey(matchKey(id), '');
  await writeKey(linkKey(id), '');
  await writeIndex((await readIndex()).filter((x) => x.id !== id));
}

/**
 * Clear what this phone keeps of the scoring and searching done on it (the site owner, 16 Dec 2026, agreed: sign-out
 * offers it, for a shared phone): every kept match, the match open in the scorer and the scoreboard, their live link
 * records on this phone, and recent searches. Online scorecards, stats and the account are not touched.
 */
export async function clearPhoneMatches(): Promise<void> {
  for (const e of await readIndex()) {
    await writeKey(matchKey(e.id), '');
    await writeKey(linkKey(e.id), '');
  }
  await writeKey(INDEX_KEY, '[]');
  for (const k of ['tapturf_app_match_v1', 'tapturf_app_board_v1', 'tapturf_app_live_link_v1_m', 'tapturf_app_live_link_v1_b', 'tapturf_recent_searches_v1_all', 'tapturf_recent_searches_v1_live']) await writeKey(k, '');
}
