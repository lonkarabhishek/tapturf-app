import { Linking, Platform } from 'react-native';

import { api } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import { shapeManagers, type Managers } from '@/lib/turfDetails';
import { scrubBookingApps } from '@/shared/utils/bookingApps';
import { callNumber, contactFieldsOf, contactLinks, whatsAppNumber } from '@/shared/utils/contact';
import type { NormalizedIndianPhone } from '@/shared/utils/phone';

/**
 * Turfs near me: GET /api/turfs/near (the website's /turf-near-me route),
 * which sorts on the server so the phone never downloads every turf. The
 * location is sent for that one sort and never stored, as on the website.
 */

export type TurfCard = {
  id: string;
  slug: string;
  name: string;
  address: string | null;
  area?: string | null;
  city: string | null;
  lat: number | null;
  lng: number | null;
  rating?: number | null;
  total_reviews?: number | null;
  cover_image?: string | null;
  images?: string[];
  sports?: string[];
  has_floodlights?: boolean;
  morning_price?: number | null;
  afternoon_price?: number | null;
  evening_price?: number | null;
  weekend_morning_price?: number | null;
  weekend_afternoon_price?: number | null;
  weekend_evening_price?: number | null;
  price_unit?: string | null;
  slot_minutes?: number | null;
  distanceKm?: number;
  /** The turf's own team runs its page on TapTurf (turfs.claimed, public). */
  claimed?: boolean | null;
  /** From the map's list (lib/turfList.ts): the lowest listed price an hour, else a price players reported. */
  hourly?: number | null;
  reported?: number | null;
};

export type NearAnswer = { turfs: TurfCard[]; within5: number; within10: number };

export async function fetchNearTurfs(lat: number, lng: number, limit = 24) {
  return api<NearAnswer>(`/api/turfs/near?lat=${lat.toFixed(5)}&lng=${lng.toFixed(5)}&limit=${limit}`);
}

/** Cards already loaded, so a turf's page opens at once with the list's cleaned photos. */
const seen = new Map<string, TurfCard>();
export function remember(cards: TurfCard[]) {
  for (const c of cards) seen.set(c.id, c);
}
export function rememberedTurf(id: string): TurfCard | undefined {
  return seen.get(id);
}

export type TurfDetail = TurfCard & {
  description: string | null;
  amenities: string[];
  opening_hours: Record<string, string> | null;
  call: NormalizedIndianPhone | null;
  whatsapp: NormalizedIndianPhone | null;
  start_time: string | null;
  end_time: string | null;
  is_24x7: boolean | null;
  closed_days: string | null;
  roof: 'covered' | 'partly' | 'open' | null;
  formats: string[];
  number_of_grounds: number | null;
  surface_type: string | null;
  /** The owner's yes/no facilities (src/lib/turfDetails.ts amenityLabels). */
  parking_available: boolean | null;
  washroom_available: boolean | null;
  changing_room_available: boolean | null;
  sitting_area_available: boolean | null;
  has_drinking_water: boolean | null;
  has_cafeteria: boolean | null;
  coaching_available: boolean | null;
  equipment_provided: boolean | null;
  /** The owner set these prices, and when (src/lib/turfDetails.ts ownerPriceLine). */
  price_owner_confirmed: boolean | null;
  price_verified_at: string | null;
  /** A short note from public reviews, as the website's "Good to know", with when it was written. */
  good_to_know: string | null;
  good_to_know_updated_at: string | null;
};

const DETAIL_COLUMNS =
  'id, slug, name, address, area, city, lat, lng, rating, total_reviews, cover_image, images, sports, amenities, has_floodlights, claimed, opening_hours, description, morning_price, afternoon_price, evening_price, weekend_morning_price, weekend_afternoon_price, weekend_evening_price, price_unit, slot_minutes, owner_phone, contact_info, landline_phone, whatsapp_phone, start_time, end_time, is_24x7, closed_days, roof, formats, number_of_grounds, surface_type, parking_available, washroom_available, changing_room_available, sitting_area_available, has_drinking_water, has_cafeteria, coaching_available, equipment_provided, price_owner_confirmed, price_verified_at, good_to_know, good_to_know_updated_at';

const strings = (x: unknown): string[] => (Array.isArray(x) ? x.filter((s): s is string => typeof s === 'string' && s.trim().length > 0) : []);
const https = (x: string[]) => x.filter((u) => u.startsWith('https://'));
const yesNo = (x: unknown): boolean | null => (typeof x === 'boolean' ? x : null);

/**
 * One turf's page, read by id from the public turfs table with the anon key
 * (one small row, the columns the website's turf page shows). The Call and
 * WhatsApp numbers are chosen by the website's own rules (lib/utils/contact.ts).
 */
/** A turf link as the website writes it (/turf/<slug>): the turf's id, or null. An id is returned as it is. */
export async function resolveTurfId(param: string): Promise<string | null> {
  const p = decodeURIComponent(param).trim();
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(p)) return p.toLowerCase();
  if (!/^[a-z0-9-]{2,160}$/.test(p)) return null;
  const { data } = await supabase().from('turfs').select('id').eq('slug', p).limit(1);
  const id = (data as { id: string }[] | null)?.[0]?.id;
  return typeof id === 'string' ? id : null;
}

export async function fetchTurf(id: string): Promise<{ data: TurfDetail | null; error: string | null }> {
  const { data, error } = await supabase().from('turfs').select(DETAIL_COLUMNS).eq('id', id).maybeSingle();
  if (error) return { data: null, error: 'Could not load this turf. Pull down to try again.' };
  if (!data) return { data: null, error: 'This turf is not on TapTurf any more.' };
  const row = data as Record<string, unknown>;
  const fields = contactFieldsOf(row);
  const links = contactLinks(callNumber(fields), whatsAppNumber(fields));
  const card = rememberedTurf(id);
  const images = card?.images?.length ? card.images : https([...strings(row.cover_image ? [row.cover_image] : []), ...strings(row.images)]);
  const hours = row.opening_hours && typeof row.opening_hours === 'object' && !Array.isArray(row.opening_hours) ? (row.opening_hours as Record<string, string>) : null;
  return {
    data: {
      ...(row as unknown as TurfCard),
      images: [...new Set(images)],
      sports: strings(row.sports),
      amenities: strings(row.amenities),
      // Booking-app names come out, as on the website's turf page (src/shared/utils/bookingApps.ts).
      description: scrubBookingApps(typeof row.description === 'string' ? row.description : null),
      opening_hours: hours,
      call: links.call,
      whatsapp: links.whatsapp,
      start_time: typeof row.start_time === 'string' ? row.start_time : null,
      end_time: typeof row.end_time === 'string' ? row.end_time : null,
      is_24x7: typeof row.is_24x7 === 'boolean' ? row.is_24x7 : null,
      closed_days: typeof row.closed_days === 'string' ? row.closed_days : null,
      roof: row.roof === 'covered' || row.roof === 'partly' || row.roof === 'open' ? row.roof : null,
      formats: strings(row.formats),
      number_of_grounds: typeof row.number_of_grounds === 'number' && row.number_of_grounds > 0 ? row.number_of_grounds : null,
      surface_type: typeof row.surface_type === 'string' && row.surface_type.trim() ? row.surface_type.trim() : null,
      parking_available: yesNo(row.parking_available),
      washroom_available: yesNo(row.washroom_available),
      changing_room_available: yesNo(row.changing_room_available),
      sitting_area_available: yesNo(row.sitting_area_available),
      has_drinking_water: yesNo(row.has_drinking_water),
      has_cafeteria: yesNo(row.has_cafeteria),
      coaching_available: yesNo(row.coaching_available),
      equipment_provided: yesNo(row.equipment_provided),
      price_owner_confirmed: yesNo(row.price_owner_confirmed),
      price_verified_at: typeof row.price_verified_at === 'string' ? row.price_verified_at : null,
      good_to_know: scrubBookingApps(typeof row.good_to_know === 'string' ? row.good_to_know : null),
      good_to_know_updated_at: typeof row.good_to_know_updated_at === 'string' ? row.good_to_know_updated_at : null,
    },
    error: null,
  };
}

/**
 * Who runs a claimed turf, for its "Managed by @name" line: public.turf_managers (anon, the website's read), which names
 * only people whose profile is public, three at most. Empty on any failure.
 */
export async function fetchManagers(turfId: string): Promise<Managers> {
  try {
    const { data, error } = await supabase().rpc('turf_managers', { p_turf_id: turfId });
    return error ? shapeManagers(null) : shapeManagers(data);
  } catch {
    return shapeManagers(null);
  }
}

// ── Labels and links ────────────────────────────────────────────────────

export function km(d: number | undefined) {
  if (d == null || !Number.isFinite(d)) return null;
  return d < 1 ? `${Math.round(d * 1000)} m away` : `${d < 10 ? d.toFixed(1) : Math.round(d)} km away`;
}

export const rupees = (n: number) => `₹${n.toLocaleString('en-IN')}`;

/** "From ₹1,000 an hour": the lowest price the turf lists, or null. */
export function fromPrice(t: TurfCard): string | null {
  const prices = [t.morning_price, t.afternoon_price, t.evening_price, t.weekend_morning_price, t.weekend_afternoon_price, t.weekend_evening_price].filter((p): p is number => typeof p === 'number' && p > 0);
  if (!prices.length) return null;
  const unit = t.price_unit === 'per_hour' || !t.price_unit ? ' an hour' : t.price_unit === 'per_slot' ? ' a slot' : '';
  return `From ${rupees(Math.min(...prices))}${unit}`;
}

export const cityLabel = (c: string | null | undefined) => (c ? c.replace(/(^|[\s-])\w/g, (m) => m.toUpperCase()) : '');

export function call(n: NormalizedIndianPhone) {
  return Linking.openURL(`tel:${n.e164}`);
}

export function whatsapp(n: NormalizedIndianPhone, turfName: string) {
  const text = `Hi, I found ${turfName} on TapTurf and would like to ask about playing there.`;
  return Linking.openURL(`https://wa.me/${n.digits}?text=${encodeURIComponent(text)}`);
}

/** Directions in the phone's own maps app: Apple Maps on iPhone, the maps app chooser on Android. */
export function directions(t: Pick<TurfCard, 'lat' | 'lng' | 'name' | 'address'>) {
  const has = t.lat != null && t.lng != null && Number.isFinite(Number(t.lat)) && Number.isFinite(Number(t.lng));
  const label = encodeURIComponent(t.name);
  if (has) {
    const ll = `${t.lat},${t.lng}`;
    return Linking.openURL(Platform.OS === 'ios' ? `https://maps.apple.com/?daddr=${ll}&q=${label}` : `geo:0,0?q=${ll}(${label})`).catch(() => Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${ll}`));
  }
  const q = encodeURIComponent([t.name, t.address].filter(Boolean).join(', '));
  return Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${q}`);
}

/** A photo the turf's own owner uploaded (owner_photo_start issues paths under turf-photos/owner/<turf>/). */
export const isOwnerPhoto = (url: string) => url.includes('/turf-photos/owner/');

/**
 * Owner uploads first, the rest after, each kept in its order. The data does not say what a photo shows;
 * an owner's own photos are more likely to show the playing area than ones gathered from outside.
 */
export function pitchFirst(urls: readonly string[]): string[] {
  const own = urls.filter(isOwnerPhoto);
  return own.length ? [...own, ...urls.filter((u) => !isOwnerPhoto(u))] : [...urls];
}
