import { distanceKm } from '@/lib/location';
import { loadTrending } from '@/lib/map';
import { obj } from '@/lib/mapData';
import { supabase } from '@/lib/supabase';
import { remember, type TurfCard } from '@/lib/turfs';
import { freeDays, parsePublic, slotDays, type Slot, type SlotDay, type SlotHours } from '@/shared/availability/slots';
import { ASPECT_ORDER, isAspect, type AspectId } from '@/shared/reviews/catalog';

/**
 * What a turf's page shows beyond its row, all public and read only, from the same places the website's turf page reads:
 *   turf_page(p_key)        the reviews, their stats and aspects, and whether the turf is claimed (20261020_turf_page.sql);
 *   turf_availability(id)   the free hours, while the owner updated them in the last 24 hours (20261105_turf_availability.sql);
 *   GET /api/map/trending   the most viewed turfs of the last 7 days, for a Trending chip and the Turfs tab's carousel.
 * Nothing here writes, and nothing reads a reviewer's account beyond the name and photo the website shows.
 */

export type Review = {
  id: string;
  rating: number;
  comment: string | null;
  name: string;
  avatar: string | null;
  at: string;
  google: boolean;
  sport: string | null;
  playAgain: -1 | 0 | 1 | null;
  upvotes: number;
};
export type AspectStat = { aspect: AspectId; n: number; great: number; okay: number; needsWork: number };
export type ReviewSummary = {
  count: number;
  average: number;
  histogram: number[];
  /** [yes, maybe, no] */
  playAgain: [number, number, number];
  aspects: AspectStat[];
  reviews: Review[];
};
export type TurfExtras = { claimed: boolean; reviews: ReviewSummary };

const num = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);

function toReview(x: unknown): Review | null {
  const r = obj(x);
  if (!r || typeof r.id !== 'string') return null;
  const rating = num(r.rating);
  if (rating < 1 || rating > 5) return null;
  const google = !!str(r.source);
  const pa = r.play_again;
  return {
    id: r.id,
    rating,
    comment: str(r.comment),
    name: str(r.user_name) ?? str(r.author_name) ?? 'A player',
    avatar: typeof r.user_avatar === 'string' && r.user_avatar.startsWith('https://') ? r.user_avatar : null,
    at: str(r.source_date_label) ?? (typeof r.created_at === 'string' ? r.created_at : ''),
    google,
    sport: str(r.sport),
    playAgain: pa === 1 || pa === 0 || pa === -1 ? pa : null,
    upvotes: num(r.upvotes),
  };
}

export function parseExtras(data: unknown): TurfExtras | null {
  const d = obj(data);
  if (!d || d.found === false) return null;
  const s = obj(d.review_stats);
  const hist = Array.isArray(s?.histogram) ? (s!.histogram as unknown[]).map((v) => num(v)) : [0, 0, 0, 0, 0];
  const pa = Array.isArray(s?.play_again) ? (s!.play_again as unknown[]).map((v) => num(v)) : [0, 0, 0];
  const aspects: AspectStat[] = [];
  for (const x of Array.isArray(d.review_aspects) ? d.review_aspects : []) {
    const a = obj(x);
    if (!a || !isAspect(a.aspect) || num(a.n) < 1) continue;
    aspects.push({ aspect: a.aspect, n: num(a.n), great: num(a.great), okay: num(a.okay), needsWork: num(a.needs_work) });
  }
  aspects.sort((a, b) => ASPECT_ORDER.indexOf(a.aspect) - ASPECT_ORDER.indexOf(b.aspect));
  const reviews = (Array.isArray(d.reviews) ? d.reviews : []).map(toReview).filter((r): r is Review => !!r);
  return {
    claimed: d.claimed === true,
    reviews: {
      count: num(s?.count),
      average: num(s?.average),
      histogram: hist.length === 5 ? hist : [0, 0, 0, 0, 0],
      playAgain: [pa[0] ?? 0, pa[1] ?? 0, pa[2] ?? 0],
      aspects,
      reviews,
    },
  };
}

export async function fetchExtras(id: string): Promise<TurfExtras | null> {
  try {
    const { data, error } = await supabase().rpc('turf_page', { p_key: id });
    return error ? null : parseExtras(data);
  } catch {
    return null;
  }
}

/** The free hours of the first day that has one, while the owner's marks are fresh; null otherwise. */
export async function fetchFreeHours(id: string, hours: SlotHours): Promise<{ day: SlotDay; free: Slot[]; updatedAt: string; booked: string[] } | null> {
  try {
    const { data, error } = await supabase().rpc('turf_availability', { p_turf_id: id });
    if (error) return null;
    const now = Date.now();
    const a = parsePublic(data, now);
    if (!a) return null;
    const days = freeDays(slotDays(hours, Math.max(now, Date.parse(a.now) || now)), new Set(a.booked));
    const day = days.find((d) => d.free.length > 0);
    return day ? { day, free: day.free, updatedAt: a.updatedAt, booked: a.booked } : null;
  } catch {
    return null;
  }
}

/** The turf's rank among the most viewed of the last 7 days (by its id or slug), or null. */
export async function trendRank(keys: (string | null | undefined)[]): Promise<number | null> {
  const t = await loadTrending().catch(() => null);
  if (!t) return null;
  const hit = t.list.find((x) => keys.includes(x.k));
  return hit ? hit.r : null;
}

const CARD_COLUMNS =
  'id, slug, name, address, area, city, lat, lng, rating, total_reviews, cover_image, images, sports, has_floodlights, morning_price, afternoon_price, evening_price, weekend_morning_price, weekend_afternoon_price, weekend_evening_price, price_unit, slot_minutes';

export type TrendCard = TurfCard & { rank: number };

/**
 * The Turfs tab's carousel: the trending turfs within 60 km of where the list is, by rank; when fewer than 2 are that
 * close, the whole of India's (labelled so). Cards are read from the public turfs table by slug or id.
 */
export async function trendingCards(near: { lat: number; lng: number } | null): Promise<{ cards: TrendCard[]; local: boolean } | null> {
  const t = await loadTrending().catch(() => null);
  if (!t || !t.list.length) return null;
  const close = near ? t.list.filter((x) => distanceKm(near, { lat: x.y, lng: x.x }) <= 60) : [];
  const local = close.length >= 2;
  const pick = (local ? close : t.list).slice(0, 10);
  const ids = pick.filter((x) => /^[0-9a-f-]{36}$/i.test(x.k)).map((x) => x.k);
  const slugs = pick.filter((x) => /^[a-z0-9-]{1,120}$/.test(x.k) && !ids.includes(x.k)).map((x) => x.k);
  const ors = [ids.length ? `id.in.(${ids.join(',')})` : '', slugs.length ? `slug.in.(${slugs.join(',')})` : ''].filter(Boolean).join(',');
  if (!ors) return null;
  const { data, error } = await supabase().from('turfs').select(CARD_COLUMNS).or(ors).limit(20);
  if (error || !Array.isArray(data)) return null;
  const rows = data as unknown as TurfCard[];
  const cards: TrendCard[] = [];
  for (const x of pick) {
    const row = rows.find((r) => r.id === x.k || r.slug === x.k);
    if (!row) continue;
    const images = [row.cover_image, ...(Array.isArray(row.images) ? row.images : [])].filter((u): u is string => typeof u === 'string' && u.startsWith('https://'));
    const card: TrendCard = { ...row, images: [...new Set(images)], rank: x.r, distanceKm: near && row.lat != null && row.lng != null ? distanceKm(near, { lat: row.lat, lng: row.lng }) : undefined };
    cards.push(card);
  }
  remember(cards);
  return cards.length ? { cards, local } : null;
}
