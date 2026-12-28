/**
 * The Score tab's order of sports, made for the person (the site owner, 28 Dec 2026: "Make it personalised so much! I
 * love it"): the sports they scored on this phone, newest first; then the sports commonly played where their phone's
 * time zone is (a short list of our own picks, by region, not measured); then the rest with Padel first, his choice
 * for this tab ("show our boost Padel scoring"). Nothing is asked for and nothing leaves the phone. Pure.
 */

/** Every sport the app scores, Padel first. */
export const DEFAULT_ORDER = ['padel', 'pickleball', 'tennis', 'football', 'badminton', 'basketball', 'volleyball', 'table-tennis', 'cricket', 'other'] as const;

const PADEL = ['padel', 'football', 'tennis'];
const CRICKET = ['cricket', 'football', 'badminton', 'tennis'];

/** Our picks by time zone: the first match wins. */
const PLACES: { zones: RegExp; sports: string[] }[] = [
  // Spain, Portugal, Italy, Sweden, the Gulf, Argentina, Mexico and their neighbours: padel is big there.
  {
    zones: /^(Europe\/(Madrid|Lisbon|Rome|Stockholm)|Atlantic\/(Canary|Madeira)|Asia\/(Dubai|Qatar|Riyadh|Kuwait|Bahrain|Muscat)|America\/(Argentina\/.+|Buenos_Aires|Mexico_City|Montevideo|Asuncion|Santiago))$/,
    sports: PADEL,
  },
  // Where cricket is the game.
  { zones: /^(Asia\/(Karachi|Dhaka|Colombo|Kathmandu|Kabul)|Australia\/.+|Pacific\/Auckland|Africa\/(Johannesburg|Harare)|America\/(Port_of_Spain|Barbados|Jamaica|Guyana|Antigua))$/, sports: CRICKET },
  { zones: /^Europe\/(London|Dublin)$/, sports: ['football', 'padel', 'tennis', 'cricket'] },
  // The United States and Canada.
  {
    zones: /^(America\/(New_York|Chicago|Denver|Los_Angeles|Phoenix|Anchorage|Detroit|Boise|Toronto|Vancouver|Edmonton|Winnipeg|Halifax|Regina|Indiana\/.+|Kentucky\/.+)|Pacific\/Honolulu)$/,
    sports: ['pickleball', 'basketball', 'tennis', 'football'],
  },
  { zones: /^Asia\/(Singapore|Kuala_Lumpur|Jakarta|Bangkok|Ho_Chi_Minh|Manila)$/, sports: ['badminton', 'football', 'pickleball', 'basketball'] },
  { zones: /^Europe\//, sports: ['football', 'padel', 'tennis', 'basketball'] },
  { zones: /^America\//, sports: ['football', 'padel', 'basketball', 'volleyball'] },
  { zones: /^Africa\//, sports: ['football', 'basketball', 'volleyball'] },
];

/** The sports we picked for a time zone, or none. */
export function placePicks(zone: string | null | undefined): string[] {
  if (!zone) return [];
  return PLACES.find((p) => p.zones.test(zone))?.sports ?? [];
}

export type ScoreOrder = {
  /** Every sport key, the one to show big first. */
  order: string[];
  /** Why the first one is first: scored here before, picked for the place, or Padel by default. */
  why: 'recent' | 'place' | 'default';
};

/** recent: the sport keys of matches scored on this phone, newest first (repeats allowed). */
export function sportOrder({ zone, recent }: { zone: string | null; recent: readonly string[] }): ScoreOrder {
  const known = new Set<string>(DEFAULT_ORDER);
  const mine = recent.filter((k) => known.has(k));
  const place = placePicks(zone);
  const order = [...new Set([...mine, ...place, ...DEFAULT_ORDER])];
  return { order, why: mine.length ? 'recent' : place.length ? 'place' : 'default' };
}
