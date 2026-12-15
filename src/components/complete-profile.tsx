import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icons';
import { openPhoneSheet } from '@/components/phone-sign-in';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { currentAuth } from '@/lib/auth';
import { fetchProfile } from '@/lib/me';
import { askedFor, missingOf, noteAsked, pickAddWay, type Missing } from '@/lib/profileAsks';
import { addGoogleToPhone } from '@/lib/accountLink';

/**
 * "Complete your profile" on Home: shown to an account that said "No thanks" to adding its phone number (or, once the
 * website has the app's add-Google route, its email). Each row does the thing; the cross hides the card for 7 days.
 */
const HIDE_MS = 7 * 24 * 3_600_000;

export function CompleteProfile() {
  const theme = useTheme();
  const [state, setState] = useState<{ uid: string; miss: Missing; phone: string | null } | null>(null);

  const load = useCallback(async () => {
    const auth = await currentAuth();
    if (!auth) return setState(null);
    const asked = await askedFor(auth.userId);
    if ((asked.hideUntil ?? 0) > Date.now()) return setState(null);
    const r = await fetchProfile();
    if (!r.ok) return;
    const miss = await missingOf(r.data);
    const show = { phone: miss.phone && asked.phone === 'later', email: miss.email && asked.email === 'later' };
    setState(show.phone || show.email ? { uid: auth.userId, miss: show, phone: r.data.phone } : null);
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  if (!state) return null;
  return (
    <View style={[styles.card, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
      <View style={styles.head}>
        <ThemedText accessibilityRole="header" style={styles.title}>
          Complete your profile
        </ThemedText>
        <Pressable
          onPress={() => {
            void noteAsked(state.uid, { hideUntil: Date.now() + HIDE_MS });
            setState(null);
          }}
          accessibilityRole="button"
          accessibilityLabel="Hide for a week"
          hitSlop={12}>
          <Icon name="close" size={18} color={theme.textSecondary} />
        </Pressable>
      </View>
      {state.miss.phone ? (
        <Pressable
          onPress={() =>
            void openPhoneSheet('add').then(async (ok) => {
              if (ok) {
                await noteAsked(state.uid, { phone: 'done' });
                void load();
              }
            })
          }
          accessibilityRole="button"
          style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
          <View style={[styles.icon, { backgroundColor: theme.backgroundSelected }]}>
            <Icon name="phone" size={18} color={theme.text} />
          </View>
          <View style={styles.flex}>
            <ThemedText type="smallBold">Add your phone number</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              Log in with an OTP too. Only you see it.
            </ThemedText>
          </View>
          <ThemedText themeColor="textSecondary">›</ThemedText>
        </Pressable>
      ) : null}
      {state.miss.email ? (
        <Pressable
          onPress={() =>
            void (async () => {
              const how = await pickAddWay('Add Google or Apple', 'Log in with it too, and get TapTurf emails about your games.', 'Cancel');
              if (!how) return;
              const r = await addGoogleToPhone(how, state.phone);
              if ('error' in r) Alert.alert('Could not add it', r.error);
              if ('ok' in r) {
                await noteAsked(state.uid, { email: 'done' });
                void load();
              }
            })()
          }
          accessibilityRole="button"
          style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
          <View style={[styles.icon, { backgroundColor: theme.backgroundSelected }]}>
            <Icon name="chat" size={18} color={theme.text} />
          </View>
          <View style={styles.flex}>
            <ThemedText type="smallBold">Add Google or Apple</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              Log in with it too, and get emails about your games.
            </ThemedText>
          </View>
          <ThemedText themeColor="textSecondary">›</ThemedText>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: Radius.card, borderWidth: 1, padding: Spacing.three, gap: Spacing.two },
  head: { flexDirection: 'row', alignItems: 'center' },
  title: { flex: 1, fontSize: 18, lineHeight: 24, fontWeight: 800 },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, minHeight: 52 },
  icon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.7 },
  flex: { flex: 1 },
});
