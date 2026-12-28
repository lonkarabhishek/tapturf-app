/**
 * What a claimed turf's page shows beyond its row's plain columns, worked out as the website's turf page works it out
 * (the site owner, 28 Dec 2026: "can we show all details of turfs which are claimed? On the app"). Pure: no React, no
 * database, no clock of its own, so src/lib/turfDetails.test.ts runs it under node.
 *
 * - amenityLabels: the website's TurfAmenities (components/turf/TurfAmenities.tsx): the owner's yes/no columns, then the
 *   free-form amenities list with the words already said left out. Floodlights and the roof are in the page's fact
 *   chips, so they are left out here.
 * - hourLines: the website's hours (lib/utils/hours.ts normaliseOpeningHours, then hoursForDisplay): researched hours
 *   by day, else the owner's opening and closing time, else open 24 hours; one "Every day" line when all seven agree.
 * - ownerPriceLine: lib/turfPage/owner.ts ownerPriceNote and ownerPriceText ("long"): "From the owner, set on 21 Oct
 *   2026", "last set" after 183 days.
 * - managedBy: lib/turfPage/managers.ts shapeTurfManagers and managedByParts, from public.turf_managers (anon), which
 *   names only people whose profile is public.
 */
import { formatClock, hoursForDisplay, isAllDaySpan, normaliseOpeningHours, type HourSpan } from '@/shared/utils/hours';

export type DetailRow = {
  has_floodlights?: boolean | null;
  is_covered?: boolean | null;
  parking_available?: boolean | null;
  washroom_available?: boolean | null;
  changing_room_available?: boolean | null;
  sitting_area_available?: boolean | null;
  has_drinking_water?: boolean | null;
  has_cafeteria?: boolean | null;
  coaching_available?: boolean | null;
  equipment_provided?: boolean | null;
  amenities?: string[] | null;
};

/** The facilities to list, in the website's order and words. */
export function amenityLabels(t: DetailRow): string[] {
  const out: string[] = [];
  if (t.parking_available) out.push('Free parking on premises');
  if (t.washroom_available) out.push('Washroom available');
  if (t.changing_room_available) out.push('Changing room');
  if (t.sitting_area_available) out.push('Sitting area');
  if (t.has_drinking_water) out.push('Drinking water');
  if (t.has_cafeteria) out.push('Cafeteria');
  if (t.coaching_available) out.push('Coaching available');
  if (t.equipment_provided) out.push('Equipment provided');
  // The free-form list, without what the columns (or the fact chips) already say.
  const seen = new Set(out.map((a) => a.toLowerCase()));
  const SAID = ['light', 'parking', 'washroom', 'toilet', 'changing', 'water', 'cafe', 'coach', 'equipment', 'covered', 'sit'];
  for (const a of t.amenities ?? []) {
    if (!a || typeof a !== 'string') continue;
    const k = a.toLowerCase().trim();
    if (!k || SAID.some((w) => k.includes(w)) || seen.has(k)) continue;
    seen.add(k);
    out.push(a.trim());
  }
  return out;
}

export type HoursRow = {
  opening_hours: Record<string, string> | null;
  start_time: string | null;
  end_time: string | null;
  is_24x7: boolean | null;
  closed_days: string | null;
};

const spanText = (s: HourSpan) => (isAllDaySpan(s) ? 'Open 24 hours' : `${formatClock(s.opens)} to ${formatClock(s.closes)}`);

/** "Every day: 6:00 AM to 11:00 PM", or one line a day ("Monday: Closed"); [] when nothing is known. */
export function hourLines(t: HoursRow): string[] {
  const rows = hoursForDisplay(normaliseOpeningHours(t.opening_hours, { start_time: t.start_time, end_time: t.end_time, is_24x7: t.is_24x7 }), t.closed_days);
  const text = rows.map((r) => ({ day: r.day, words: r.closed ? 'Closed' : r.spans.length ? r.spans.map(spanText).join(', ') : r.raw.trim() })).filter((r) => r.words);
  if (!text.length) return [];
  if (text.length === 7 && text.every((r) => r.words === text[0].words)) return [`Every day: ${text[0].words}`];
  return text.map((r) => `${r.day}: ${r.words}`);
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const IST_MS = 330 * 60_000;
const DAY_MS = 86_400_000;
export const OWNER_PRICE_STALE_DAYS = 183;

/** Over the price table of a claimed turf whose owner set its prices; null otherwise. */
export function ownerPriceLine(t: { price_owner_confirmed?: boolean | null; price_verified_at?: string | null }, claimed: boolean, hasPrices: boolean, nowMs: number): string | null {
  if (!claimed || !hasPrices || t.price_owner_confirmed !== true) return null;
  const at = typeof t.price_verified_at === 'string' ? Date.parse(t.price_verified_at) : NaN;
  // Missing, unreadable, or more than a day ahead of now: no date.
  if (!Number.isFinite(at) || at - nowMs > DAY_MS) return 'Prices from the owner';
  const d = new Date(at + IST_MS);
  const date = `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
  return `From the owner, ${nowMs - at > OWNER_PRICE_STALE_DAYS * DAY_MS ? 'last set' : 'set'} on ${date}`;
}

export type Managers = { list: { u: string; v: boolean }[]; more: number };
const USERNAME = /^[a-z][a-z0-9_]{2,19}$/;

/** turf_managers' answer, checked: valid usernames, each once, three at most (the rest counted in more). */
export function shapeManagers(raw: unknown): Managers {
  if (!raw || typeof raw !== 'object') return { list: [], more: 0 };
  const r = raw as { managers?: unknown; more?: unknown };
  const seen = new Set<string>();
  const all: { u: string; v: boolean }[] = [];
  for (const m of Array.isArray(r.managers) ? r.managers : []) {
    const u = (m as { u?: unknown } | null)?.u;
    if (typeof u !== 'string' || !USERNAME.test(u) || seen.has(u)) continue;
    seen.add(u);
    all.push({ u, v: (m as { v?: unknown }).v === true });
  }
  const more = typeof r.more === 'number' && Number.isInteger(r.more) && r.more > 0 ? Math.min(r.more, 999) : 0;
  return { list: all.slice(0, 3), more: more + Math.max(0, all.length - 3) };
}

/** The names and the words between them: "@a", "@a and @b", "@a, @b and @c", "@a, @b, @c and 2 more"; null: no line. */
export function managedByParts(m: Managers): ({ u: string; v: boolean } | string)[] | null {
  if (!m.list.length) return null;
  const out: ({ u: string; v: boolean } | string)[] = [];
  m.list.forEach((x, i) => {
    if (i > 0) out.push(i === m.list.length - 1 && m.more === 0 ? ' and ' : ', ');
    out.push(x);
  });
  if (m.more > 0) out.push(` and ${m.more} more`);
  return out;
}
