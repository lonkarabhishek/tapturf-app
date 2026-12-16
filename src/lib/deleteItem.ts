import { api } from '@/lib/api';
import { deleteError, type DeleteAsk, type DeleteKind } from '@/shared/live/deleteItems';

/**
 * Deleting a match, a tournament or an auction from TapTurf (the website's lib/live/deleteItems.ts has the API):
 * with the secret this phone holds, and the sign-in when there is one (the account that made it works from any
 * phone). The server and the database decide whose it is; a button is never the check.
 */
const PATH: Record<DeleteKind, string> = { match: 'live', tournament: 'tournament', auction: 'auction' };

async function call<T>(kind: DeleteKind, code: string, body: object): Promise<{ ok: true; body: T } | { ok: false; error: string }> {
  const path = `/api/${PATH[kind]}/${code}/delete`;
  const init = { method: 'POST', body: JSON.stringify(body) };
  let r = await api<T>(path, { ...init, auth: true });
  // Not signed in on this phone: the secret alone.
  if (!r.ok && r.status === 401 && r.error === 'Please sign in first.') r = await api<T>(path, init);
  if (r.ok) return { ok: true, body: r.body };
  return { ok: false, error: deleteError(r.error) };
}

/** What deleting would take, for the first confirm. */
export async function askDelete(kind: DeleteKind, code: string, secret: string | null): Promise<{ ok: true; ask: DeleteAsk } | { ok: false; error: string }> {
  const r = await call<{ ask?: DeleteAsk }>(kind, code, secret ? { secret } : {});
  if (!r.ok) return r;
  return r.body.ask ? { ok: true, ask: r.body.ask } : { ok: false, error: deleteError('unavailable') };
}

/** Delete it, with the word the person typed. */
export async function applyDelete(kind: DeleteKind, code: string, secret: string | null, typed: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const r = await call<{ done?: boolean }>(kind, code, { ...(secret ? { secret } : {}), apply: true, confirm: typed });
  if (!r.ok) return r;
  return r.body.done ? { ok: true } : { ok: false, error: deleteError('unavailable') };
}
