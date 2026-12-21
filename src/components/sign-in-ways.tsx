import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Platform, Pressable, StyleSheet, View } from 'react-native';

import { Card } from '@/components/card';
import { Icon, type IconName } from '@/components/icons';
import { openPhoneSheet } from '@/components/phone-sign-in';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { addGoogleToPhone, removeGoogleFromPhone, removeNumber } from '@/lib/accountLink';
import { currentAuth, sessionWays } from '@/lib/auth';
import { haptic } from '@/lib/haptics';
import { fetchProfile, type Profile } from '@/lib/me';
import { ADD_WAY_BODY, pickAddWay } from '@/lib/profileAsks';

/**
 * Ways to log in (the site owner, 21 Dec 2026: "can we show all linked emails and accounts and give an option to remove
 * if necessary?"): every way into this account and its email, the one this phone is signed in with marked. Only a way
 * that was added can be taken off; the account's own way (the number of a phone account, Google or Apple of a Google or
 * Apple account) stays, so nobody can remove their last way in. Taking one off asks first and confirms it is you (an OTP,
 * or Google or Apple again on a throwaway session); the website checks everything again.
 */

/** "+919876543210" as "+91 98765 43210". */
const prettyPhone = (p: string) => {
  const d = p.replace(/\D/g, '').slice(-10);
  return d.length === 10 ? `+91 ${d.slice(0, 5)} ${d.slice(5)}` : p;
};

/** What an address says about where it came from; never a guess beyond the address itself. */
const providerOf = (email: string | null): 'Apple' | 'Google' | 'Google or Apple' =>
  email && /@privaterelay\.appleid\.com$/i.test(email) ? 'Apple' : email && /@(gmail|googlemail)\.com$/i.test(email) ? 'Google' : 'Google or Apple';

type Way = { key: string; icon: IconName; title: string; body: string; note: string; action?: { label: string; danger?: boolean; run: () => Promise<void> } };

export function SignInWays({ onChange }: { onChange?: () => void }) {
  const theme = useTheme();
  const [profile, setProfile] = useState<Profile | null | undefined>(undefined);
  const [via, setVia] = useState<'phone' | 'supabase' | null>(null);
  const [own, setOwn] = useState<('google' | 'apple')[]>([]);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [p, a, w] = await Promise.all([fetchProfile(), currentAuth(), sessionWays()]);
    setProfile(p.ok ? p.data : null);
    setVia(a ? a.via : null);
    setOwn(w);
  }, []);

  useEffect(() => {
    let live = true;
    void Promise.resolve().then(() => {
      if (live) void load();
    });
    return () => {
      live = false;
    };
  }, [load]);

  if (profile === undefined) return <ActivityIndicator style={styles.loading} />;
  if (!profile || !via) return null;

  const done = async (r: { ok: true } | { cancelled: true } | { error: string }, failTitle: string) => {
    if ('error' in r) Alert.alert(failTitle, r.error);
    if ('ok' in r) {
      haptic.success();
      await load();
      onChange?.();
    }
  };
  const ask = (title: string, body: string, yes: string) =>
    // React Native's Alert does nothing on the web build: the browser's own confirm there.
    Platform.OS === 'web'
      ? Promise.resolve(typeof window !== 'undefined' && window.confirm(`${title}\n\n${body}`))
      : new Promise<boolean>((resolve) =>
          Alert.alert(title, body, [
            { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
            { text: yes, style: 'destructive', onPress: () => resolve(true) },
          ]),
        );
  const act = (key: string, run: () => Promise<void>) => async () => {
    if (busy) return;
    setBusy(key);
    try {
      await run();
    } finally {
      setBusy(null);
    }
  };

  const ways: Way[] = [];
  if (via === 'phone') {
    // A phone account: the number is its own way in; Google or Apple may have been added.
    if (profile.phone)
      ways.push({ key: 'phone', icon: 'phone', title: prettyPhone(profile.phone), body: 'Phone number, with an OTP', note: 'This phone is logged in with it. It is how this account opens, so it stays.' });
    if (profile.googleEmail) {
      const who = providerOf(profile.googleEmail);
      ways.push({
        key: 'google',
        icon: 'chat',
        title: profile.googleEmail,
        body: `${who}, added to this account`,
        note: 'Logs in to this same account too.',
        action: profile.googleLinkable
          ? {
              label: 'Remove',
              danger: true,
              run: async () => {
                if (!(await ask(`Remove ${who}?`, `You won't be able to log in with ${profile.googleEmail} any more. Your number stays, and you can add ${who} again later.`, 'Remove'))) return;
                await done(await removeGoogleFromPhone(profile.phone), 'Could not remove it');
              },
            }
          : undefined,
      });
    } else if (profile.googleLinkable) {
      ways.push({
        key: 'google',
        icon: 'chat',
        title: 'Google or Apple',
        body: 'Not added',
        note: 'Log in with it too.',
        action: {
          label: 'Add',
          run: async () => {
            const how = await pickAddWay('Add Google or Apple', ADD_WAY_BODY, 'Cancel');
            if (how) await done(await addGoogleToPhone(how, profile.phone), 'Could not add it');
          },
        },
      });
    }
    if (profile.email && profile.email !== profile.googleEmail) ways.push({ key: 'email', icon: 'chat', title: profile.email, body: 'Email on this account', note: 'For TapTurf emails. You do not log in with it.' });
  } else {
    // A Google or Apple account: that sign-in is its own way in; a number may have been added.
    const names = own.map((w) => (w === 'apple' ? 'Apple' : 'Google'));
    ways.push({
      key: 'google',
      icon: 'chat',
      title: profile.email ?? (names.includes('Apple') ? 'No email shared by Apple' : 'No email'),
      body: names.length ? names.join(' and ') : 'Google or Apple',
      note: 'This phone is logged in with it. It is how this account opens, so it stays.',
    });
    if (profile.phone) {
      const phone = profile.phone;
      ways.push({
        key: 'phone',
        icon: 'phone',
        title: prettyPhone(phone),
        body: 'Phone number, added to this account',
        note: 'Logs in to this same account too, with an OTP.',
        action: profile.phoneSettable
          ? {
              label: 'Remove',
              danger: true,
              run: async () => {
                if (!(await ask('Remove your number?', `You won't be able to log in with ${prettyPhone(phone)} any more. Your Google or Apple sign-in stays, and you can add a number again later.`, 'Remove'))) return;
                await done(await removeNumber(), 'Could not remove it');
              },
            }
          : undefined,
      });
    } else if (profile.phoneSettable) {
      ways.push({
        key: 'phone',
        icon: 'phone',
        title: 'Phone number',
        body: 'Not added',
        note: 'Log in with an OTP too.',
        action: {
          label: 'Add',
          run: async () => {
            if (await openPhoneSheet('add')) await done({ ok: true }, '');
          },
        },
      });
    }
  }

  return (
    <Card>
      <ThemedText type="smallBold">Ways to log in</ThemedText>
      {ways.map((w) => (
        <View key={w.key} style={[styles.row, { borderTopColor: theme.border }]}>
          <View style={[styles.icon, { backgroundColor: theme.backgroundSelected }]}>
            <Icon name={w.icon} size={18} color={theme.text} />
          </View>
          <View style={styles.flex}>
            <ThemedText type="smallBold" numberOfLines={1}>
              {w.title}
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {w.body}
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {w.note}
            </ThemedText>
          </View>
          {w.action ? (
            <Pressable
              onPress={() => void act(w.key, w.action!.run)()}
              disabled={!!busy}
              accessibilityRole="button"
              accessibilityLabel={`${w.action.label} ${w.title}`}
              hitSlop={8}
              style={({ pressed }) => [styles.action, { borderColor: w.action!.danger ? theme.danger : theme.border }, pressed && styles.pressed]}>
              {busy === w.key ? (
                <ActivityIndicator />
              ) : (
                <ThemedText type="smallBold" style={{ color: w.action.danger ? theme.danger : theme.text }}>
                  {w.action.label}
                </ThemedText>
              )}
            </Pressable>
          ) : null}
        </View>
      ))}
      <ThemedText type="small" themeColor="textSecondary">
        The way this account opens can&apos;t be removed, so you always keep a way in.
      </ThemedText>
    </Card>
  );
}

const styles = StyleSheet.create({
  loading: { marginVertical: Spacing.three },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingTop: Spacing.two, borderTopWidth: StyleSheet.hairlineWidth },
  icon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1, gap: 2 },
  action: { minHeight: 40, minWidth: 76, paddingHorizontal: Spacing.two, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.6 },
});
