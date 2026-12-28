/**
 * The labels on a turf's card in the search list (the site owner, 28 Dec 2026: "should like youtube video on the app
 * with distance calculated and any other label like last played or trending etc"). Only what is true and known on the
 * phone: the distance, Trending #N (India's top ten by turf page views, /api/map/trending, the map's own answer), the
 * owner on TapTurf (turfs.claimed), open 24 hours (the listing), and this phone's own saved and recently viewed turfs
 * (src/lib/myTurfs.ts). Never a booking, a count of people or a guess. Pure.
 */
const DAY_MS = 86_400_000;

export type CardLabels = {
  /** On the picture's top left: Trending #N first, else the owner. */
  chip: string | null;
  /** On the picture's bottom right, as a video shows its length: "2.4 km". */
  away: string | null;
  /** Under the name, two at most. */
  lines: string[];
};

export const awayText = (d: number) => (!Number.isFinite(d) ? null : d < 1 ? `${Math.round(d * 1000)} m` : `${d < 10 ? d.toFixed(1) : Math.round(d)} km`);

/** "today", "yesterday", "3 days ago", "2 weeks ago", by the phone's calendar. */
export function agoWords(at: number, now: number): string {
  const day = (ms: number) => Math.floor((ms - new Date(ms).getTimezoneOffset() * 60_000) / DAY_MS);
  const d = Math.max(0, day(now) - day(at));
  if (d === 0) return 'today';
  if (d === 1) return 'yesterday';
  if (d < 14) return `${d} days ago`;
  return `${Math.floor(d / 7)} weeks ago`;
}

export function cardLabels(t: { km: number; claimed: boolean; open24: boolean }, me: { trend: number | null; saved: boolean; viewedAt: number | null; now: number }): CardLabels {
  const chip = me.trend ? `Trending #${me.trend}` : t.claimed ? 'Owner on TapTurf' : null;
  const lines: string[] = [];
  if (me.saved) lines.push('You saved this');
  else if (me.viewedAt) lines.push(`You looked at it ${agoWords(me.viewedAt, me.now)}`);
  if (t.claimed && me.trend) lines.push('Owner on TapTurf');
  if (t.open24) lines.push('Open 24 hours');
  return { chip, away: awayText(t.km), lines: lines.slice(0, 2) };
}
