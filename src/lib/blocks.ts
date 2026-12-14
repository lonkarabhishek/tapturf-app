import { api } from '@/lib/api';
import { supabase } from '@/lib/supabase';

/**
 * Blocking and reporting another player, through the website's routes as the
 * signed-in person (lib/account/blocks.ts on the website, its database file
 * 20270112_user_blocks.sql):
 *   GET    /api/account/blocks                      the people I block
 *   POST   /api/account/blocks  { id | username }   block
 *   DELETE /api/account/blocks  { id | username }   unblock
 *   POST   /api/account/report  { id | username, reason, note?, context?, block? }
 * The database enforces a block both ways (no join request, no tag). The app
 * also leaves a blocked player's games and requests out of what it shows,
 * from the list kept here for the session. Before the website has the routes,
 * every call says so plainly and nothing is hidden.
 */

export type Blocked = { id: string; name: string; photo: string | null; u: string | null; at: string };
export type Who = { id: string } | { username: string };
export type ReportReason = 'abuse' | 'spam' | 'fake' | 'unsafe' | 'other';

export const REASONS: { value: ReportReason; label: string }[] = [
  { value: 'abuse', label: 'Abusive or rude' },
  { value: 'spam', label: 'Spam or scam' },
  { value: 'fake', label: 'Fake profile' },
  { value: 'unsafe', label: 'Made me feel unsafe' },
  { value: 'other', label: 'Something else' },
];

export const BLOCK_COPY = {
  what: "They won't be able to send you join requests or add you to a game, and you won't see theirs. They are not told.",
  notYet: 'Blocking and reporting arrive with the next TapTurf website update. Try again in a day.',
  reported: 'Thanks. The TapTurf team will look at it. They are not told who reported them.',
};

let cache: { uid: string; ids: Set<string> } | null = null;
let failedAt = 0;

async function uid(): Promise<string | null> {
  const { data } = await supabase().auth.getSession();
  return data.session?.user.id ?? null;
}

function errorOf(status: number, error: string): string {
  if (status === 503 || status === 404) return BLOCK_COPY.notYet;
  if (error === 'limit') return 'You have reached the limit for now. Try again tomorrow.';
  if (error === 'not_allowed') return "You can't do that to yourself.";
  if (status === 401) return 'Sign in first.';
  return error.startsWith('No connection') || error.startsWith('TapTurf took') ? error : 'Could not do that. Please try again.';
}

export async function fetchBlocks(): Promise<{ ok: true; blocks: Blocked[] } | { ok: false; error: string }> {
  const r = await api<{ blocks?: unknown }>('/api/account/blocks', { auth: true });
  if (!r.ok) return { ok: false, error: errorOf(r.status, r.error) };
  const blocks = (Array.isArray(r.body?.blocks) ? r.body.blocks : [])
    .map((x) => x as Record<string, unknown>)
    .filter((x) => typeof x.id === 'string')
    .map((x) => ({
      id: x.id as string,
      name: typeof x.name === 'string' ? x.name : 'A player',
      photo: typeof x.photo === 'string' && x.photo.startsWith('https://') ? x.photo : null,
      u: typeof x.u === 'string' ? x.u : null,
      at: typeof x.at === 'string' ? x.at : '',
    }));
  const me = await uid();
  if (me) cache = { uid: me, ids: new Set(blocks.map((b) => b.id)) };
  failedAt = 0;
  return { ok: true, blocks };
}

/** The ids I block, read once per signed-in account and kept current by setBlock. Empty when it can't be read. */
export async function blockedIds(): Promise<Set<string>> {
  const me = await uid();
  if (!me) return new Set();
  if (cache?.uid === me) return cache.ids;
  // Not readable (no connection, or the website doesn't have it yet): nothing hidden, asked again after 10 minutes.
  if (failedAt && Date.now() - failedAt < 600_000) return new Set();
  const r = await fetchBlocks();
  if (!r.ok) failedAt = Date.now();
  return r.ok ? (cache?.ids ?? new Set()) : new Set();
}

export async function setBlock(who: Who, on: boolean): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const r = await api<{ id?: unknown }>('/api/account/blocks', { method: on ? 'POST' : 'DELETE', auth: true, body: JSON.stringify(who) });
  if (!r.ok) return { ok: false, error: errorOf(r.status, r.error) };
  const id = typeof r.body?.id === 'string' ? r.body.id : 'id' in who ? who.id : '';
  const me = await uid();
  if (me && cache?.uid === me && id) {
    if (on) cache.ids.add(id);
    else cache.ids.delete(id);
  }
  return { ok: true, id };
}

export async function report(who: Who, reason: ReportReason, note: string, context: 'profile' | 'request' | 'game', block: boolean): Promise<{ ok: true } | { ok: false; error: string }> {
  const r = await api<unknown>('/api/account/report', { method: 'POST', auth: true, body: JSON.stringify({ ...who, reason, note: note.trim() || undefined, context, block }) });
  if (!r.ok) return { ok: false, error: errorOf(r.status, r.error) };
  if (block) cache = null;
  return { ok: true };
}
