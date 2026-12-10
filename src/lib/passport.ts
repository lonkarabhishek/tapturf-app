import { api } from '@/lib/api';

/**
 * The signed-in person's passport (GET /api/me/passport, the website's
 * lib/profile/types.ts PassportResponse): the numbers behind the Home tiles,
 * turfs and sports played, the people played with, and every medal, earned
 * or locked. The WhatsApp numbers it may carry are never read here.
 */

export type TurfStamp = { turfId: string; name: string; cityLabel: string; first: string; last: string; games: number; sport: string };
export type PlaceStamp = { key: string; label: string; first: string; games: number };
export type Person = { key: string; name: string; photo: string | null; username: string | null; together: number; last: string; medal: string | null };
export type PassportMedal = { id: string; name: string; blurb: string; earned: boolean; earnedOn: string | null; need: string; progress: number; tier: number };
export type Passport = {
  numbers: { games: number; hosted: number; turfs: number; cities: number; sports: number; reviews: number };
  turfs: TurfStamp[];
  cities: PlaceStamp[];
  sports: PlaceStamp[];
  /** Everyone played with, as Home counts them (the list above can be shorter: it drops accounts without a name). */
  turfers: number;
  people: Person[];
  medals: PassportMedal[];
};

const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const str = (v: unknown, max = 120): string => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
const day = (v: unknown): string => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : '');
const USERNAME = /^[a-z][a-z0-9_]{2,19}$/;
const PHOTO = /^https:\/\//;
const keep = <T,>(xs: unknown, f: (x: unknown) => T | null): T[] => list(xs).map(f).filter((x): x is T => x !== null);

function toPlace(raw: unknown): PlaceStamp | null {
  const o = obj(raw);
  const label = o ? str(o.label, 60) : '';
  return o && label ? { key: str(o.key, 60) || label, label, first: day(o.first), games: num(o.games) } : null;
}

export function toPassport(raw: unknown): Passport | null {
  const b = obj(raw);
  const p = obj(b?.passport);
  if (!b || !p) return null;
  const n = obj(p.numbers) ?? {};
  const stamps = obj(p.stamps) ?? {};
  return {
    numbers: { games: num(n.games), hosted: num(n.hosted), turfs: num(n.turfs), cities: num(n.cities), sports: num(n.sports), reviews: num(n.reviews) },
    turfs: keep(stamps.turfs, (r) => {
      const o = obj(r);
      return o && typeof o.turfId === 'string'
        ? { turfId: o.turfId, name: str(o.name, 80) || 'Turf', cityLabel: str(o.cityLabel, 60), first: day(o.first), last: day(o.last), games: num(o.games), sport: str(o.sport, 30) }
        : null;
    }),
    cities: keep(stamps.cities, toPlace),
    sports: keep(stamps.sports, toPlace),
    turfers: num(obj(b.played)?.people),
    people: keep(b.playedWith, (r) => {
      const o = obj(r);
      const name = o ? str(o.name, 60) : '';
      if (!o || !name) return null;
      const username = typeof o.username === 'string' && USERNAME.test(o.username) ? o.username : null;
      const photo = typeof o.photo === 'string' && PHOTO.test(o.photo) ? o.photo : null;
      const medal = str(obj(o.badge)?.medal, 40) || null;
      return { key: str(o.key, 80) || name, name, photo, username, together: num(o.together), last: day(o.last), medal };
    }),
    medals: keep(p.medals, (r) => {
      const o = obj(r);
      if (!o || typeof o.id !== 'string') return null;
      const progress = typeof o.progress === 'number' && Number.isFinite(o.progress) ? Math.min(1, Math.max(0, o.progress)) : 0;
      return { id: o.id, name: str(o.name, 60) || 'Medal', blurb: str(o.blurb, 160), earned: o.earned === true, earnedOn: day(o.earnedOn) || null, need: str(o.need, 120), progress, tier: num(o.tier) };
    }),
  };
}

export type PassportRead = { ok: true; data: Passport } | { ok: false; login: boolean; error: string };

export async function fetchPassport(): Promise<PassportRead> {
  const r = await api<unknown>('/api/me/passport', { auth: true });
  if (!r.ok) return { ok: false, login: r.status === 401, error: r.error };
  const data = toPassport(r.body);
  return data ? { ok: true, data } : { ok: false, login: false, error: 'TapTurf sent something this app does not understand.' };
}

/** "12 Mar 2026" from an India date. */
export function shortDay(d: string): string {
  if (!d) return '';
  const t = new Date(`${d}T12:00:00+05:30`);
  return Number.isNaN(t.getTime()) ? '' : t.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });
}
