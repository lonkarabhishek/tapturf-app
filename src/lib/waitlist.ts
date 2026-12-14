import { api } from '@/lib/api';

/**
 * A full game's waitlist, through the website's /api/games/<id>/waitlist (lib/games/waitlist.ts there,
 * 20270113_game_waitlist.sql). When a spot opens, the next in line is told in the app and then asks to join
 * as always; the host still says yes or no, so the waitlist never puts more people in than the game has spots.
 */

export type Waitlist = { mine: 'waiting' | 'told' | null; place: number; waiting: number };
export type WaitlistAnswer = { ok: true; data: Waitlist } | { ok: false; notYet: boolean; error: string };

const REASON: Record<string, string> = {
  open: 'A spot is free now: ask to join instead.',
  pending: 'Your request is already with the host.',
  joined: "You're already in this game.",
  closed: 'This game is over or called off.',
  blocked: "You can't wait for this game.",
  long: '50 people are already waiting for this game.',
  own: 'This is your own game.',
};

function parse(b: unknown): Waitlist {
  const o = (b && typeof b === 'object' ? b : {}) as Record<string, unknown>;
  const n = (x: unknown) => (typeof x === 'number' && x > 0 ? Math.floor(x) : 0);
  return { mine: o.mine === 'waiting' || o.mine === 'told' ? o.mine : null, place: n(o.place), waiting: n(o.waiting) };
}

async function call(gameId: string, method: 'GET' | 'POST' | 'DELETE'): Promise<WaitlistAnswer> {
  const r = await api<unknown>(`/api/games/${encodeURIComponent(gameId)}/waitlist`, { method, auth: true });
  if (r.ok) return { ok: true, data: parse(r.body) };
  return { ok: false, notYet: r.status === 404 || r.status === 503, error: (r.reason && REASON[r.reason]) || 'Could not do that. Please try again.' };
}

export const readWaitlist = (gameId: string) => call(gameId, 'GET');
export const joinWaitlist = (gameId: string) => call(gameId, 'POST');
export const leaveWaitlist = (gameId: string) => call(gameId, 'DELETE');
