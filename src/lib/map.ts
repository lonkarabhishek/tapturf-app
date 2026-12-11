import { api } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import { coord, obj, toMapTurf, type HeatPoint, type MapTurf, type Trending } from '@/lib/mapData';
import { enoughTrending, parseTrendWindow, parseTrending } from '@/shared/map/trendWire';

export { matchesSearch, playsSport, type HeatPoint, type MapTurf, type Trending } from '@/lib/mapData';

/**
 * The map's data, read from the same public routes the website's /map uses
 * (tapturf-next/app/api/map/*): every active turf with a location
 * (GET /api/map/turfs, public listing fields only, never a phone), the
 * Popular levels (GET /api/map/heat: 1 to 5 by page views over 30 days,
 * never a count) and Trending (GET /api/map/trending: the top ten by views
 * in a window the database picks). All are cached by Vercel for everyone;
 * the app reads each at most once per run, and only reads. The website
 * counts map views (POST /api/map/views); the app does not send any.
 */

let turfsOnce: Promise<MapTurf[] | null> | null = null;
let heatOnce: Promise<HeatPoint[] | null> | null = null;
let trendOnce: Promise<Trending | null> | null = null;

export function loadMapTurfs(): Promise<MapTurf[] | null> {
  turfsOnce ??= api<{ turfs?: unknown }>('/api/map/turfs').then((r) => {
    if (!r.ok || !Array.isArray(r.body?.turfs)) {
      turfsOnce = null;
      return null;
    }
    const seen = new Set<string>();
    const out: MapTurf[] = [];
    for (const raw of r.body.turfs) {
      const t = toMapTurf(raw);
      if (t && !seen.has(t.k)) {
        seen.add(t.k);
        out.push(t);
      }
    }
    return out;
  });
  return turfsOnce;
}

export function loadHeat(): Promise<HeatPoint[] | null> {
  heatOnce ??= api<{ heat?: unknown }>('/api/map/heat').then((r) => {
    if (!r.ok) {
      heatOnce = null;
      return null;
    }
    const list = Array.isArray(r.body?.heat) ? r.body.heat : [];
    const out: HeatPoint[] = [];
    for (const h of list) {
      const o = obj(h);
      const l = o?.l;
      if (!o || typeof o.k !== 'string' || !coord(o.y, o.x) || !(l === 1 || l === 2 || l === 3 || l === 4 || l === 5)) continue;
      out.push({ k: o.k, lat: o.y as number, lng: o.x as number, level: l });
    }
    return out;
  });
  return heatOnce;
}

export function loadTrending(): Promise<Trending | null> {
  trendOnce ??= api<unknown>('/api/map/trending').then((r) => {
    if (!r.ok) {
      trendOnce = null;
      return null;
    }
    return { window: parseTrendWindow(r.body), list: enoughTrending(parseTrending(r.body)) };
  });
  return trendOnce;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SLUG = /^[a-z0-9-]{1,120}$/;

/** The turf's id for its page in the app: the key itself when it is an id, else looked up by its slug (a public column). */
export async function turfIdFor(k: string): Promise<string | null> {
  if (UUID.test(k)) return k;
  if (!SLUG.test(k)) return null;
  const { data } = await supabase().from('turfs').select('id').eq('slug', k).maybeSingle();
  const id = (data as { id?: unknown } | null)?.id;
  return typeof id === 'string' ? id : null;
}
