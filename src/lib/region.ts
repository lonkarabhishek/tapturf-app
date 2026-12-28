/**
 * Is this phone outside India? Read from the phone's own time zone, with no location permission (the site owner,
 * 28 Dec 2026: "Can we hide Turf Tab if person is outside of India? And instead show our boost Padel scoring or any
 * other sports scoring", "for people outside of india we need to make sure that they use it to score their sports").
 *
 * The time zone follows where the phone is when it sets its clock from the network (the default), so an Indian phone
 * abroad reads as outside India and a visitor's phone in India reads as inside. It is wrong when someone set the zone
 * by hand, or turned automatic time off before travelling. The region setting (Settings, Language & Region) was not
 * used: many phones in India are set to the United States, so it would hide Turfs from people in India.
 *
 * When the zone can't be read, or is a placeholder (UTC, GMT), it counts as India: Turfs stay. Pure but for
 * deviceZone.
 */

/** India's time zone, by both the names phones use. */
const INDIA = new Set(['Asia/Kolkata', 'Asia/Calcutta']);
/** What a phone or a test machine reports when it does not really know where it is. */
const UNSURE = new Set(['UTC', 'Etc/UTC', 'Etc/UCT', 'UCT', 'GMT', 'Etc/GMT', 'Etc/Unknown', 'Factory']);

/** true in India, false outside it, null when the zone says nothing. */
export function zoneInIndia(zone: string | null | undefined): boolean | null {
  if (!zone || UNSURE.has(zone)) return null;
  return INDIA.has(zone);
}

/** The phone's time zone, from the JavaScript engine's own Intl (no native module), or null. */
export function deviceZone(): string | null {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || null;
  } catch {
    return null;
  }
}

/** Outside India for sure: the zone is a real one and not India's. Unsure stays India. */
export const outsideIndia = (zone: string | null = deviceZone()): boolean => zoneInIndia(zone) === false;
