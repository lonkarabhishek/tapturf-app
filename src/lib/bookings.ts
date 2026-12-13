import { api } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import { cancelOutcome, parseMine, sendOutcome, type CancelOutcome, type SheetOutcome } from '@/shared/booking/requests';
import type { MyBookingRequest, SendBody } from '@/shared/booking/types';

/**
 * Booking requests, the player's side (the website's RequestSheet and the Me
 * tab's Turf requests; shared/booking). A turf that takes requests lets a
 * signed-in player with a verified phone ask for 1 to 3 of its owner's
 * free hours; the turf confirms or declines; nothing is paid online.
 */

/** Does this turf take requests on TapTurf (public turf_takes_requests, a boolean only)? */
export async function takesRequests(turfId: string): Promise<boolean> {
  try {
    const { data, error } = await supabase().rpc('turf_takes_requests', { p_turf_id: turfId });
    return !error && data === true;
  } catch {
    return false;
  }
}

export async function sendBooking(body: SendBody): Promise<SheetOutcome> {
  const r = await api<unknown>('/api/booking-requests', { method: 'POST', auth: true, body: JSON.stringify(body) });
  return r.ok ? sendOutcome(r.status, r.body) : sendOutcome(r.status, { error: r.error, reason: r.reason, field: r.field });
}

export async function myBookings(): Promise<MyBookingRequest[] | null> {
  const r = await api<unknown>('/api/booking-requests', { auth: true });
  if (!r.ok) return null;
  const m = parseMine(r.body);
  return m && m.ready ? m.requests : m ? [] : null;
}

/** expect: the state the row showed, so a request the turf answered meanwhile is not cancelled by mistake. */
export async function cancelBooking(id: string, expect: string): Promise<CancelOutcome> {
  const r = await api<unknown>(`/api/booking-requests/${encodeURIComponent(id)}?expect=${encodeURIComponent(expect)}`, { method: 'DELETE', auth: true });
  return r.ok ? cancelOutcome(r.status, r.body) : cancelOutcome(r.status, { error: r.error, reason: r.reason });
}
