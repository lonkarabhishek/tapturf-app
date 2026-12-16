import type { MatchKind } from '@/shared/cricket/kind';
import { router } from 'expo-router';

import { readKey, writeKey } from '@/lib/store';
import { tournamentSecret } from '@/lib/tournamentHost';
import { API_BASE } from '@/config';
import type { Resolved } from '@/shared/tournament/standings';

/**
 * Scoring a tournament's match in the app, as the website does it (inventory Part 1 #7, the site owner 15 Dec 2026:
 * "from Tournament I created why cant i start scoring individual matches there?"). "Score live" on a match opens the
 * Live Cricket Scorer with the two teams and the overs filled in (a hand-off kept on the phone for 30 minutes, as the
 * website's tapturf_tournament_score_v1). The scorer turns its live link on, and once that link has a code the match is
 * linked to it (PATCH /api/tournament/<code> op live_link with this phone's tournament secret). From then on the
 * tournament page shows the score, and when the scorecard finishes the website copies its result onto the match.
 * Every scorer match started for a match is remembered (newest 30), so it is linked whenever its code arrives.
 */
export type Handoff = {
  code: string;
  fixture: number;
  title: string;
  teamA: string;
  teamB: string;
  overs: number | null;
  /** A playoff's teams filled from the table: sent with the link so the server pins them. */
  pin: { home: number; away: number } | null;
  tournamentName: string;
  /** The tournament's kind of cricket (src/shared/cricket/kind.ts), when it said one: the scorer takes it. */
  kind?: MatchKind | null;
  at: number;
};
export type ScoreLink = Omit<Handoff, 'at' | 'overs' | 'teamA' | 'teamB'> & { matchId: string; linked: boolean; at: number };

const HANDOFF_KEY = 'tapturf_app_tournament_score_v1';
const LINKS_KEY = 'tapturf_app_tournament_score_links_v1';
const HANDOFF_FOR_MS = 30 * 60_000;

/** "Score live" on a match: keep the hand-off and open the scorer. */
export async function scoreFixture(code: string, r: Resolved, title: string, overs: number | null, tournamentName: string, kind: MatchKind | null = null): Promise<void> {
  if (r.home == null || r.away == null) return;
  const h: Handoff = {
    code,
    fixture: r.fixture.id,
    title,
    teamA: r.homeName ?? r.homeLabel,
    teamB: r.awayName ?? r.awayLabel,
    overs,
    pin: r.filled ? { home: r.home, away: r.away } : null,
    tournamentName,
    kind,
    at: Date.now(),
  };
  await writeKey(HANDOFF_KEY, JSON.stringify(h));
  router.push({ pathname: '/tools/cricket-scorer', params: { tournament: code, fixture: String(r.fixture.id) } });
}

/** The hand-off for this tournament and match, while it is fresh. */
export async function readHandoff(code: string, fixture: string): Promise<Handoff | null> {
  try {
    const h = JSON.parse((await readKey(HANDOFF_KEY)) || 'null') as Handoff | null;
    if (!h || h.code !== code || String(h.fixture) !== fixture || Date.now() - h.at > HANDOFF_FOR_MS) return null;
    return h;
  } catch {
    return null;
  }
}

async function links(): Promise<ScoreLink[]> {
  try {
    const o = JSON.parse((await readKey(LINKS_KEY)) || '[]') as unknown;
    return Array.isArray(o) ? (o as ScoreLink[]).filter((l) => l && typeof l.matchId === 'string') : [];
  } catch {
    return [];
  }
}

/** A scorer match was started for this hand-off. */
export async function rememberLink(matchId: string, h: Handoff): Promise<void> {
  const list = (await links()).filter((l) => l.matchId !== matchId);
  list.unshift({ matchId, code: h.code, fixture: h.fixture, title: h.title, pin: h.pin, tournamentName: h.tournamentName, linked: false, at: Date.now() });
  await writeKey(LINKS_KEY, JSON.stringify(list.slice(0, 30)));
  await writeKey(HANDOFF_KEY, '');
}

export async function linkFor(matchId: string): Promise<ScoreLink | null> {
  return (await links()).find((l) => l.matchId === matchId) ?? null;
}

/** This phone's own scorer match for a tournament's match, if it started one. */
export async function matchFor(code: string, fixture: number): Promise<ScoreLink | null> {
  return (await links()).find((l) => l.code === code && l.fixture === fixture) ?? null;
}

/**
 * Put the scorecard on the match. ok, or why not (in the website's words). Needs this phone's tournament secret
 * (organiser, manager or scorer); a scorer may do this one change.
 */
export async function linkScorecard(l: ScoreLink, liveCode: string): Promise<'ok' | string> {
  const entry = await tournamentSecret(l.code);
  if (!entry) return "This phone can't change this tournament. Open it on the phone that set it up, or sign in with the account it is kept with.";
  try {
    const res = await fetch(`${API_BASE}/api/tournament/${l.code}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ secret: entry.secret, op: 'live_link', id: l.fixture, liveCode, ...(l.pin ?? {}) }),
    });
    if (res.ok) {
      const list = await links();
      const i = list.findIndex((x) => x.matchId === l.matchId);
      if (i >= 0) list[i] = { ...list[i], linked: true };
      await writeKey(LINKS_KEY, JSON.stringify(list));
      return 'ok';
    }
    const b = (await res.json().catch(() => null)) as { error?: string } | null;
    if (b?.error === 'forbidden') return 'Your access to this tournament has changed. Try again in a moment.';
    if (b?.error === 'gone') return 'This tournament has been taken down.';
    return "Couldn't link the scorecard to the match just now. It will try again.";
  } catch {
    return "Couldn't link the scorecard to the match just now. It will try again.";
  }
}
