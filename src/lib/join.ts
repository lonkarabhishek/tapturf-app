import { api } from '@/lib/api';
import { markStep } from '@/lib/started';

/**
 * Asking to join a game, through the website's routes
 * (lib/games/client.ts sendRequestCall, requestsForGameCall):
 *   GET  /api/games/<id>/requests  -> { host: true, ... } | { host: false, mine: { id, status } | null }
 *   POST /api/games/<id>/requests { note }  -> { r: "ok", request }
 * Taking a request back is withdrawRequest in lib/me.ts.
 */

export type JoinState = { kind: 'host' } | { kind: 'none' } | { kind: 'mine'; id: string; status: 'pending' | 'accepted' | 'declined' | 'withdrawn' } | { kind: 'login' } | { kind: 'error'; error: string };

export async function readJoin(gameId: string): Promise<JoinState> {
  const r = await api<{ host?: boolean; mine?: { id?: unknown; status?: unknown } | null }>(`/api/games/${encodeURIComponent(gameId)}/requests`, { auth: true });
  if (!r.ok) return r.status === 401 ? { kind: 'login' } : { kind: 'error', error: r.error };
  if (r.body?.host === true) return { kind: 'host' };
  const m = r.body?.mine;
  if (m && typeof m.id === 'string' && (m.status === 'pending' || m.status === 'accepted' || m.status === 'declined' || m.status === 'withdrawn')) {
    return m.status === 'withdrawn' ? { kind: 'none' } : { kind: 'mine', id: m.id, status: m.status };
  }
  return { kind: 'none' };
}

/** The website's words for a refused request (lib/games/client.ts gameProblem). */
const REASON: Record<string, string> = {
  gone: "This game isn't on TapTurf any more.",
  own: 'This is your own game.',
  closed: 'This game is over or cancelled.',
  full: 'This game is full.',
  joined: "You're already in this game.",
  pending: 'You already have a pending request.',
  blocked: "You can't ask to join this game.",
};

export async function askToJoin(gameId: string, note: string): Promise<string | null> {
  const n = note.trim();
  const r = await api<{ reason?: string }>(`/api/games/${encodeURIComponent(gameId)}/requests`, {
    method: 'POST',
    auth: true,
    body: JSON.stringify({ note: n ? n.slice(0, 280) : null }),
  });
  if (r.ok) {
    markStep('game');
    return null;
  }
  const words = reasonWords(r.reason);
  if (words) return words;
  return r.status === 401 ? 'TapTurf did not accept this sign-in. Sign out and sign in again. If it keeps happening, tell us from Settings, Help and feedback.' : r.error;
}

/** A refusal's reason, when the API sent one. */
function reasonWords(reason: unknown): string | null {
  return typeof reason === 'string' ? (REASON[reason] ?? null) : null;
}
