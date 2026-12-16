import { useEffect, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { Button } from '@/components/button';
import { Sheet } from '@/components/filter-bar';
import { Loading } from '@/components/notice';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { applyDelete, askDelete } from '@/lib/deleteItem';
import { haptic } from '@/lib/haptics';
import { forgetLiveOnPhone, ownedSecret } from '@/lib/liveSend';
import { forgetTournament, tournamentSecret } from '@/lib/tournamentHost';
import { deskSecret, forgetDesk } from '@/lib/auctionStore';
import { DELETE_TYPE_PROMPT, DELETE_WORD, deleteLines, deleteTitle, typedDelete, type DeleteAsk, type DeleteKind } from '@/shared/live/deleteItems';

/**
 * Delete a match, a tournament or an auction from TapTurf (the site owner, 16 Dec 2026: "confirm twice and thrice
 * with way like type Delete to confirm delete"). First the server says what goes (whose it is is decided there, so
 * someone else's item answers that only its scorer or organiser can), then Continue, then Delete typed before the
 * last button works. Nothing is deleted before that last tap.
 */
export function DeleteSheet({ kind, code, secret, open, onClose, onDeleted }: { kind: DeleteKind; code: string; secret: string | null; open: boolean; onClose: () => void; onDeleted: () => void }) {
  const theme = useTheme();
  const [ask, setAsk] = useState<DeleteAsk | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [step, setStep] = useState<'first' | 'type'>('first');
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    // Mounted fresh for each item (keyed by it), so there is nothing to reset here.
    let live = true;
    void askDelete(kind, code, secret).then((r) => {
      if (!live) return;
      if (r.ok) setAsk(r.ask);
      else setError(r.error);
    });
    return () => {
      live = false;
    };
  }, [open, kind, code, secret]);

  const go = async () => {
    if (!typedDelete(typed)) return;
    setBusy(true);
    setError(null);
    const r = await applyDelete(kind, code, secret, typed);
    setBusy(false);
    if (!r.ok) {
      setError(r.error);
      return;
    }
    haptic.heavy();
    onDeleted();
    onClose();
  };

  return (
    <Sheet title={deleteTitle(kind)} open={open} onClose={busy ? () => {} : onClose}>
      <View style={styles.body}>
        {!ask && !error ? <Loading /> : null}
        {ask
          ? deleteLines(ask).map((l) => (
              <ThemedText key={l} type="small">
                {l}
              </ThemedText>
            ))
          : null}
        {error ? <ThemedText style={{ color: theme.danger }}>{error}</ThemedText> : null}
        {ask && step === 'first' ? (
          <View style={styles.buttons}>
            <Button
              label="Continue"
              variant="danger"
              onPress={() => {
                haptic.bump();
                setStep('type');
              }}
            />
            <Button label="Cancel" variant="secondary" onPress={onClose} />
          </View>
        ) : null}
        {ask && step === 'type' ? (
          <View style={styles.buttons}>
            <ThemedText type="smallBold">{DELETE_TYPE_PROMPT}</ThemedText>
            <TextInput
              value={typed}
              onChangeText={setTyped}
              placeholder={DELETE_WORD}
              placeholderTextColor={theme.textSecondary}
              autoCapitalize="none"
              autoCorrect={false}
              autoFocus
              accessibilityLabel={DELETE_TYPE_PROMPT}
              style={[styles.input, { color: theme.text, borderColor: typedDelete(typed) ? theme.danger : theme.border, backgroundColor: theme.backgroundElement }]}
            />
            <Button label={busy ? 'Deleting...' : 'Delete for good'} variant="danger" disabled={!typedDelete(typed) || busy} loading={busy} onPress={() => void go()} />
            <Button label="Cancel" variant="secondary" onPress={onClose} disabled={busy} />
          </View>
        ) : null}
        {error && !ask ? <Button label="Close" variant="secondary" onPress={onClose} /> : null}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: Spacing.two, paddingBottom: Spacing.two },
  buttons: { gap: Spacing.two, marginTop: Spacing.two },
  input: { borderWidth: 1.5, borderRadius: Radius.card, paddingHorizontal: Spacing.three, minHeight: 50, fontSize: 17 },
});

/**
 * Delete from a list: finds this phone's own secret for the item (a tournament helper's is not the organiser's, so
 * it is not sent), opens the sheet, and once it is deleted forgets it on this phone and remembers it is gone so the
 * list drops it at once.
 */
export function useDeleteItem(onDeleted?: (kind: DeleteKind, code: string) => void) {
  const [target, setTarget] = useState<{ kind: DeleteKind; code: string; secret: string | null } | null>(null);
  const [gone, setGone] = useState<string[]>([]);
  const start = async (kind: DeleteKind, code: string) => {
    haptic.tap();
    const secret = kind === 'match' ? await ownedSecret(code) : kind === 'tournament' ? await tournamentSecret(code).then((e) => (e && !e.role ? e.secret : null)) : await deskSecret(code);
    setTarget({ kind, code, secret });
  };
  const done = async (kind: DeleteKind, code: string) => {
    setGone((g) => [...g, code]);
    if (kind === 'match') await forgetLiveOnPhone(code);
    if (kind === 'tournament') await forgetTournament(code);
    if (kind === 'auction') await forgetDesk(code);
    onDeleted?.(kind, code);
  };
  const sheet = target ? (
    <DeleteSheet key={`${target.kind}:${target.code}`} kind={target.kind} code={target.code} secret={target.secret} open onClose={() => setTarget(null)} onDeleted={() => void done(target.kind, target.code)} />
  ) : null;
  return { start: (kind: DeleteKind, code: string) => void start(kind, code), sheet, gone };
}
