import { useEffect, useState } from 'react';

import { currentAuth, useSession } from '@/lib/auth';
import { readKey, writeKey } from '@/lib/store';
import { supabase } from '@/lib/supabase';
import { parseOwner, type OwnerSlots, type SlotChange } from '@/shared/availability/slots';

/**
 * Turf owners in the app: the website's myTapTurf, read and written through
 * the same database functions (supabase/migrations/20261019_mytapturf.sql and
 * after). Each one works out who is calling from the Google session itself
 * (public._caller_key: a Google sign-in, amr oauth, which is how the app
 * signs in) and checks the turf's ownership on the server, so nothing here
 * grants access: a call for a turf this account does not manage answers
 * { error: 'forbidden' }. A phone sign-in sends its Firebase ID token as
 * p_token, which the database checks with Google (as the website's lib/my/client.ts does); a Google or Apple sign-in
 * sends null and rides along as the Supabase session.
 *
 * Who manages a turf is decided only by TapTurf: a claim approved by the
 * admin (or matched to the turf's listed number on the website). The app
 * never asks at sign-up.
 */

export async function ownerRpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const a = await currentAuth();
  const { data, error } = await supabase().rpc(fn, { p_token: a?.via === 'phone' ? a.token : null, ...args });
  if (error) throw new Error(error.message);
  return data as T;
}

// ── Which turfs (owner_home) ─────────────────────────────────────────────

export type VenueRef = { id: string; name: string; city: string | null; area: string | null; cover: string | null };
export type Venue = VenueRef & {
  /** active: this account's approved claim; pending: waiting for TapTurf; admin: the site owner's look at a claimed turf. */
  status: 'active' | 'pending' | 'admin';
  since: string | null;
};
export type OwnerHome =
  | { signed_in: false }
  | {
      signed_in: true;
      admin: boolean;
      account?: { name: string | null; username: string | null } | null;
      turfs: (VenueRef & { status: 'active' | 'pending'; via: string; since: string })[];
      matches: VenueRef[];
    };

export type OwnerState = {
  admin: boolean;
  /** Turfs this account may open in Manage: its approved claims, and for the admin every claimed turf. */
  venues: Venue[];
  /** Claims still waiting for TapTurf. */
  pending: Venue[];
};

const cover = (t: { cover_image?: unknown; images?: unknown }) =>
  typeof t.cover_image === 'string' && t.cover_image ? t.cover_image : Array.isArray(t.images) && typeof t.images[0] === 'string' ? (t.images[0] as string) : null;

/** Every claimed turf (turfs.claimed is public, as on each turf's page): the admin's list. */
async function claimedTurfs(): Promise<Venue[]> {
  const { data, error } = await supabase().from('turfs').select('id, name, city, area, cover_image, images').eq('claimed', true).order('name').limit(200);
  if (error || !data) return [];
  return (data as Record<string, unknown>[]).map((t) => ({
    id: String(t.id),
    name: String(t.name ?? 'Turf'),
    city: (t.city as string) ?? null,
    area: (t.area as string) ?? null,
    cover: cover(t),
    status: 'admin' as const,
    since: null,
  }));
}

/**
 * Why the last check found nothing to manage, for the Me tab: 'not_signed'
 * when the database did not take this sign-in (Google, Apple or phone), 'error'
 * when the call failed, null when it answered.
 */
let lastProblem: { kind: 'not_signed' | 'error'; detail: string } | null = null;
export const ownerProblem = () => lastProblem;

export async function loadOwner(): Promise<OwnerState | null> {
  let home: OwnerHome;
  try {
    home = await ownerRpc<OwnerHome>('owner_home');
  } catch (e) {
    lastProblem = { kind: 'error', detail: e instanceof Error ? e.message : String(e) };
    throw e;
  }
  if (!home || !home.signed_in) {
    lastProblem = { kind: 'not_signed', detail: '' };
    return null;
  }
  lastProblem = null;
  const mine: Venue[] = (home.turfs ?? []).map((t) => ({ id: t.id, name: t.name, city: t.city, area: t.area, cover: t.cover, status: t.status, since: t.since }));
  const active = mine.filter((t) => t.status === 'active');
  const pending = mine.filter((t) => t.status === 'pending');
  if (!home.admin) return { admin: false, venues: active, pending };
  const all = await claimedTurfs();
  const own = new Set(active.map((t) => t.id));
  return { admin: true, venues: [...active, ...all.filter((t) => !own.has(t.id))], pending };
}

// One read shared by every screen, kept until the session changes or a refresh.
let cached: { user: string; state: OwnerState | null } | null = null;
let inflight: Promise<OwnerState | null> | null = null;
const listeners = new Set<() => void>();

export async function refreshOwner(user: string): Promise<OwnerState | null> {
  if (!inflight) {
    inflight = loadOwner()
      .catch(() => cached?.state ?? null)
      .finally(() => {
        inflight = null;
      });
  }
  const state = await inflight;
  cached = { user, state };
  listeners.forEach((l) => l());
  return state;
}

/** The signed-in account's owner access: undefined while it is read, null for none. */
export function useOwner(): OwnerState | null | undefined {
  const session = useSession();
  const user = session?.user?.id ?? null;
  const [, bump] = useState(0);
  useEffect(() => {
    const l = () => bump((n) => n + 1);
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  }, []);
  useEffect(() => {
    if (!user || cached?.user === user) return;
    void refreshOwner(user);
  }, [user]);
  if (session === undefined) return undefined;
  if (!user) return null;
  return cached?.user === user ? cached.state : undefined;
}

/** May this account open Manage at all. */
export const canManage = (o: OwnerState | null | undefined) => !!o && o.venues.length > 0;

// ── Play or Manage, remembered on this phone ─────────────────────────────

export type Mode = 'play' | 'manage';
const MODE_KEY = 'tapturf_app_mode_v1';
const VENUE_KEY = 'tapturf_app_venue_v1';
let mode: Mode = 'play';
let venueId: string | null = null;
let modeRead = false;
const modeListeners = new Set<() => void>();
const tell = () => modeListeners.forEach((l) => l());

void (async () => {
  const [m, v] = await Promise.all([readKey(MODE_KEY), readKey(VENUE_KEY)]);
  if (m === 'manage') mode = 'manage';
  venueId = v || null;
  modeRead = true;
  tell();
})();

export function setMode(m: Mode) {
  mode = m;
  void writeKey(MODE_KEY, m);
  tell();
}
export function setVenue(id: string | null) {
  venueId = id;
  void writeKey(VENUE_KEY, id ?? '');
  tell();
}

/**
 * The mode to show: Manage only for an account that may manage a turf (so
 * a revoked owner falls back to Play), and the venue picked last if it is
 * still one of theirs, else the first, or null for All venues.
 */
export function useMode(): { mode: Mode; ready: boolean; venue: Venue | null; owner: OwnerState | null | undefined } {
  const owner = useOwner();
  const [, bump] = useState(0);
  useEffect(() => {
    const l = () => bump((n) => n + 1);
    modeListeners.add(l);
    return () => {
      modeListeners.delete(l);
    };
  }, []);
  const allowed = canManage(owner);
  const venues = owner?.venues ?? [];
  const venue = venueId === 'all' ? null : (venues.find((v) => v.id === venueId) ?? venues[0] ?? null);
  return { mode: allowed && mode === 'manage' ? 'manage' : 'play', ready: modeRead && owner !== undefined, venue, owner };
}
export const venueChoice = () => venueId;

// ── One turf's numbers (owner_dashboard, owner_slot_asks) ────────────────

export type DayStat = { day: string; views: number; calls: number; whatsapp: number };
export type OwnerTurf = {
  id: string;
  name: string;
  city: string | null;
  area: string | null;
  address: string | null;
  sports: string[] | null;
  rating: number | null;
  total_reviews: number | null;
  cover: string | null;
  photos: number;
  morning_price: number | null;
  afternoon_price: number | null;
  evening_price: number | null;
  weekend_morning_price: number | null;
  weekend_afternoon_price: number | null;
  weekend_evening_price: number | null;
  start_time: string | null;
  end_time: string | null;
  is_24x7: boolean | null;
  closed_days: string | null;
  has_floodlights: boolean | null;
  is_covered: boolean | null;
  parking_available: boolean | null;
  washroom_available: boolean | null;
  changing_room_available: boolean | null;
  has_cafeteria: boolean | null;
  has_drinking_water: boolean | null;
  equipment_provided: boolean | null;
  description: string | null;
  number_of_grounds: number | null;
  surface_type: string | null;
  formats: string[] | null;
  whatsapp_phone: string | null;
  owner_phone?: string | null;
  landline_phone?: string | null;
  contact_phone?: string | null;
  price_owner_confirmed?: boolean | null;
  has_listed_bands?: boolean;
};
export type RecentReview = { id?: string; rating: number; comment: string | null; author: string; source: string; created_at: string };
export type Dashboard = {
  days: number;
  turf: OwnerTurf;
  series: DayStat[];
  prev: { views: number; calls: number; whatsapp: number; ask: number };
  ask: number;
  games: { hosted: number; upcoming: number };
  reviews: { tapturf: number; recent: RecentReview[]; average?: number | null; n?: number };
  edits: { created_at: string; fields: string[] }[];
};

export async function fetchDashboard(turfId: string, days: number): Promise<Dashboard | { error: string }> {
  return ownerRpc<Dashboard | { error: string }>('owner_dashboard', { p_turf_id: turfId, p_days: days });
}

export type SlotAsks = { days: number; asks: number; prev: number };
/** "Ask for a slot" taps on the turf's page. Null when the database has none to give. */
export async function fetchSlotAsks(turfId: string, days: number): Promise<SlotAsks | null> {
  try {
    const r = await ownerRpc<{ days?: number; asks?: number; prev?: number; error?: string }>('owner_slot_asks', { p_turf_id: turfId, p_days: days });
    if (!r || r.error || typeof r.asks !== 'number') return null;
    return { days: r.days ?? days, asks: r.asks, prev: r.prev ?? 0 };
  } catch {
    return null;
  }
}

/** The parts of a page players look for, done or not. */
export function completeness(t: OwnerTurf): { done: number; of: number; missing: string[] } {
  const checks: [boolean, string][] = [
    [t.photos >= 3, 'photos'],
    [[t.morning_price, t.afternoon_price, t.evening_price, t.weekend_morning_price, t.weekend_afternoon_price, t.weekend_evening_price].some((p) => !!p), 'prices'],
    [!!(t.is_24x7 || (t.start_time && t.end_time)), 'hours'],
    [!!t.description?.trim(), 'description'],
    [!!(t.whatsapp_phone || t.owner_phone || t.contact_phone || t.landline_phone), 'contact number'],
    [!!t.sports?.length, 'sports'],
    [!!t.number_of_grounds, 'grounds'],
  ];
  return { done: checks.filter(([ok]) => ok).length, of: checks.length, missing: checks.filter(([ok]) => !ok).map(([, w]) => w) };
}

export const sum = (s: DayStat[], k: 'views' | 'calls' | 'whatsapp') => s.reduce((n, d) => n + (d[k] ?? 0), 0);

// ── Booking requests (20261106_booking_requests.sql) ────────────────────

export type BookingRequest = { id: string; at: string; hours: number; when: string; name: string | null; phone: string | null; note: string | null; created_at: string };
export type Bookings = { ok: true; now: string; on: boolean; open: boolean; waiting: BookingRequest[]; confirmed: BookingRequest[] };
export type BookingAnswer = 'confirm' | 'decline' | 'cancel';

/** The turf's requests. { error }: forbidden (not this account's own approved claim, staff, or the admin's look), not_claimed. */
export async function fetchBookings(turfId: string): Promise<Bookings | { error: string }> {
  try {
    return await ownerRpc<Bookings | { error: string }>('owner_booking_requests', { p_turf_id: turfId });
  } catch (e) {
    return { error: e instanceof Error && /Could not find the function/i.test(e.message) ? 'missing' : 'failed' };
  }
}

export async function answerBooking(requestId: string, action: BookingAnswer, reason?: string): Promise<Bookings | { error: string }> {
  try {
    return await ownerRpc<Bookings | { error: string }>('owner_answer_booking_request', { p_request_id: requestId, p_action: action, p_reason: reason?.trim() || null });
  } catch {
    return { error: 'failed' };
  }
}

export async function setBookingRequestsOn(turfId: string, on: boolean): Promise<Bookings | { error: string }> {
  try {
    return await ownerRpc<Bookings | { error: string }>('owner_set_booking_requests', { p_turf_id: turfId, p_on: on });
  } catch {
    return { error: 'failed' };
  }
}

export function bookingError(e: string): string {
  if (e === 'answered') return 'This request was already answered. Pull down to see the latest.';
  if (e === 'gone') return 'This request is no longer there.';
  if (e === 'taken') return 'Those hours are already booked. Free them in Slots first, or decline.';
  if (e === 'not_claimed') return 'This turf is not live on TapTurf yet.';
  if (e === 'forbidden') return 'Only the approved owner or manager of this turf can answer its requests.';
  return 'Could not reach TapTurf. Check your connection and try again.';
}

/** Links to the website's myTapTurf for what the app does not do yet. */
export const myTurfUrl = (id: string, tab?: 'page' | 'analytics') => `https://www.tapturf.in/my/turf/${id}${tab ? `?tab=${tab}` : ''}`;

// ── Editing the page (owner_update_turf, owner_set_roof) ─────────────────

/**
 * The same database functions the website's editor (myTapturf, components/my/EditListing.tsx) calls. Each checks on the
 * server that this sign-in may manage the turf (_can_manage) and every value; the app only sends what changed. A save
 * is logged (turf_edit_log) and queues the website's turf page to refresh at the next minute (20261020_cache_queue.sql).
 */
export type Roof = 'covered' | 'partly' | 'open';
export type SaveAnswer = { ok: true } | { ok: false; error: string; field?: string };

const answerOf = (r: { ok?: boolean; error?: string; field?: string } | null): SaveAnswer => (r?.ok ? { ok: true } : { ok: false, error: r?.error ?? 'unknown', ...(r?.field ? { field: r.field } : {}) });

export async function updateTurf(turfId: string, patch: Record<string, unknown>): Promise<SaveAnswer> {
  try {
    return answerOf(await ownerRpc<{ ok?: boolean; error?: string; field?: string }>('owner_update_turf', { p_turf_id: turfId, p_patch: patch }));
  } catch {
    return { ok: false, error: 'network' };
  }
}

export async function setRoof(turfId: string, roof: Roof | null): Promise<SaveAnswer> {
  try {
    return answerOf(await ownerRpc<{ ok?: boolean; error?: string; field?: string }>('owner_set_roof', { p_turf_id: turfId, p_roof: roof }));
  } catch {
    return { ok: false, error: 'network' };
  }
}

/** What the owner said is over the ground (turfs.roof, a public column). undefined: could not read it, so the old Covered question stays. */
export async function readRoof(turfId: string): Promise<{ roof: Roof | null } | undefined> {
  try {
    const { data, error } = await supabase().from('turfs').select('roof').eq('id', turfId).maybeSingle();
    if (error || !data) return undefined;
    const roof = (data as { roof?: unknown }).roof;
    return { roof: roof === 'covered' || roof === 'partly' || roof === 'open' ? roof : null };
  } catch {
    return undefined;
  }
}

// ── Free slots, the owner's calendar (20261105_turf_availability.sql) ──────

/**
 * The website's Free slots (myTapturf, components/my/FreeSlots.tsx): each hour of the turf's opening hours is Free or
 * Booked, 8 days ahead. The database keeps only the marks (no names), and only for a sign-in with an active claim of its
 * own on the turf (private.slots_guard: the admin's look does not count). Players see the free hours on the turf page
 * for 24 hours after the last tap or All correct.
 */
export async function fetchSlots(turfId: string): Promise<OwnerSlots | { error: string }> {
  try {
    return parseOwner(await ownerRpc<unknown>('owner_slots', { p_turf_id: turfId })) ?? { error: 'other' };
  } catch (e) {
    return { error: e instanceof Error && /Could not find the function/i.test(e.message) ? 'missing' : 'network' };
  }
}

/** Marks hours (at most MAX_CHANGES at once). Throws on no connection, as the website's does, so the queue puts taps back. */
export async function setSlots(turfId: string, changes: SlotChange[]): Promise<OwnerSlots | { error: string }> {
  return parseOwner(await ownerRpc<unknown>('owner_set_slots', { p_turf_id: turfId, p_changes: changes })) ?? { error: 'other' };
}

/** "All correct": the marks stay, players see them for another 24 hours. */
export async function confirmSlots(turfId: string): Promise<OwnerSlots | { error: string }> {
  try {
    return parseOwner(await ownerRpc<unknown>('owner_confirm_slots', { p_turf_id: turfId })) ?? { error: 'other' };
  } catch {
    return { error: 'network' };
  }
}
