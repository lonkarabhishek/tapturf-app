import { deskSecret, ownerToken } from '@/lib/auctionStore';
import { addDaysIST, todayIST } from '@/lib/games';
import { fetchIncoming, fetchMyGames, gameOver, type GameRequest, type Home, type HomeAuction, type MyGame, type Played } from '@/lib/me';
import { readKey, writeKey } from '@/lib/store';
import { api } from '@/lib/api';
import { derive, restoreMatch } from '@/shared/cricket/scoring';

/**
 * Home's one main card (docs/roadmap.md, adaptive Home): what the person is
 * in the middle of, picked by plain rules in a fixed order, never by a
 * model. Each rule reads only what the account APIs or this phone already
 * hold; a rule with nothing to show gives way to the next. Nothing is ever
 * made up: no rule invents a time, a count or a place.
 *
 * Order (most urgent first):
 *  1. a cricket match being scored on this phone
 *  2. an auction you run, live now or set up for today
 *  3. an auction you own a team in, live or coming up
 *  4. a game you host in the next 2 days (players and requests waiting)
 *  5. a game you joined in the next 2 days
 *  6. a tournament of yours with a match live or matches still to play
 *  7. new to TapTurf (no games played): find a game or a turf
 */

export type Focus = {
  key: string;
  kind: 'scoring' | 'auction' | 'owner' | 'hosting' | 'joined' | 'tournament' | 'start';
  /** Small label over the title: "RESUME SCORING". */
  label: string;
  title: string;
  lines: string[];
  /** The main button and where it goes. */
  action: { label: string; href: string };
  /** A second, quieter way on, when there is one. */
  second?: { label: string; href: string };
  /** A live dot beside the label. */
  live?: boolean;
};

const MATCH_KEY = 'tapturf_app_match_v1';

/** The cricket match on this phone's scorer, when one is under way. */
const HIDDEN_KEY = 'tapturf_home_hidden_v1';

/** A scorer match the person deleted the live scorecard of: Home no longer offers to resume it (the site owner, 15 Dec 2026). */
export async function hideFromHome(matchId: string): Promise<void> {
  let list: string[] = [];
  try {
    list = (JSON.parse((await readKey(HIDDEN_KEY)) || '[]') as unknown[]).filter((x): x is string => typeof x === 'string');
  } catch {
    list = [];
  }
  if (!list.includes(matchId)) await writeKey(HIDDEN_KEY, JSON.stringify([matchId, ...list].slice(0, 50)));
}

async function hidden(): Promise<string[]> {
  try {
    return (JSON.parse((await readKey(HIDDEN_KEY)) || '[]') as unknown[]).filter((x): x is string => typeof x === 'string');
  } catch {
    return [];
  }
}

/** The scorer match's live link, when it has one, no longer exists on TapTurf (deleted or turned off). Unknown: false. */
async function liveTakenDown(matchId: string): Promise<boolean> {
  try {
    const l = JSON.parse((await readKey('tapturf_app_live_link_v1_m')) || 'null') as { matchId?: string; code?: string; closed?: boolean } | null;
    if (!l || l.matchId !== matchId || typeof l.code !== 'string') return false;
    if (l.closed) return true;
    const r = await api<{ status?: string }>(`/api/live/${l.code}`);
    if (!r.ok) return r.status === 404 || r.status === 410;
    return r.body?.status === 'stopped' || r.body?.status === 'expired';
  } catch {
    return false;
  }
}

export async function scoringFocus(): Promise<Focus | null> {
  const raw = await readKey(MATCH_KEY).catch(() => null);
  if (!raw) return null;
  try {
    const m = restoreMatch(JSON.parse(raw));
    if (!m || (await hidden()).includes(m.id)) return null;
    // Its live scorecard was taken down (here, on tapturf.in or on another phone): not offered any more.
    if (await liveTakenDown(m.id)) {
      await hideFromHome(m.id);
      return null;
    }
    const v = derive(m);
    if (v.status === 'done') return null;
    // A setup left alone for a day is not "in the middle of" anything.
    const last = m.events.length ? Math.max(...m.events.map((e) => (e as { at?: number }).at ?? 0)) : m.createdAt;
    if (Date.now() - last > 24 * 3_600_000) return null;
    return {
      key: `scoring-${m.id}`,
      kind: 'scoring',
      label: 'RESUME SCORING',
      title: `${v.teams.a.name} vs ${v.teams.b.name}`,
      lines: [v.headline].filter(Boolean),
      action: { label: 'Resume scoring', href: '/tools/cricket-scorer' },
      live: m.events.length > 0,
    };
  } catch {
    return null;
  }
}

const money = (n: number, unit: HomeAuction['unit']) => (unit === 'rupees' ? `₹${n.toLocaleString('en-IN')}` : `${n.toLocaleString('en-IN')} pts`);
const auctionDay = (a: HomeAuction) => (a.at ? a.at.slice(0, 10) : null);

async function auctionFocus(auctions: HomeAuction[]): Promise<Focus | null> {
  const today = todayIST();
  // 2. one you run: live (or paused), or set up for today.
  for (const a of auctions) {
    if (!a.organiser) continue;
    const day = auctionDay(a);
    const soon = a.status === 'setup' && day === today;
    if (a.status !== 'live' && !soon) continue;
    const desk = await deskSecret(a.code);
    const sold = `${a.sold} of ${a.players} players sold`;
    return {
      key: `auction-${a.code}`,
      kind: 'auction',
      label: a.status === 'live' ? (a.paused ? 'YOUR AUCTION · PAUSED' : 'YOUR AUCTION · LIVE') : 'YOUR AUCTION · TODAY',
      title: a.name,
      lines:
        a.status === 'live'
          ? [sold, a.player ? `On the block: ${a.player.name}` : ''].filter(Boolean)
          : [`${a.teams} teams · ${a.players} players`, a.at && a.at.length > 10 ? `Starts ${a.at.slice(11, 16)}` : ''].filter(Boolean),
      action: desk ? { label: a.status === 'live' ? 'Resume auction' : 'Open the desk', href: `/auction/${a.code}/manage` } : { label: 'Open auction', href: `/auction/${a.code}` },
      second: desk ? { label: 'Watch view', href: `/auction/${a.code}` } : undefined,
      live: a.status === 'live' && !a.paused,
    };
  }
  // 3. one you own a team in: live, or coming up (its day today or later, or no day set yet).
  for (const a of auctions) {
    if (!a.owner || a.status === 'done') continue;
    const day = auctionDay(a);
    if (a.status === 'setup' && day && day < today) continue;
    const token = await ownerToken(a.code);
    return {
      key: `owner-${a.code}`,
      kind: 'owner',
      label: a.status === 'live' ? 'YOUR TEAM · AUCTION LIVE' : 'YOUR TEAM · AUCTION COMING UP',
      title: a.owner.team,
      lines: [a.name, `${a.owner.squad} in the squad · ${money(a.owner.left, a.unit)} left`, a.status === 'setup' && day ? `On ${day === today ? 'today' : day}` : ''].filter(Boolean),
      action: token ? { label: a.status === 'live' ? 'Bid now' : 'Open my team', href: `/auction/${a.code}/bid` } : { label: 'Open auction', href: `/auction/${a.code}` },
      live: a.status === 'live' && !a.paused,
    };
  }
  return null;
}

const clock = (t: string | null) => {
  if (!t) return null;
  const [h, m] = t.split(':').map(Number);
  if (!Number.isFinite(h)) return null;
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h >= 12 ? 'pm' : 'am'}`;
};
const dayWord = (day: string) => {
  const today = todayIST();
  if (day === today) return 'Today';
  if (day === addDaysIST(today, 1)) return 'Tomorrow';
  return new Date(`${day}T12:00:00+05:30`).toLocaleDateString('en-IN', { weekday: 'long', timeZone: 'Asia/Kolkata' });
};
const gameName = (g: MyGame) => g.title || `${g.sport ? g.sport[0].toUpperCase() + g.sport.slice(1) : 'Your'} game`;

function gameFocus(games: MyGame[], incoming: GameRequest[]): Focus | null {
  const today = todayIST();
  const until = addDaysIST(today, 2);
  const soon = games.filter((g) => !gameOver(g) && g.date <= until);
  // 4. hosting
  const host = soon.find((g) => g.hosting);
  if (host) {
    const waiting = incoming.filter((r) => r.game_id === host.id && r.status === 'pending').length;
    const have = host.current_players ?? 0;
    const max = host.max_players;
    return {
      key: `host-${host.id}`,
      kind: 'hosting',
      label: waiting ? `YOU'RE HOSTING · ${waiting} ${waiting === 1 ? 'REQUEST' : 'REQUESTS'} WAITING` : "YOU'RE HOSTING",
      title: gameName(host),
      lines: [[dayWord(host.date), clock(host.start_time)].filter(Boolean).join(', '), host.venue ?? '', max ? `${have} of ${max} players in` : ''].filter(Boolean),
      action: { label: waiting ? 'Answer requests' : 'Manage game', href: `/game/${host.id}` },
    };
  }
  // 5. joined
  const joined = soon.find((g) => !g.hosting);
  if (joined) {
    return {
      key: `joined-${joined.id}`,
      kind: 'joined',
      label: "YOU'RE PLAYING",
      title: gameName(joined),
      lines: [[dayWord(joined.date), clock(joined.start_time)].filter(Boolean).join(', '), joined.venue ?? ''].filter(Boolean),
      action: { label: 'Game details', href: `/game/${joined.id}` },
    };
  }
  return null;
}

function tournamentFocus(home: Home | null): Focus | null {
  const t = (home?.tournaments ?? []).find((x) => x.liveNow > 0) ?? (home?.tournaments ?? []).find((x) => x.played < x.fixtures);
  if (!t) return null;
  return {
    key: `tournament-${t.code}`,
    kind: 'tournament',
    label: t.liveNow ? 'YOUR TOURNAMENT · LIVE' : 'YOUR TOURNAMENT',
    title: t.name,
    lines: [t.liveNow ? `${t.liveNow} ${t.liveNow === 1 ? 'match' : 'matches'} live now` : '', `${t.played} of ${t.fixtures} matches played`].filter(Boolean),
    action: { label: 'Table and fixtures', href: `/tournament/${t.code}` },
    live: t.liveNow > 0,
  };
}

/** The main card for someone signed in, from what Home already reads plus their games. */
export async function pickFocus(input: { userId: string; home: Home | null; played: Played | null }): Promise<Focus | null> {
  const scoring = await scoringFocus();
  if (scoring) return scoring;
  const auction = await auctionFocus(input.home?.auctions ?? []);
  if (auction) return auction;
  const [games, incoming] = await Promise.all([fetchMyGames(input.userId), fetchIncoming()]);
  const game = gameFocus(games.data, incoming.ok ? incoming.data : []);
  if (game) return game;
  const tournament = tournamentFocus(input.home);
  if (tournament) return tournament;
  if (input.played && input.played.games === 0) {
    return {
      key: 'start',
      kind: 'start',
      label: 'WELCOME TO TAPTURF',
      title: 'Find your first game',
      lines: ['Join a game near you, or find a turf and get your people together.'],
      action: { label: 'Find a game', href: '/games' },
      second: { label: 'Find a turf', href: '/turfs' },
    };
  }
  return null;
}
