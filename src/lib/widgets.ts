import { ExtensionStorage } from '@bacons/apple-targets';
import { Platform } from 'react-native';

import { ownTitle } from '@/lib/games';
import { fetchMyGames, gameOver, type MyGame } from '@/lib/me';

/**
 * Feeds the iPhone widgets (targets/widget): My next game reads "nextGame" from the shared App Group. Written when
 * Home loads for a signed-in account, cleared on sign-out. In Expo Go and on Android the storage is a no-op.
 */

const storage = new ExtensionStorage('group.in.tapturf.app');

const startMs = (g: MyGame): number => Date.parse(`${g.date}T${(g.start_time ?? '00:00').slice(0, 5)}:00+05:30`);

/** The account's next game that hasn't finished: hosting or joined, soonest first. */
export function pickNextGame(games: MyGame[], now = Date.now()): MyGame | null {
  return games.filter((g) => !gameOver(g) && Number.isFinite(startMs(g)) && startMs(g) + 2 * 3600 * 1000 > now).sort((a, b) => startMs(a) - startMs(b))[0] ?? null;
}

export async function refreshWidgets(profileId: string | null): Promise<void> {
  if (Platform.OS !== 'ios') return;
  try {
    if (!profileId) {
      storage.remove('nextGame');
    } else {
      const r = await fetchMyGames(profileId);
      if (r.error && !r.data.length) return;
      const g = pickNextGame(r.data);
      if (!g) storage.remove('nextGame');
      else
        storage.set(
          'nextGame',
          JSON.stringify({
            id: g.id,
            title: ownTitle(g.title, g.sport) || (g.sport ? g.sport.charAt(0).toUpperCase() + g.sport.slice(1).replace(/[_-]+/g, ' ') : 'Game'),
            sport: g.sport ?? '',
            startsAt: startMs(g),
            venue: g.venue ?? '',
            players: g.current_players ?? 0,
            max: g.max_players ?? 0,
            hosting: g.hosting,
          }),
        );
    }
    ExtensionStorage.reloadWidget();
  } catch {
    /* no widget storage on this phone */
  }
}
