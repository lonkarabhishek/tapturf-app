import { api } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import { KIND_NOT_SET, kindLabel, readKind, type MatchKind } from '@/shared/cricket/kind';
import type { Career, KindLine } from '@/shared/stats/career';
import { readImported, type Imported } from '@/shared/stats/imported';

/**
 * A player's public profile, as the website's /u/<username> reads it: the
 * profile_get database function (open to the public key; the website's
 * lib/profile/publicProfile.ts). Only people who left "Let others find and
 * tag me" on have one. It gives the name, photo, join date and verified
 * tick, never a phone or email. The numbers and medals on the website's
 * page are worked out on its server and are not readable from here.
 */

export type PublicProfile = { u: string; name: string; photo: string | null; since: string | null; verified: boolean };
export type ProfileRead = { ok: true; profile: PublicProfile } | { ok: true; movedTo: string } | { ok: false; missing: boolean; error: string };

export const USERNAME_RE = /^[A-Za-z][A-Za-z0-9_]{2,19}$/;

export async function fetchPublicProfile(raw: string): Promise<ProfileRead> {
  if (!USERNAME_RE.test(raw)) return { ok: false, missing: true, error: 'No such player.' };
  try {
    const { data, error } = await supabase().rpc('profile_get', { p_username: raw.toLowerCase() });
    if (error) return { ok: false, missing: false, error: 'TapTurf is not answering. Try again.' };
    const d = data && typeof data === 'object' ? (data as Record<string, unknown>) : null;
    if (d && typeof d.moved_to === 'string' && USERNAME_RE.test(d.moved_to)) return { ok: true, movedTo: d.moved_to };
    if (!d || typeof d.u !== 'string' || typeof d.name !== 'string') return { ok: false, missing: true, error: 'No such player.' };
    const photo = typeof d.photo === 'string' && /^https:\/\//.test(d.photo) ? d.photo : null;
    return { ok: true, profile: { u: d.u, name: d.name.replace(/\s+/g, ' ').trim().slice(0, 60) || d.u, photo, since: typeof d.since === 'string' ? d.since : null, verified: d.verified === true } };
  } catch {
    return { ok: false, missing: false, error: 'No connection. Try again.' };
  }
}

/** "Joined March 2026". */
export function joined(since: string | null): string | null {
  if (!since) return null;
  const t = new Date(since);
  return Number.isNaN(t.getTime()) ? null : `Joined ${t.toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' })}`;
}

export const profileUrl = (u: string) => `https://www.tapturf.in/u/${encodeURIComponent(u)}`;

/* ------------------------------------------------------------------ */
/* The rest of a public profile (proposed website route)               */
/* ------------------------------------------------------------------ */

/**
 * The numbers, medals, reviewed turfs and cricket stats of a public
 * profile, from GET /api/profile/<username>: a read-only route proposed in
 * docs/proposals/profile-api.md that returns exactly what the public
 * /u/<username> page shows. Until the website has it (it answers 404),
 * this gives null and the profile shows its header only. Every field is
 * checked; anything unexpected is dropped.
 */
export type ProfileNumbers = { games: number; hosted: number; turfs: number; cities: number; sports: number; reviews: number; bestStreak: number; streak: number; turfers: number | null };
export type ProfileMedal = { id: string; name: string; blurb: string };
export type ProfileReview = { turfId: string; name: string; cityLabel: string | null; rating: number };
export type ProfileExtras = {
  numbers: ProfileNumbers | null;
  medals: ProfileMedal[];
  reviewed: ProfileReview[];
  career: Career | null;
  /** A full career per type of cricket played (the website's careerByKind), for the stats filter. */ careerByKind: { kind: MatchKind; career: Career }[];
  imported: Imported | null;
  founding: boolean;
};

const obj = (x: unknown): Record<string, unknown> | null => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Record<string, unknown>) : null);
const whole = (x: unknown): number => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? Math.floor(x) : 0);
const text = (x: unknown, max: number): string => (typeof x === 'string' ? x.replace(/\s+/g, ' ').trim().slice(0, max) : '');

function readNumbers(x: unknown): ProfileNumbers | null {
  const o = obj(x);
  if (!o) return null;
  const t = o.turfers;
  return {
    games: whole(o.games),
    hosted: whole(o.hosted),
    turfs: whole(o.turfs),
    cities: whole(o.cities),
    sports: whole(o.sports),
    reviews: whole(o.reviews),
    bestStreak: whole(o.bestStreak),
    streak: whole(o.streak),
    turfers: typeof t === 'number' && Number.isInteger(t) && t >= 0 ? t : null,
  };
}

/** Career totals as the website sends them; null unless every part is there. */
export function readCareer(x: unknown): Career | null {
  const o = obj(x);
  const bat = obj(o?.bat);
  const bowl = obj(o?.bowl);
  const field = obj(o?.field);
  if (!o || !bat || !bowl || !field || whole(o.matches) < 1) return null;
  const s = (v: unknown) => text(v, 12);
  const best = (v: unknown) => (typeof v === 'string' ? text(v, 12) : null);
  const byKind = readByKind(o.byKind);
  return {
    matches: whole(o.matches),
    won: whole(o.won),
    lost: whole(o.lost),
    tied: whole(o.tied),
    potm: whole(o.potm),
    bat: { inns: whole(bat.inns), notOut: whole(bat.notOut), runs: whole(bat.runs), balls: whole(bat.balls), best: best(bat.best), avg: s(bat.avg), sr: s(bat.sr), fours: whole(bat.fours), sixes: whole(bat.sixes) },
    bowl: {
      inns: whole(bowl.inns),
      balls: whole(bowl.balls),
      overs: s(bowl.overs),
      runs: whole(bowl.runs),
      wickets: whole(bowl.wickets),
      best: best(bowl.best),
      econ: s(bowl.econ),
      avg: s(bowl.avg),
      maidens: whole(bowl.maidens),
    },
    field: { catches: whole(field.catches), stumpings: whole(field.stumpings), runOuts: whole(field.runOuts), total: whole(field.total) },
    ...(byKind.length ? { byKind } : {}),
  };
}

function readCareerByKind(x: unknown): { kind: MatchKind; career: Career }[] {
  if (!Array.isArray(x)) return [];
  return x.slice(0, 12).flatMap((v) => {
    const o = obj(v);
    const kind = readKind(o?.kind);
    const career = kind ? readCareer(o?.career) : null;
    return kind && career ? [{ kind, career }] : [];
  });
}

/** The website's career.byKind (lib/stats/career.ts), its labels made again here from the kind. */
function readByKind(x: unknown): KindLine[] {
  if (!Array.isArray(x)) return [];
  return x.slice(0, 12).flatMap((v) => {
    const l = obj(v);
    if (!l) return [];
    const kind = readKind(l.kind);
    if (l.kind != null && !kind) return [];
    return [{ kind, label: kind ? kindLabel(kind) : KIND_NOT_SET, matches: whole(l.matches), runs: whole(l.runs), wickets: whole(l.wickets) }];
  });
}

export async function fetchProfileExtras(u: string): Promise<ProfileExtras | null> {
  if (!USERNAME_RE.test(u)) return null;
  const r = await api<unknown>(`/api/profile/${encodeURIComponent(u)}`);
  if (!r.ok) return null;
  const b = obj(r.body);
  if (!b) return null;
  const p = obj(b.passport);
  const medals: ProfileMedal[] = (Array.isArray(p?.medals) ? p.medals : [])
    .map((m) => obj(m))
    .filter((m): m is Record<string, unknown> => !!m && typeof m.id === 'string')
    .map((m) => ({ id: String(m.id), name: text(m.name, 40), blurb: text(m.blurb, 120) }))
    .filter((m) => m.name)
    .slice(0, 60);
  const reviewed: ProfileReview[] = (Array.isArray(p?.reviewed) ? p.reviewed : [])
    .map((x) => obj(x))
    .filter((x): x is Record<string, unknown> => !!x && typeof x.turfId === 'string' && typeof x.name === 'string')
    .map((x) => ({ turfId: String(x.turfId), name: text(x.name, 60), cityLabel: typeof x.cityLabel === 'string' ? text(x.cityLabel, 40) : null, rating: Math.min(5, whole(x.rating)) }))
    .slice(0, 30);
  return { numbers: readNumbers(p?.numbers), medals, reviewed, career: readCareer(b.career), careerByKind: readCareerByKind(b.careerByKind), imported: readImported(b.imported ?? null), founding: b.founding === true };
}
