import { readKey, writeKey } from '@/lib/store';

/**
 * What's New (audit P2, 14 Dec 2026): a short note after an update, from this list in the app. Newest first; add an
 * entry with a new id when a published update is worth telling people about. Only what is really in the app, in plain
 * words. Shown once per id, never on a first install (nothing is new to someone who just arrived).
 */
export type WhatsNewEntry = { id: string; title: string; lines: string[] };

export const WHATS_NEW: WhatsNewEntry[] = [
  {
    id: '2026-12-14',
    title: "What's new",
    lines: [
      'Join the waitlist on a full game. When a spot opens, the app tells the next person in line.',
      'Repeat a game every week or month when you host, or host a past game again.',
      'Block or report a player from their profile, a request or a game.',
      'Add players by name or tag TapTurf players when you set up a match to score.',
      'Home shows a little sun, cloud or rain where you are, if location is on.',
    ],
  },
];

const SEEN_KEY = 'tapturf_whats_new_seen_v1';

/** The entry to show now, or null. firstStart: this phone has not been past the sign-in screen before. */
export async function whatsNewToShow(firstStart: boolean): Promise<WhatsNewEntry | null> {
  const latest = WHATS_NEW[0];
  if (!latest) return null;
  const seen = await readKey(SEEN_KEY);
  if (seen === latest.id) return null;
  if (!seen && firstStart) {
    await writeKey(SEEN_KEY, latest.id);
    return null;
  }
  return latest;
}

export async function markWhatsNewSeen(id: string): Promise<void> {
  await writeKey(SEEN_KEY, id);
}
