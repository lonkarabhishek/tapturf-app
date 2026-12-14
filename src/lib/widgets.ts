import { ExtensionStorage } from '@bacons/apple-targets';
import { Platform } from 'react-native';

import { ownTitle } from '@/lib/games';
import { fetchMyGames, gameOver, type MyGame } from '@/lib/me';

/**
 * Feeds the iPhone widgets (targets/widget) through the shared App Group, real data only, each written when the app
 * shows that thing and cleared on sign-out (refreshWidgets(null)). In Expo Go and on Android the storage is a no-op.
 *   nextGame  My next game, and This week (its "week": the account's games in the next 7 days)   Home
 *   player    Player card and Streak (name, @username, games, Turfers, medals, weekly streak)  Home
 *   nearby    Games near you (open games with spots, the Games place setting)                    Home
 *   liveMatch Live score (the match last followed: score, overs, the line, last balls)           a live score
 *   auction   Live auction (the auction last followed: player up, bid, leader, sold count)       an auction
 *   owner     My turf (an approved owner or manager only: page views, Call and WhatsApp taps)    Manage home
 * A widget shows when its data was written, so an old score never reads as live.
 */

const storage = new ExtensionStorage('group.in.tapturf.app');

function put(key: string, value: unknown | null) {
  if (Platform.OS !== 'ios') return;
  try {
    if (value === null) storage.remove(key);
    else storage.set(key, JSON.stringify({ ...(value as object), at: Date.now() }));
    ExtensionStorage.reloadWidget();
  } catch {
    /* no widget storage on this phone */
  }
}

const startMs = (g: MyGame): number => Date.parse(`${g.date}T${(g.start_time ?? '00:00').slice(0, 5)}:00+05:30`);

/** The account's next game that hasn't finished: hosting or joined, soonest first. */
export function pickNextGame(games: MyGame[], now = Date.now()): MyGame | null {
  return games.filter((g) => !gameOver(g) && Number.isFinite(startMs(g)) && startMs(g) + 2 * 3600 * 1000 > now).sort((a, b) => startMs(a) - startMs(b))[0] ?? null;
}

export async function refreshWidgets(profileId: string | null): Promise<void> {
  if (Platform.OS !== 'ios') return;
  try {
    if (!profileId) {
      for (const k of ['nextGame', 'player', 'nearby', 'liveMatch', 'auction', 'owner']) storage.remove(k);
    } else {
      const r = await fetchMyGames(profileId);
      if (r.error && !r.data.length) return;
      const g = pickNextGame(r.data);
      const weekEnd = Date.now() + 7 * 86_400_000;
      const week = r.data
        .filter((x) => !gameOver(x) && startMs(x) + 2 * 3600 * 1000 > Date.now() && startMs(x) < weekEnd)
        .sort((a, b) => startMs(a) - startMs(b))
        .slice(0, 6)
        .map((x) => ({ id: x.id, title: ownTitle(x.title, x.sport) || titleOf(x.sport), startsAt: startMs(x), venue: x.venue ?? '', hosting: x.hosting }));
      if (!g) storage.remove('nextGame');
      else
        storage.set(
          'nextGame',
          JSON.stringify({
            id: g.id,
            title: ownTitle(g.title, g.sport) || titleOf(g.sport),
            sport: g.sport ?? '',
            startsAt: startMs(g),
            venue: g.venue ?? '',
            players: g.current_players ?? 0,
            max: g.max_players ?? 0,
            hosting: g.hosting,
            week,
          }),
        );
    }
    ExtensionStorage.reloadWidget();
  } catch {
    /* no widget storage on this phone */
  }
}

const titleOf = (sport: string | null | undefined) => (sport ? sport.charAt(0).toUpperCase() + sport.slice(1).replace(/[_-]+/g, ' ') : 'Game');

/** Player card and Streak: what the account's own Me tab shows. */
export function feedPlayer(p: { name: string; username: string | null; games: number; people: number; medals: number; streak: { current: number; best: number; thisWeek: boolean; weeks: boolean[] } | null } | null) {
  put('player', p);
}

/** Games near you: up to 3 open games with spots left, as Home lists them. */
export function feedNearby(where: string, games: { id: string; title: string; startsAt: number; venue: string; left: number }[]) {
  put('nearby', { where, games: games.slice(0, 3) });
}

/** Live score: the match last followed, while it is live or just finished. */
export function feedLiveMatch(m: { code: string; title: string; line: string; detail: string; balls: string[]; live: boolean } | null) {
  put('liveMatch', m);
}

/** Live auction: the auction last followed. */
export function feedAuction(a: { code: string; name: string; status: string; player: string | null; bid: string | null; leader: string | null; sold: number; total: number; endsAt: number | null } | null) {
  put('auction', a);
}

/** My turf: only from the Manage home, which only an approved owner or manager reaches; counts, never bookings. */
export function feedOwner(o: { turf: string; days: number; views: number; calls: number; whatsapp: number } | null) {
  put('owner', o);
}
