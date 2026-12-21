import { router } from 'expo-router';
import { useEffect, useState } from 'react';

import { Button } from '@/components/button';
import { Screen } from '@/components/screen';
import { SignInWays } from '@/components/sign-in-ways';
import { ThemedText } from '@/components/themed-text';
import { mergeOpen } from '@/lib/accountLink';

/**
 * Ways to log in (Settings): every way into this account, with Remove for the one that was added (the site owner, 21 Dec
 * 2026). Linking a second TapTurf account is one tap away when it is open to this account.
 */
export default function SignInsScreen() {
  const [linkOpen, setLinkOpen] = useState(false);
  useEffect(() => {
    let live = true;
    void mergeOpen().then((ok) => live && setLinkOpen(ok));
    return () => {
      live = false;
    };
  }, []);
  return (
    <Screen>
      <SignInWays />
      {linkOpen ? (
        <>
          <ThemedText type="small" themeColor="textSecondary">
            Have a second TapTurf account, made with your number or with Google or Apple? Link the two and both ways open one account.
          </ThemedText>
          <Button label="Link another account" variant="secondary" onPress={() => router.push('/link-account')} />
        </>
      ) : null}
    </Screen>
  );
}
