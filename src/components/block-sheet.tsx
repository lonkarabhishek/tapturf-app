import { useState } from 'react';
import { Alert, Platform, Pressable, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Sheet } from '@/components/filter-bar';
import { SwitchRow, TextField } from '@/components/inputs';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { haptic } from '@/lib/haptics';
import { BLOCK_COPY, REASONS, report, setBlock, type ReportReason, type Who } from '@/lib/blocks';

/**
 * Block or report one player (lib/blocks.ts): opened from a profile, a join
 * request or a game's host. Blocking asks once; a report picks a reason,
 * may add a note, and blocks too unless switched off.
 */
export function BlockSheet({ who, name, context, open, onClose, onBlocked }: { who: Who; name: string; context: 'profile' | 'request' | 'game'; open: boolean; onClose: () => void; onBlocked?: () => void }) {
  const theme = useTheme();
  const [mode, setMode] = useState<'menu' | 'report'>('menu');
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [note, setNote] = useState('');
  const [alsoBlock, setAlsoBlock] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const close = () => {
    setMode('menu');
    setReason(null);
    setNote('');
    setError(null);
    onClose();
  };

  const confirm = (title: string, body: string, yes: string): Promise<boolean> =>
    Platform.OS === 'web'
      ? Promise.resolve(!!globalThis.confirm?.(`${title}\n${body}`))
      : new Promise((done) =>
          Alert.alert(title, body, [
            { text: 'Cancel', style: 'cancel', onPress: () => done(false) },
            { text: yes, style: 'destructive', onPress: () => done(true) },
          ]),
        );

  const doBlock = async () => {
    if (!(await confirm(`Block ${name}?`, BLOCK_COPY.what, 'Block'))) return;
    setBusy(true);
    setError(null);
    const r = await setBlock(who, true);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    haptic.tap();
    close();
    onBlocked?.();
    Alert.alert(`${name} is blocked`, 'You can unblock them in Settings, Blocked players.');
  };

  const send = async () => {
    if (!reason) return;
    setBusy(true);
    setError(null);
    const r = await report(who, reason, note, context, alsoBlock);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    haptic.tap();
    close();
    if (alsoBlock) onBlocked?.();
    Alert.alert('Report sent', BLOCK_COPY.reported);
  };

  return (
    <Sheet title={mode === 'menu' ? name : `Report ${name}`} open={open} onClose={close}>
      {mode === 'menu' ? (
        <View style={styles.gap}>
          <ThemedText type="small" themeColor="textSecondary">
            {BLOCK_COPY.what}
          </ThemedText>
          <Button label={`Block ${name}`} variant="danger" onPress={() => void doBlock()} loading={busy} disabled={busy} />
          <Button label="Report to TapTurf" variant="secondary" onPress={() => setMode('report')} disabled={busy} />
        </View>
      ) : (
        <View style={styles.gap}>
          <ThemedText type="smallBold">What happened?</ThemedText>
          {REASONS.map((r) => (
            <Pressable
              key={r.value}
              onPress={() => setReason(r.value)}
              accessibilityRole="radio"
              accessibilityState={{ checked: reason === r.value }}
              style={[styles.reason, { borderColor: reason === r.value ? theme.primary : theme.border, backgroundColor: reason === r.value ? theme.backgroundSelected : 'transparent' }]}>
              <ThemedText type={reason === r.value ? 'smallBold' : 'small'}>{r.label}</ThemedText>
            </Pressable>
          ))}
          <TextField label="Anything to add? (optional)" value={note} onChangeText={setNote} maxLength={300} multiline placeholder="What they did, and where" />
          <SwitchRow label={`Also block ${name}`} value={alsoBlock} onChange={setAlsoBlock} />
          <Button label="Send report" onPress={() => void send()} disabled={!reason || busy} loading={busy} />
        </View>
      )}
      {error ? (
        <ThemedText type="small" style={{ color: theme.danger }} accessibilityRole="alert">
          {error}
        </ThemedText>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  gap: { gap: Spacing.three },
  reason: { borderWidth: 1.5, borderRadius: 14, paddingHorizontal: Spacing.three, paddingVertical: 12, minHeight: 48, justifyContent: 'center' },
});
