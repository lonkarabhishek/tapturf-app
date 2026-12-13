import { api } from '@/lib/api';
import { turnPushOff } from '@/lib/push';
import { toDue, toEffects, type CloseEffects, type DeletionError } from '@/shared/account/close';

/**
 * Deleting your account from the app: the website's three calls
 * (shared/account/close.ts), with the sign-in's token. Asking first stops
 * this phone's notifications, then the account waits 7 days before it is
 * erased; signing in again in that time shows Keep my account.
 */

export type Deletion = { state: 'none'; can: true; effects: CloseEffects } | { state: 'none'; can: false } | { state: 'none'; kept: boolean } | { state: 'waiting'; due: string } | { error: DeletionError };

function read(r: Awaited<ReturnType<typeof api<unknown>>>): Deletion {
  if (!r.ok) {
    const e = r.error === 'team' || r.error === 'off' || r.error === 'slow' ? r.error : r.status === 503 ? 'off' : r.status === 429 ? 'slow' : 'unavailable';
    return { error: e as DeletionError };
  }
  const o = (r.body ?? {}) as Record<string, unknown>;
  if (o.state === 'waiting') {
    const due = toDue(o.due);
    return due ? { state: 'waiting', due } : { error: 'unavailable' };
  }
  if (o.state === 'none') {
    if (o.can === true) return { state: 'none', can: true, effects: toEffects(o.effects) };
    if (o.can === false) return { state: 'none', can: false };
    return { state: 'none', kept: o.kept === true };
  }
  return { error: 'unavailable' };
}

/** What deleting this account would do, or that it already waits. */
export const deletionCheck = async () => read(await api<unknown>('/api/account/deletion', { auth: true }));

/** Ask to delete: this phone's notifications stop first, while the sign-in still works. */
export async function deletionAsk(): Promise<Deletion> {
  await turnPushOff().catch(() => {});
  return read(await api<unknown>('/api/account/deletion', { method: 'POST', auth: true, body: JSON.stringify({ via: 'app' }) }));
}

/** Keep my account (within the 7 days). */
export const deletionKeep = async () => read(await api<unknown>('/api/account/deletion', { method: 'DELETE', auth: true }));
