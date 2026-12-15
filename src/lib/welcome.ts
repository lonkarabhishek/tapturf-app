import { readKey, writeKey } from '@/lib/store';

/**
 * Which accounts have had the welcome on this phone (src/components/welcome.tsx): once per account, new to TapTurf or
 * from tapturf.in. Account ids only, the latest 20; nothing is sent.
 */
const KEY = 'tapturf_welcome_seen_v1';

async function seenList(): Promise<string[]> {
  try {
    const o = JSON.parse((await readKey(KEY)) || '[]') as unknown;
    return Array.isArray(o) ? o.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export async function welcomeSeen(userId: string): Promise<boolean> {
  return (await seenList()).includes(userId);
}

export async function markWelcomeSeen(userId: string): Promise<void> {
  const l = (await seenList()).filter((x) => x !== userId);
  await writeKey(KEY, JSON.stringify([...l, userId].slice(-20))).catch(() => {});
  [...waiting].forEach((f) => f());
}

const waiting = new Set<() => void>();

/**
 * Resolves once this account's welcome is over (or was before), so the questions asked after a sign-in (notifications,
 * a missing number) never land on top of it. Gives up waiting after 5 minutes (Home never shown, say).
 */
export async function afterWelcome(userId: string): Promise<void> {
  if (await welcomeSeen(userId)) return;
  await new Promise<void>((resolve) => {
    const done = () => {
      waiting.delete(done);
      clearTimeout(t);
      resolve();
    };
    const t = setTimeout(done, 5 * 60_000);
    waiting.add(done);
  });
}
