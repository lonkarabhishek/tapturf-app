/**
 * Views of a live score or a tournament, the website's own count (20261101_live_views.sql; GET
 * /api/live|tournament/<code>/views): views, and unique viewers (one browser or phone a link a day, India's day),
 * counted from the website and the app alike, signed in or out. The site owner, 28 Dec 2026: "Not watching live,
 * instead views", "Unique viewers", "Say unique views or just say views", "It could be logged in or out doesnt matter
 * and also it should be the sum of apps plus website views"; every count shows ("Nah show": no minimum). Pure.
 */
export type ViewCount = { views: number; viewers: number };

const count = (v: unknown): number | null => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : null);

/** The route's answer, or null when it has no count (before the file, the database down, a bad answer). */
export function toViewCount(b: unknown): ViewCount | null {
  const o = b && typeof b === 'object' ? (b as Record<string, unknown>) : null;
  const views = count(o?.views);
  const viewers = count(o?.viewers);
  return views === null || viewers === null ? null : { views, viewers: Math.min(viewers, views) };
}

/** "1 unique view", "1,204 unique views"; null for none yet. */
export function viewsLabel(c: ViewCount | null): string | null {
  if (!c || c.viewers < 1) return null;
  return `${c.viewers.toLocaleString('en-IN')} unique ${c.viewers === 1 ? 'view' : 'views'}`;
}

/** The India date of a moment, "2026-12-28": a view is unique the first time a phone opens a link that day. */
export function indiaDay(ms: number): string {
  return new Date(ms + 330 * 60_000).toISOString().slice(0, 10);
}

/** The note this phone keeps: "<kind>:<code>:<India day>" for the links it opened, newest first, 300 at most. */
export function noteView(seen: string[], kind: string, code: string, ms: number): { unique: boolean; seen: string[] } {
  const key = `${kind}:${code}:${indiaDay(ms)}`;
  if (seen.includes(key)) return { unique: false, seen };
  return { unique: true, seen: [key, ...seen].slice(0, 300) };
}
