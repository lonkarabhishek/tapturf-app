/**
 * The map's turf data read back from GET /api/map/turfs without trusting it,
 * and the Turfs tab's filters on it. Pure (no React Native), so it can be
 * checked on its own.
 */

import type { TrendWindow, TrendWire } from '@/shared/map/trendWire';

export type MapTurf = {
  /** The turf page's key: its slug, else its id. */
  k: string;
  name: string;
  lat: number;
  lng: number;
  place: string;
  city: string;
  sports: string[];
  rating: number | null;
  reviews: number;
  /** The lowest listed price an hour, when one is listed. */
  hourly: number | null;
  /** A price players reported, when none is listed (shown with ~, never averaged). */
  reported: number | null;
  photo: string | null;
  open24: boolean;
  claimed: boolean;
};

export type HeatPoint = { k: string; lat: number; lng: number; level: 1 | 2 | 3 | 4 | 5 };
export type Trending = { window: TrendWindow; list: TrendWire[] };

export const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const str = (v: unknown, max = 120): string => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
export const coord = (y: unknown, x: unknown) => typeof y === 'number' && typeof x === 'number' && Number.isFinite(y) && Number.isFinite(x) && Math.abs(y) <= 90 && Math.abs(x) <= 180;
const positive = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;

/** The lowest listed price an hour: per hour as listed, a per-slot price of a known length made hourly, per person none. */
export function hourlyOf(pr: unknown, unit: unknown, slotMinutes: unknown): number | null {
  if (!Array.isArray(pr)) return null;
  const listed = pr.filter(positive);
  if (!listed.length) return null;
  const min = Math.min(...listed);
  if (unit === 'per_person') return null;
  if (unit === 'per_slot') return positive(slotMinutes) ? Math.round((min * 60) / slotMinutes) : null;
  return min;
}

export function toMapTurf(raw: unknown): MapTurf | null {
  const o = obj(raw);
  if (!o || typeof o.k !== 'string' || !o.k || !coord(o.y, o.x)) return null;
  const reported = Array.isArray(o.m) ? o.m.filter(positive) : [];
  return {
    k: o.k.slice(0, 120),
    name: str(o.n, 80) || 'Turf',
    lat: o.y as number,
    lng: o.x as number,
    place: str(o.p, 80),
    city: str(o.c, 40),
    sports: Array.isArray(o.s) ? o.s.map((s) => str(s, 30)).filter(Boolean) : [],
    rating: positive(o.r) && o.r <= 5 ? o.r : null,
    reviews: positive(o.v) ? Math.floor(o.v) : 0,
    hourly: hourlyOf(o.pr, o.u, o.sm),
    reported: reported.length ? Math.min(...reported) : null,
    photo: typeof o.ph === 'string' && o.ph.startsWith('https://') ? o.ph : null,
    open24: o.h === 1,
    claimed: o.o === 1,
  };
}

/** Whether a map turf plays a sport, the way the Turfs tab's Sport filter names them (case and _ / space ignored). */
export function playsSport(t: MapTurf, sport: string): boolean {
  const want = sport.toLowerCase().replace(/[_-]/g, ' ');
  return t.sports.some((s) => s.toLowerCase().replace(/[_-]/g, ' ') === want);
}

/** A name or place search, as the Turfs tab's search box does it. */
export function matchesSearch(t: MapTurf, q: string): boolean {
  const s = q.trim().toLowerCase();
  return !s || t.name.toLowerCase().includes(s) || t.place.toLowerCase().includes(s) || t.city.toLowerCase().includes(s);
}
