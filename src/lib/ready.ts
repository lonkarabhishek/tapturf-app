import { api } from '@/lib/api';
import type { AnswerResult, FillResponse, MineResponse, MyInvite, SendResult } from '@/shared/ready/invites';
import type { ReadyAreasResponse, ReadyCountsResponse, ReadyDraft, ReadyMineResponse, ReadySetResponse } from '@/shared/ready/ready';

/**
 * Ready to Play and host invites, the website's lib/ready/client.ts on the app's api(): the player's own choice
 * through /api/ready with this phone's sign-in (never a user id), the two public reads (counts per city, a city's
 * localities), and a game's invitations (/api/games/<id>/invites). Rules and every word: src/shared/ready (copied).
 * A failed read answers null; nothing here throws.
 */
export async function readyMine(): Promise<ReadyMineResponse | null> {
  const r = await api<ReadyMineResponse>('/api/ready', { auth: true });
  return r.ok && r.body && 'on' in r.body ? r.body : null;
}

export async function readySet(draft: ReadyDraft): Promise<ReadySetResponse> {
  const r = await api<ReadySetResponse>('/api/ready', { method: 'POST', auth: true, body: JSON.stringify(draft) });
  if (r.status === 401) return { r: 'login' };
  const b = (r.ok ? r.body : r.data) as ReadySetResponse | undefined;
  return b && typeof b === 'object' && 'r' in b ? b : { r: 'unavailable' };
}

export async function readyOff(): Promise<boolean> {
  const r = await api('/api/ready', { method: 'DELETE', auth: true });
  return r.ok;
}

export async function readyCounts(): Promise<ReadyCountsResponse | null> {
  const r = await api<ReadyCountsResponse>('/api/ready/counts');
  return r.ok && r.body && 'on' in r.body ? r.body : null;
}

export async function readyAreas(city: string): Promise<string[] | null> {
  const r = await api<ReadyAreasResponse>(`/api/ready/areas/${encodeURIComponent(city)}`);
  return r.ok && r.body && Array.isArray(r.body.areas) ? r.body.areas.filter((a): a is string => typeof a === 'string') : null;
}

const invitesPath = (gameId: string) => `/api/games/${encodeURIComponent(gameId)}/invites`;

/** The host's card; null when it can't be read or the caller is not the host. */
export async function gameFill(gameId: string): Promise<FillResponse | null> {
  const r = await api<FillResponse | MineResponse>(invitesPath(gameId), { auth: true });
  return r.ok && r.body && 'host' in r.body && r.body.host === true ? r.body : null;
}

/** The caller's own waiting invitation to a game, if any. */
export async function myInvite(gameId: string): Promise<MyInvite | null> {
  const r = await api<FillResponse | MineResponse>(invitesPath(gameId), { auth: true });
  return r.ok && r.body && 'host' in r.body && r.body.host === false ? r.body.mine : null;
}

export async function sendInvite(gameId: string, kind: 'ready' | 'past', ref: string): Promise<SendResult> {
  const r = await api<SendResult>(invitesPath(gameId), { method: 'POST', auth: true, body: JSON.stringify({ kind, ref }) });
  if (r.status === 401) return { r: 'login' };
  const b = (r.ok ? r.body : r.data) as SendResult | undefined;
  return b && typeof b === 'object' && 'r' in b ? b : { r: 'unavailable' };
}

export async function answerInvite(gameId: string, yes: boolean): Promise<AnswerResult> {
  const r = await api<AnswerResult>(invitesPath(gameId), { method: 'POST', auth: true, body: JSON.stringify({ answer: yes ? 'yes' : 'no' }) });
  if (r.status === 401) return { r: 'login' };
  const b = (r.ok ? r.body : r.data) as AnswerResult | undefined;
  return b && typeof b === 'object' && 'r' in b ? b : { r: 'unavailable' };
}
