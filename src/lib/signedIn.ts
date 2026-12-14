import { askSignIn } from '@/components/live-panel';
import { currentAuth } from '@/lib/auth';

/**
 * Calling or messaging a turf takes a sign-in (the site owner, 14 Dec 2026: "Turfs calls, restrict to only signed in
 * users"; the website does the same: a signed-out tap opens its sign-in). True when signed in, after asking if needed.
 */
export async function signedInOrAsk(): Promise<boolean> {
  if (await currentAuth()) return true;
  return askSignIn();
}
