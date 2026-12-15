import { useEffect, useState } from 'react';
import { Alert, Platform, Pressable, StyleSheet } from 'react-native';
import { Text } from '@/components/app-text';

import { AU } from '@/components/auction-arena';
import { Icon } from '@/components/icons';
import { askSignIn } from '@/components/live-panel';
import { followAuction } from '@/lib/auctionApi';
import { useSession } from '@/lib/auth';
import { haptic } from '@/lib/haptics';
import { turnPushOn } from '@/lib/push';

/**
 * Notify me on an auction (website components/auction/NotifyButton.tsx): for 12 hours, sales (at most one every 2
 * minutes, the rest folded into the next), a pause, its return and the finish reach this phone as notifications,
 * even with the app closed. Turning it on also turns this phone's notifications on. A team's tagged owner hears of
 * their own bids and buys without it. Hidden while the website doesn't have it yet, and for a finished auction.
 */
export function NotifyButton({ code, done }: { code: string; done: boolean }) {
  const session = useSession();
  const uid = session?.user?.id ?? null;
  const [state, setState] = useState<'unknown' | 'hidden' | 'on' | 'off'>('unknown');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!uid || done) return;
    let live = true;
    void followAuction(code, null).then((r) => {
      if (!live) return;
      if ('error' in r) setState(r.error === 'off' || r.error === 'gone' ? 'hidden' : 'off');
      else setState(r.following ? 'on' : 'off');
    });
    return () => {
      live = false;
    };
  }, [code, done, uid]);

  if (done || state === 'hidden' || (uid && state === 'unknown')) return null;
  const on = state === 'on';
  const say = (title: string, body: string) => (Platform.OS === 'web' ? globalThis.alert?.(`${title}\n${body}`) : Alert.alert(title, body));

  const toggle = async () => {
    if (!uid) {
      if (!(await askSignIn())) return;
      return;
    }
    setBusy(true);
    const r = await followAuction(code, !on);
    if ('error' in r) {
      setBusy(false);
      haptic.warning();
      return say('Not changed', r.error === 'limit' ? "You're following 20 auctions already. Turn one off first." : 'Try again in a moment.');
    }
    setState(r.following ? 'on' : 'off');
    haptic.tap();
    if (r.following) {
      const push = Platform.OS === 'web' ? 'on' : await turnPushOn();
      setBusy(false);
      say(
        'Notifying you',
        push === 'on'
          ? "For 12 hours you'll get each sale (at most one every 2 minutes), pauses and the finish, even with the app closed."
          : "It's on, but this phone's notifications are off, so alerts will only be in your Alerts. Turn notifications on in Settings to get them here.",
      );
    } else {
      setBusy(false);
    }
  };

  return (
    <Pressable
      onPress={() => void toggle()}
      disabled={busy}
      accessibilityRole="button"
      accessibilityState={{ selected: on, busy }}
      accessibilityLabel={on ? 'Notifying you about this auction. Tap to stop' : 'Notify me about this auction'}
      hitSlop={6}
      style={({ pressed }) => [styles.btn, on && styles.on, (pressed || busy) && styles.pressed]}>
      <Icon name="bell" size={16} color={on ? AU.bg : AU.ink} />
      <Text style={[styles.text, on && { color: AU.bg }]}>{uid ? (on ? 'Notifying' : 'Notify me') : 'Alerts'}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 40, borderRadius: 999, paddingHorizontal: 12, borderWidth: 1, borderColor: AU.line },
  on: { backgroundColor: '#B9F2C8', borderColor: '#B9F2C8' },
  text: { color: AU.ink, fontSize: 13, fontWeight: '700' },
  pressed: { opacity: 0.7 },
});
