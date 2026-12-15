import { API_BASE } from '@/config';
import { tournamentSecret } from '@/lib/tournamentHost';
import type { Op } from '@/shared/tournament/types';

/**
 * The organiser's changes to a tournament from the app, through the website's own route (PATCH /api/tournament/<code>
 * { secret, ...op }, components/tournament/api.ts changeTournament): the secret kept on this phone decides what may be
 * changed, checked by the database (a scorer may only enter results and link or unlink scorecards). Several changes
 * are sent one after the other and stop at the first refusal. Words are the website's.
 */
export type DeskAnswer = { ok: true } | { ok: false; error: string };

const WORDS: Record<string, string> = {
  forbidden: "This phone can't change this tournament. Open it on the phone that set it up, or sign in with the account it is kept with.",
  gone: 'This tournament has been taken down.',
  taken: 'Another team already has that name.',
  limit: 'Too many changes just now. Try again in a minute.',
  slow: 'Changes too close together. Try again in a moment.',
  bad: "That change couldn't be saved. Check it and try again.",
  unavailable: "TapTurf isn't answering. Try again in a moment.",
};

export async function changeTournament(code: string, ops: Op[]): Promise<DeskAnswer> {
  const entry = await tournamentSecret(code);
  if (!entry) return { ok: false, error: WORDS.forbidden };
  for (const op of ops) {
    try {
      const res = await fetch(`${API_BASE}/api/tournament/${code}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ secret: entry.secret, ...op }),
      });
      if (!res.ok) {
        const b = (await res.json().catch(() => null)) as { error?: string } | null;
        if (b?.error === 'forbidden' && entry.role === 'scorer') return { ok: false, error: 'A scorer can score matches and enter results. Ask the organiser for anything else.' };
        return { ok: false, error: WORDS[b?.error ?? ''] ?? WORDS.unavailable };
      }
    } catch {
      return { ok: false, error: 'No connection. Check it and try again.' };
    }
  }
  return { ok: true };
}

/** "5.3" overs as balls (33); null when it is not overs. */
export function oversToBalls(text: string): number | null {
  const t = text.trim();
  if (!/^\d{1,2}(\.[0-5])?$/.test(t)) return null;
  const [o, b] = t.split('.');
  return Number(o) * 6 + Number(b ?? 0);
}

export const ballsToOvers = (balls: number) => `${Math.floor(balls / 6)}${balls % 6 ? `.${balls % 6}` : ''}`;
