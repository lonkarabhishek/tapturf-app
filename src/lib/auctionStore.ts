import { readKey, writeKey } from '@/lib/store';
import { AUCTION_CODE_RE, AUCTION_SECRET_RE, OWNER_TOKEN_RE } from '@/shared/auction/types';

/**
 * What this phone keeps for auctions, as the website keeps it in the
 * browser (lib/auction/store.ts): for an auction it runs, the secret that
 * lets it run the desk; for a team it bids for, that team's owner link token.
 * Kept on the phone only. Lose the secret and the desk can be taken back by
 * signing in with the account the auction is kept with (claim).
 */

const KEY = 'tapturf_app_auctions_v1';
type Store = { desk: Record<string, { secret: string; name: string; at: number }>; owner: Record<string, string> };

async function load(): Promise<Store> {
  try {
    const raw = await readKey(KEY);
    const s = raw ? (JSON.parse(raw) as Partial<Store>) : {};
    return { desk: s.desk && typeof s.desk === 'object' ? s.desk : {}, owner: s.owner && typeof s.owner === 'object' ? s.owner : {} };
  } catch {
    return { desk: {}, owner: {} };
  }
}

export async function saveDesk(code: string, secret: string, name: string) {
  if (!AUCTION_CODE_RE.test(code) || !AUCTION_SECRET_RE.test(secret)) return;
  const s = await load();
  s.desk[code] = { secret, name: name.slice(0, 60), at: Date.now() };
  await writeKey(KEY, JSON.stringify(s));
}

export async function deskSecret(code: string): Promise<string | null> {
  return (await load()).desk[code]?.secret ?? null;
}

export async function myDesks(): Promise<{ code: string; name: string; at: number }[]> {
  const s = await load();
  return Object.entries(s.desk)
    .map(([code, d]) => ({ code, name: d.name, at: d.at }))
    .sort((a, b) => b.at - a.at);
}

/** Forget an auction this phone ran (after it was taken down). */
export async function forgetDesk(code: string) {
  const s = await load();
  delete s.desk[code];
  delete s.owner[code];
  await writeKey(KEY, JSON.stringify(s));
}

export async function saveOwner(code: string, token: string) {
  if (!AUCTION_CODE_RE.test(code) || !OWNER_TOKEN_RE.test(token)) return;
  const s = await load();
  s.owner[code] = token;
  await writeKey(KEY, JSON.stringify(s));
}

export async function ownerToken(code: string): Promise<string | null> {
  return (await load()).owner[code] ?? null;
}

/** Reads a pasted tapturf.in auction link (or a bare code): which page, the code, and an owner token. */
export function readAuctionLink(text: string): { code: string; page: 'watch' | 'bid' | 'register' | 'manage'; token: string | null } | null {
  const t = text.trim();
  if (AUCTION_CODE_RE.test(t)) return { code: t, page: 'watch', token: null };
  const m = /\/auction\/([a-z0-9]{12})(?:\/(bid|register|manage|screen))?(?:[/?#]|$)/i.exec(t);
  if (!m) return null;
  const code = m[1].toLowerCase();
  const page = m[2] === 'bid' || m[2] === 'register' || m[2] === 'manage' ? m[2] : 'watch';
  const tok = /[#?&]t=([0-9a-f]{32})/i.exec(t)?.[1]?.toLowerCase() ?? null;
  return { code, page, token: tok };
}
