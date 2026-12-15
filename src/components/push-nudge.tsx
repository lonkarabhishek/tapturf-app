import { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icons';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { pushWanted, sayPush, turnPushOn } from '@/lib/push';

/**
 * One quiet line over Requests and alerts while this phone has notifications off: invitations, join requests and
 * answers reach a phone only with them on. Gone once they are on. Not on the web.
 */
export function PushNudge() {
  const theme = useTheme();
  const [off, setOff] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    if (Platform.OS !== 'web') void pushWanted().then((on) => live && setOff(!on));
    return () => {
      live = false;
    };
  }, []);
  if (!off) return null;
  const on = async () => {
    if (busy) return;
    setBusy(true);
    const r = await turnPushOn();
    setBusy(false);
    if (r === 'on') setOff(false);
    else sayPush(r);
  };
  return (
    <View style={[styles.box, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
      <Icon name="bell" size={20} color={theme.text} />
      <ThemedText type="small" style={styles.flex}>
        Notifications are off on this phone, so invites and requests only show here. Turn them on to hear right away.
      </ThemedText>
      <Pressable onPress={() => void on()} disabled={busy} accessibilityRole="button" hitSlop={6} style={({ pressed }) => [styles.btn, { backgroundColor: theme.primary }, (pressed || busy) && styles.pressed]}>
        <ThemedText style={styles.btnText}>{busy ? 'Turning on' : 'Turn on'}</ThemedText>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, borderWidth: 1, borderRadius: Radius.card, padding: Spacing.three },
  flex: { flex: 1 },
  btn: { borderRadius: 999, paddingHorizontal: 16, minHeight: 44, justifyContent: 'center' },
  btnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  pressed: { opacity: 0.7 },
});
