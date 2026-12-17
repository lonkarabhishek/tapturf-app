import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';

import { api } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import type { AssistResult } from '@/shared/tournament/assist';
import type { Draft } from '@/shared/tournament/draft';
import { TOURNAMENT_CODE_RE, TOURNAMENT_SECRET_RE, type CreateBody, type Venue } from '@/shared/tournament/types';

/**
 * Setting up a live tournament from the app, as tapturf.in/tournament/new
 * does it (components/tournament/TournamentCreate.tsx and api.ts):
 * GET /api/tournament says whether it can take tournaments; POST
 * /api/tournament with the sign-in creates one. The phone makes the
 * organiser's secret (32 random bytes as hex) and keeps it here; the
 * server keeps only its hash, and with a sign-in the tournament is also
 * kept with the account. Every write later carries the secret in the body.
 */

/** The website's localStorage key and shape (lib/tournament/store.ts), kept on the phone. */
const KEY = 'tapturf_tournaments_v1';
const MAX = 30;

export type HostEntry = { secret: string; name: string; at: number; acct?: string; role?: 'manager' | 'scorer' };
type Store = { v: 1; list: Record<string, HostEntry> };

async function readStore(): Promise<Store> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    const o = raw ? (JSON.parse(raw) as { list?: Record<string, HostEntry> }) : null;
    const list: Record<string, HostEntry> = {};
    for (const [code, e] of Object.entries(o?.list ?? {})) {
      if (TOURNAMENT_CODE_RE.test(code) && e && typeof e.secret === 'string' && TOURNAMENT_SECRET_RE.test(e.secret)) list[code] = e;
    }
    return { v: 1, list };
  } catch {
    return { v: 1, list: {} };
  }
}

export async function keepTournament(code: string, e: HostEntry) {
  const s = await readStore();
  const all = Object.entries({ ...s.list, [code]: e })
    .sort((x, y) => y[1].at - x[1].at)
    .slice(0, MAX);
  await AsyncStorage.setItem(KEY, JSON.stringify({ v: 1, list: Object.fromEntries(all) })).catch(() => {});
}

/** Forget a tournament on this phone (taken down, or this phone lost its access). */
export async function forgetTournament(code: string) {
  const s = await readStore();
  delete s.list[code];
  await AsyncStorage.setItem(KEY, JSON.stringify(s)).catch(() => {});
}

export async function tournamentSecret(code: string): Promise<HostEntry | null> {
  return (await readStore()).list[code] ?? null;
}

export async function hostedTournaments(): Promise<{ code: string; entry: HostEntry }[]> {
  const s = await readStore();
  return Object.entries(s.list)
    .map(([code, entry]) => ({ code, entry }))
    .sort((a, b) => b.entry.at - a.entry.at);
}

/**
 * This phone asks to manage a tournament (the site owner, 17 Dec 2026: started on his Android, listed on his iPhone,
 * "doesnt let me manage"): POST /api/tournament/<code>/claim with a new secret and the sign-in, as the website does.
 * The server lets it in only for the account the tournament is kept with (as its organiser) or a manager or scorer
 * the organiser added (their role); then this phone keeps the secret and can manage it. forbidden: neither.
 */
export async function claimTournamentHere(code: string, name: string): Promise<{ ok: true; role: 'host' | 'manager' | 'scorer' } | { ok: false; error: string }> {
  if (!TOURNAMENT_CODE_RE.test(code)) return { ok: false, error: 'bad' };
  const secret = newSecret();
  const r = await api<{ kept?: boolean; role?: string; account?: string }>(`/api/tournament/${code}/claim`, { method: 'POST', auth: true, body: JSON.stringify({ secret }) });
  if (!r.ok || r.body?.kept !== true) return { ok: false, error: r.ok ? 'unavailable' : r.error };
  const role = r.body.role === 'manager' || r.body.role === 'scorer' ? r.body.role : 'host';
  await keepTournament(code, { secret, name: name.slice(0, 80), at: Date.now(), ...(r.body.account ? { acct: r.body.account } : {}), ...(role !== 'host' ? { role } : {}) });
  return { ok: true, role };
}

export function newSecret(): string {
  return Array.from(Crypto.getRandomBytes(32), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Whether the server takes tournaments now (the website shows "Coming soon" when not). */
export async function tournamentsReady(): Promise<boolean | null> {
  const r = await api<{ ready?: boolean }>('/api/tournament');
  return r.ok ? r.body?.ready === true : null;
}

export async function createTournament(body: CreateBody) {
  return api<{ code: string; rev: number; kept?: boolean }>('/api/tournament', { method: 'POST', body: JSON.stringify(body), auth: true });
}

/** The setup helper (POST /api/tournament/draft): the message read onto the form. Nothing is created. */
export async function draftFromText(text: string, form: Draft, userId: string) {
  return api<AssistResult>('/api/tournament/draft', { method: 'POST', body: JSON.stringify({ text, form, uid: userId }) });
}

/** Turfs for the venue, as the website's VenuePicker keeps them. */
export async function searchVenues(query: string): Promise<(Venue & { city: string | null })[]> {
  const q = query.replace(/[%_\\(),"'.*]/g, '').trim();
  if (q.length < 2) return [];
  const { data } = await supabase().from('turfs').select('id, slug, name, area, city').eq('is_active', true).or(`name.ilike.%${q}%,area.ilike.%${q}%`).order('name').limit(8);
  return ((data ?? []) as { id: string; slug: string | null; name: string; area: string | null; city: string | null }[]).map((t) => ({
    id: t.id,
    slug: t.slug,
    name: t.name.slice(0, 80),
    area: [t.area, t.city ? t.city.replace(/\b\w/g, (c) => c.toUpperCase()) : null].filter(Boolean).join(', ').slice(0, 60) || null,
    city: t.city,
  }));
}

/** The website's words for each refusal (components/tournament/api.ts errorText). */
export function tournamentError(e: string | undefined, field?: string): string {
  switch (e) {
    case 'forbidden':
      return "This phone can't change this tournament. Open it on the phone that set it up, or sign in with the account it is kept with.";
    case 'gone':
      return 'This tournament has been taken down.';
    case 'taken':
      return 'Another team already has that name.';
    case 'limit':
      return 'Too many new tournaments from this network today. Try again later.';
    case 'busy':
      return 'Lots of tournaments are being set up right now. Try again in a few minutes.';
    case 'slow':
      return 'One moment, then try again.';
    case 'login':
      return 'TapTurf did not accept this sign-in. Sign out and in again, then try once more.';
    case 'bad':
      return field === 'team_names'
        ? 'Every team needs a name, and no two the same.'
        : field === 'teams'
          ? 'Check the number of teams for this format.'
          : field === 'name'
            ? 'Give the tournament a name.'
            : "Something in that didn't look right. Check it and try again.";
    default:
      return e && e.startsWith('No connection') ? e : "Couldn't reach TapTurf. Check your connection and try again.";
  }
}
