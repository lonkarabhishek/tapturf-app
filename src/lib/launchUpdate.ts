import * as Updates from "expo-updates";

/**
 * A fresh install starts on the code built into the app, which can be days older than the latest update.
 * While the splash is still up on a first start, look for a newer update for a few seconds; if one downloads
 * in time, restart into it so the first screen anyone sees is today's. Slow or offline: carry on with the
 * built-in code, and the update applies at the next start as before.
 */
export async function freshStartUpdate(limitMs = 6000): Promise<void> {
  if (__DEV__ || !Updates.isEnabled) return;
  const got = await Promise.race([
    (async () => {
      const check = await Updates.checkForUpdateAsync();
      if (!check.isAvailable) return false;
      const fetched = await Updates.fetchUpdateAsync();
      return fetched.isNew;
    })().catch(() => false),
    new Promise<boolean>((done) => setTimeout(() => done(false), limitMs)),
  ]);
  if (got) await Updates.reloadAsync().catch(() => {});
}
