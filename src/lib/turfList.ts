import { distanceKm } from '@/lib/location';
import { loadHeat, loadTrending, playsSport, matchesSearch, type MapTurf } from '@/lib/map';
import { supabase } from '@/lib/supabase';
import type { TurfCard } from '@/lib/turfs';

/**
 * The Turfs tab's whole list. GET /api/turfs/near stops at 24 (the website's MAX_LIMIT), so past those the tab works
 * from GET /api/map/turfs: every active turf with a location, public listing fields only (the map's own list, read
 * once and kept). Sorting and filters run here on the phone; the list shows 10 at a time.
 */

/** The city last picked on the Turfs tab (kept on the phone). */
export const CITY_KEY = 'tapturf_near_city_v1';

export type Placed = MapTurf & { km: number };

/** Every turf with its distance from `at`, nearest first. */
export function placeAll(all: MapTurf[], at: { lat: number; lng: number }): Placed[] {
  return all.map((t) => ({ ...t, km: distanceKm(at, { lat: t.lat, lng: t.lng }) })).sort((a, b) => a.km - b.km);
}

export type Sort = 'near' | 'cheap' | 'rated';
export type Narrow = { search: string; sport: string | null; cap: number | null; owner: boolean; lit: Set<string> | null; open24?: boolean };

const priceOf = (t: Placed) => t.hourly ?? t.reported;

/** The list as filtered and sorted. A search looks through every turf in India, nearest first. */
export function narrowList(all: Placed[], n: Narrow, sort: Sort): Placed[] {
  const list = all.filter((t) => {
    if (n.search.trim() && !matchesSearch(t, n.search)) return false;
    if (n.sport && !playsSport(t, n.sport)) return false;
    if (n.cap != null) {
      const p = priceOf(t);
      if (p == null || p > n.cap) return false;
    }
    if (n.owner && !t.claimed) return false;
    if (n.open24 && !t.open24) return false;
    if (n.lit && !n.lit.has(t.k)) return false;
    return true;
  });
  if (sort === 'cheap') return [...list].sort((a, b) => (priceOf(a) ?? Infinity) - (priceOf(b) ?? Infinity) || a.km - b.km);
  if (sort === 'rated') return [...list].sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || b.reviews - a.reviews || a.km - b.km);
  return list;
}

/** A card from the map's fields. Its id is the turf's key (slug, else id): the card looks the id up when tapped. */
export function mapCard(t: Placed): TurfCard {
  return {
    id: t.k,
    slug: t.k,
    name: t.name,
    address: t.place || null,
    area: null,
    city: t.city || null,
    lat: t.lat,
    lng: t.lng,
    rating: t.rating,
    total_reviews: t.reviews || null,
    cover_image: t.photo,
    images: t.photo ? [t.photo] : [],
    sports: t.sports,
    claimed: t.claimed,
    hourly: t.hourly,
    reported: t.reported,
    distanceKm: t.km,
  };
}

/**
 * Keys (slug, else id) of turfs with floodlights, for the Floodlights filter (the map's list does not carry it).
 * Read from the public turfs table only when the filter is turned on, then kept.
 */
let litOnce: Promise<Set<string> | null> | null = null;
export function floodlitKeys(): Promise<Set<string> | null> {
  litOnce ??= (async () => {
    const out = new Set<string>();
    for (let from = 0; from < 20000; from += 1000) {
      const { data, error } = await supabase()
        .from('turfs')
        .select('id, slug')
        .eq('has_floodlights', true)
        .range(from, from + 999);
      if (error || !Array.isArray(data)) {
        litOnce = null;
        return null;
      }
      for (const r of data as { id?: unknown; slug?: unknown }[]) {
        if (typeof r.slug === 'string' && r.slug) out.add(r.slug);
        if (typeof r.id === 'string') out.add(r.id);
      }
      if (data.length < 1000) break;
    }
    return out;
  })();
  return litOnce;
}

export type Hot = { t: Placed; rank: number | null; level: number | null };

/**
 * Trending near you, at most `limit`: first any of India's 10 most viewed of the last 7 days within 60 km (by rank), then
 * the most viewed nearby over the last 30 days (the map's Popular levels 5, then 4, within 25 km, nearest first).
 * Empty when none are close: nothing from far away is shown as near.
 */
export async function hotNear(all: Placed[], limit = 5): Promise<Hot[]> {
  const [trend, heat] = await Promise.all([loadTrending().catch(() => null), loadHeat().catch(() => null)]);
  const byKey = new Map(all.map((t) => [t.k, t] as const));
  const out: Hot[] = [];
  const taken = new Set<string>();
  for (const x of [...(trend?.list ?? [])].sort((a, b) => a.r - b.r)) {
    const t = byKey.get(x.k);
    if (t && t.km <= 60 && !taken.has(t.k)) {
      out.push({ t, rank: x.r, level: null });
      taken.add(t.k);
    }
  }
  const warm = (heat ?? [])
    .map((h) => ({ t: byKey.get(h.k), level: h.level }))
    .filter((h): h is { t: Placed; level: 1 | 2 | 3 | 4 | 5 } => !!h.t && h.t.km <= 25 && h.level >= 4)
    .sort((a, b) => b.level - a.level || a.t.km - b.t.km);
  for (const h of warm) {
    if (out.length >= limit) break;
    if (taken.has(h.t.k)) continue;
    out.push({ t: h.t, rank: null, level: h.level });
    taken.add(h.t.k);
  }
  return out.slice(0, limit);
}

/** India's 10 most viewed turfs of the last 7 days (/api/map/trending), by rank, with the distance from `at` when known. */
export async function hotIndia(all: MapTurf[], at: { lat: number; lng: number } | null): Promise<Hot[]> {
  const trend = await loadTrending().catch(() => null);
  const byKey = new Map(all.map((t) => [t.k, t] as const));
  const out: Hot[] = [];
  for (const x of [...(trend?.list ?? [])].sort((a, b) => a.r - b.r)) {
    const t = byKey.get(x.k);
    if (t) out.push({ t: { ...t, km: at ? distanceKm(at, { lat: t.lat, lng: t.lng }) : NaN }, rank: x.r, level: null });
  }
  return out;
}

const sportKey = (s: string) => s.toLowerCase().replace(/[_-]/g, ' ').replace(/\s+/g, ' ').trim();
export const sportLabel = (s: string) => sportKey(s).replace(/^\w/, (m) => m.toUpperCase());

/** The sports played at the most turfs within 25 km (at most `n`), as labels. */
export function sportsNear(all: Placed[], n = 8): string[] {
  const m = new Map<string, number>();
  for (const t of all) {
    if (t.km > 25) break;
    for (const s of new Set(t.sports.map(sportKey))) if (s) m.set(s, (m.get(s) ?? 0) + 1);
  }
  return [...m.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([s]) => sportLabel(s));
}

/** Explore's area rows: the areas (the listing's locality) with the most turfs within 12 km, at least 3 each, at most `n`. */
export function areaRows(all: Placed[], n = 4): { area: string; turfs: Placed[] }[] {
  const m = new Map<string, Placed[]>();
  for (const t of all) {
    if (t.km > 12) break;
    if (!t.place) continue;
    m.set(t.place, [...(m.get(t.place) ?? []), t]);
  }
  return [...m.entries()]
    .filter(([, l]) => l.length >= 3)
    .sort((a, b) => b[1].length - a[1].length || a[1][0].km - b[1][0].km)
    .slice(0, n)
    .map(([area, turfs]) => ({ area, turfs: turfs.slice(0, 12) }));
}

/** Owner-managed (claimed) turfs within 100 km, nearest first. */
export function ownersNear(all: Placed[]): Placed[] {
  return all.filter((t) => t.claimed && t.km <= 100).slice(0, 12);
}

/**
 * Explore's court rows (the site owner, 12 Dec 2026: "add Badminton courts, basketball courts etc in Turfs"): one row per
 * sport below, in this order, with the venues that list it within 25 km, nearest first, 12 at most; a sport with fewer than
 * 3 such venues has no row. `sport` is the label the sport chips and the search screen use.
 */
export const COURT_SPORTS: { sport: string; title: string }[] = [
  { sport: 'Badminton', title: 'Badminton courts' },
  { sport: 'Pickleball', title: 'Pickleball courts' },
  { sport: 'Basketball', title: 'Basketball courts' },
  { sport: 'Volleyball', title: 'Volleyball courts' },
  { sport: 'Futsal', title: 'Futsal courts' },
  { sport: 'Table tennis', title: 'Table tennis' },
  { sport: 'Padel', title: 'Padel courts' },
  { sport: 'Tennis', title: 'Tennis courts' },
  { sport: 'Swimming', title: 'Swimming pools' },
];

export function courtRows(all: Placed[], minimum = 3): { sport: string; title: string; turfs: Placed[] }[] {
  return COURT_SPORTS.map(({ sport, title }) => {
    const key = sportKey(sport);
    const turfs = all.filter((t) => t.km <= 25 && t.sports.some((s) => sportKey(s) === key)).slice(0, 12);
    return { sport, title, turfs };
  }).filter((r) => r.turfs.length >= minimum);
}
