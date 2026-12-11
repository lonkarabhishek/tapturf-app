import { fetchOpenGames, gameCity, gamePoint, type GameRow } from '@/lib/games';
import { distanceKm, whereAmI } from '@/lib/location';
import { readKey } from '@/lib/store';
import { CITIES } from '@/shared/cities';
import { filterNonExpiredGames } from '@/shared/games/expiry';

/**
 * Open games for Home's "Games near you", where the Games tab was last set
 * (tapturf_games_place_v1): near the phone (only if location is already
 * allowed: Home never asks), one city, or anywhere. Games that have
 * started are left out. Real rows only: an empty list hides the section.
 */
export type Nearby = { games: { g: GameRow; away?: number }[]; where: string };

export async function loadNearbyGames(max = 3): Promise<Nearby> {
  const r = await fetchOpenGames();
  const open = filterNonExpiredGames(r.data).filter((g) => (g.max_players ?? 1) > (g.current_players ?? 0));
  let place = 'all';
  let radius = 10;
  try {
    const v = JSON.parse((await readKey('tapturf_games_place_v1')) || '{}') as { place?: string; radius?: number };
    if (typeof v.place === 'string') place = v.place;
    if (typeof v.radius === 'number') radius = v.radius;
  } catch {
    /* none kept */
  }
  if (place === 'near') {
    const here = await whereAmI(false);
    if (here && here !== 'denied') {
      const near = open
        .map((g) => {
          const p = gamePoint(g);
          return { g, away: p ? distanceKm(here, p) : Infinity };
        })
        .filter((x) => x.away <= radius)
        .sort((a, b) => `${a.g.date}${a.g.start_time ?? ''}`.localeCompare(`${b.g.date}${b.g.start_time ?? ''}`));
      return { games: near.slice(0, max), where: `within ${radius} km` };
    }
  }
  if (place.startsWith('city:')) {
    const id = place.slice(5);
    const label = CITIES.find((c) => c.id === id)?.label ?? id;
    return { games: open.filter((g) => gameCity(g)?.id === id).slice(0, max).map((g) => ({ g })), where: `in ${label}` };
  }
  return { games: open.slice(0, max).map((g) => ({ g })), where: 'on TapTurf' };
}
