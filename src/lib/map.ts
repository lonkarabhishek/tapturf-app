import { api } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import { isOwnerPhoto } from '@/lib/turfPhotos';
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
      // Every active turf (the site owner, 19 Dec 2026: "Do the safe version"; from 16 Dec to then the app listed
      // claimed turfs only). An unclaimed one shows its sport drawn, never a photo (withOwnerPhotos below), and its page
      // is src/components/unclaimed-turf.tsx.
      if (t && !seen.has(t.k)) {
        seen.add(t.k);
        out.push(t.claimed ? t : listingOnly(t));
      }
    }
    return withOwnerPhotos(out);
  });
  return turfsOnce;
}

/**
 * An unclaimed turf as the app shows it: its name, place, sports and pin. Its rating, prices and photo come from
 * copies of other sites' listings (Google's among them), so they are dropped here, once, for every list and the map.
 */
export function listingOnly(t: MapTurf): MapTurf {
  return { ...t, rating: null, reviews: 0, hourly: null, reported: null, photo: null };
}

/**
 * The map's list carries one photo per turf, its cover, which for most turfs is a copy of a Google photo the app
 * does not show (src/lib/turfPhotos.ts). Only a claimed turf (a few dozen) can have an owner's photo, so the claimed
 * ones' photos are read once and each shows its first cleared owner photo; every other turf, claimed or not, keeps
 * its drawn sport. An unclaimed turf's cover is never shown.
 */
async function withOwnerPhotos(list: MapTurf[]): Promise<MapTurf[]> {
  if (!list.length) return list;
  try {
    const { data } = await supabase().from('turfs').select('id, slug, images').eq('claimed', true).eq('is_active', true).limit(500);
    const own = new Map<string, string>();
    for (const r of (data ?? []) as { id: string; slug: string | null; images: unknown }[]) {
      const first = Array.isArray(r.images) ? (r.images as unknown[]).find(isOwnerPhoto) : undefined;
      if (typeof first === 'string') {
        own.set(r.id, first);
        if (r.slug) own.set(r.slug, first);
      }
    }
    return list.map((t) => ({ ...t, photo: t.claimed ? (own.get(t.k) ?? (isOwnerPhoto(t.photo) ? t.photo : null)) : null }));
  } catch {
    return list.map((t) => ({ ...t, photo: t.claimed && isOwnerPhoto(t.photo) ? t.photo : null }));
  }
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
