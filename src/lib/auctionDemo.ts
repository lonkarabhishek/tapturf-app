import type { BrowseAuction } from '@/shared/auction/browse';

/**
 * Which listed auctions look like a demo or a test, so the Live page can
 * keep them apart from real ones (the site owner, 12 Dec 2026). The list
 * has no such flag, so this is a guess from what it does say:
 * - name: says demo, test, trial, sample, practice or dummy, is 3 letters
 *   or fewer with under 10 players, or is one generic word ("Cricket");
 * - small: fewer than 6 players, or fewer than 2 teams;
 * - repeat: an older auction with the same name by the same organiser
 *   (the newest of them stays).
 * A real auction can be caught (a small one just set up); it still opens
 * the same from the Demos and tests dropdown.
 */

export type DemoWhy = 'name' | 'small' | 'repeat';

const TEST_WORD = /\b(demo|demos|test|tests|testing|trial|sample|practice|practise|dummy|asdf|qwerty|xyz|abc)\b/i;
const GENERIC = new Set(['cricket', 'auction', 'auctions', 'football', 'league', 'tournament', 'team', 'teams', 'match', 'new', 'player', 'players', 'my auction', 'new auction', 'auction 1', 'cricket auction']);

export function demoWhy(c: Pick<BrowseAuction, 'name' | 'players' | 'teams'>): DemoWhy | null {
  const name = c.name.trim().toLowerCase().replace(/\s+/g, ' ');
  // A 3-letter name alone is often a real league's short name (PPL, GPL), so it counts only with few players too.
  if (TEST_WORD.test(name) || GENERIC.has(name) || (name.replace(/[^a-z0-9]/g, '').length <= 3 && c.players < 10)) return 'name';
  if (c.players < 6 || c.teams < 2) return 'small';
  return null;
}

/** The list split in two, each in the order it came (newest set up first). */
export function splitDemos(list: readonly BrowseAuction[]): { real: BrowseAuction[]; demos: BrowseAuction[] } {
  const real: BrowseAuction[] = [];
  const demos: BrowseAuction[] = [];
  const seen = new Set<string>();
  const newestFirst = [...list].sort((a, b) => (b.created ?? 0) - (a.created ?? 0));
  const repeat = new Set<string>();
  for (const c of newestFirst) {
    if (!c.host?.username) continue;
    const key = `${c.host.username}|${c.name.trim().toLowerCase().replace(/\s+/g, ' ')}`;
    if (seen.has(key)) repeat.add(c.code);
    else seen.add(key);
  }
  for (const c of list) (repeat.has(c.code) || demoWhy(c) ? demos : real).push(c);
  return { real, demos };
}

/** A live auction with no change for this long moves to Paused (paused or not); until then a paused one is "paused but active". */
export const PAUSE_GRACE_MS = 15 * 60_000;
/** Live, and nothing has changed on it for 15 minutes or more (no bid, sale or pause). now: the server's clock, 0 when unknown. */
export const longPaused = (c: Pick<BrowseAuction, 'status' | 'paused' | 'updated'>, now: number) => c.status === 'live' && now > 0 && now - c.updated >= PAUSE_GRACE_MS;
