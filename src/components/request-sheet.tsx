import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { Linking, Modal, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { Button } from '@/components/button';
import { askSignIn } from '@/components/live-panel';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useSession } from '@/lib/auth';
import { sendBooking } from '@/lib/bookings';
import { haptic } from '@/lib/haptics';
import type { SlotDay } from '@/shared/availability/slots';
import { countContactTap } from '@/lib/turfCounts';
import { hourChoices, limitText, NOTE_MAX, requestWhatsAppText, SHEET_COPY, whenText, type SheetOutcome } from '@/shared/booking/requests';

/**
 * Request this time (the website's RequestSheet): a free hour the owner
 * marked, how long (1 to 3 hours while they stay free), an optional note,
 * Send. The turf sees the player's name and verified number, confirms or
 * declines; nothing is paid online. Words: shared/booking/requests.ts.
 */
export function RequestSheet({
  turfId,
  turfName,
  whatsapp,
  day,
  booked,
  at,
  onClose,
}: {
  turfId: string;
  turfName: string;
  whatsapp: string | null;
  day: SlotDay;
  booked: ReadonlySet<string>;
  at: string;
  onClose: () => void;
}) {
  const theme = useTheme();
  const session = useSession();
  const choices = hourChoices(day, booked, at);
  const [hours, setHours] = useState(1);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [out, setOut] = useState<SheetOutcome | null>(null);
  const when = whenText(at, hours);

  const send = async () => {
    if (busy) return;
    setBusy(true);
    const r = await sendBooking({ turf_id: turfId, at, hours, note: note.trim() ? note.trim().slice(0, NOTE_MAX) : null });
    setOut(r);
    if (r === 'sent') haptic.success();
    setBusy(false);
  };

  const words: Partial<Record<SheetOutcome, string>> = {
    off: SHEET_COPY.off,
    own: SHEET_COPY.own,
    taken: SHEET_COPY.taken,
    sign_in: SHEET_COPY.signIn,
    failed: SHEET_COPY.failed,
  };

  return (
    <Modal transparent animationType="slide" visible onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close" />
      <View style={[styles.sheet, { backgroundColor: theme.background }]}>
        {out === 'sent' ? (
          <>
            <ThemedText type="subtitle">{SHEET_COPY.sent}</ThemedText>
            <ThemedText>{SHEET_COPY.atTurf(when, turfName)}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">{`${SHEET_COPY.sentLine} ${SHEET_COPY.payShort}`}</ThemedText>
            {whatsapp ? (
              <Button
                label={SHEET_COPY.tellWhatsApp}
                variant="secondary"
                onPress={() => {
                  countContactTap(turfId, 'whatsapp', 'request_sheet');
                  void Linking.openURL(`https://wa.me/${whatsapp.replace(/\D/g, '')}?text=${encodeURIComponent(requestWhatsAppText({ turfName, when }))}`).catch(() => {});
                }}
              />
            ) : null}
            <Button
              label={SHEET_COPY.seeRequests}
              variant="secondary"
              onPress={() => {
                onClose();
                router.push({ pathname: '/me', params: { tab: 'games' } });
              }}
            />
            <Button label={SHEET_COPY.done} onPress={onClose} />
          </>
        ) : out === 'no_phone' ? (
          <>
            <ThemedText type="subtitle">{SHEET_COPY.noPhoneTitle}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {`${SHEET_COPY.noPhoneBody} Adding a number is on tapturf.in for now.`}
            </ThemedText>
            <Button label={SHEET_COPY.addNumber} onPress={() => void WebBrowser.openBrowserAsync('https://www.tapturf.in/dashboard?tab=profile').catch(() => {})} />
            <Button label={SHEET_COPY.cancel} variant="secondary" onPress={onClose} />
          </>
        ) : (
          <>
            <ThemedText type="subtitle">{SHEET_COPY.title}</ThemedText>
            <ThemedText>{SHEET_COPY.atTurf(when, turfName)}</ThemedText>
            {choices.length > 1 ? (
              <>
                <ThemedText type="smallBold">{SHEET_COPY.howLong}</ThemedText>
                <View style={styles.row}>
                  {choices.map((c) => {
                    const on = c.hours === hours;
                    return (
                      <Pressable
                        key={c.hours}
                        onPress={() => setHours(c.hours)}
                        accessibilityRole="radio"
                        accessibilityState={{ selected: on }}
                        style={[styles.choice, { borderColor: on ? theme.primary : theme.border, backgroundColor: on ? theme.primary : theme.backgroundElement }]}>
                        <ThemedText type="smallBold" style={{ color: on ? '#fff' : theme.text }}>
                          {SHEET_COPY.hours(c.hours)}
                        </ThemedText>
                        <ThemedText type="small" style={{ color: on ? '#fff' : theme.textSecondary }}>
                          {SHEET_COPY.until(c.until)}
                        </ThemedText>
                      </Pressable>
                    );
                  })}
                </View>
              </>
            ) : null}
            <TextInput
              value={note}
              onChangeText={setNote}
              placeholder={SHEET_COPY.notePlaceholder}
              placeholderTextColor={theme.textSecondary}
              maxLength={NOTE_MAX}
              accessibilityLabel={SHEET_COPY.noteLabel}
              style={[styles.input, { color: theme.text, borderColor: theme.border, backgroundColor: theme.backgroundElement }]}
            />
            <ThemedText type="small" themeColor="textSecondary">{`${SHEET_COPY.seesYou} ${SHEET_COPY.pay} ${SHEET_COPY.confirms}`}</ThemedText>
            {out && out.startsWith('limit_') ? (
              <ThemedText type="small" style={{ color: theme.danger }}>
                {limitText(out as Extract<SheetOutcome, `limit_${string}`>, at)}
              </ThemedText>
            ) : out && words[out] ? (
              <ThemedText type="small" style={{ color: theme.danger }}>
                {words[out]}
              </ThemedText>
            ) : null}
            {session ? (
              <Button label={busy ? SHEET_COPY.sending : SHEET_COPY.send} onPress={() => void send()} loading={busy} disabled={out === 'taken' || out === 'off' || out === 'own'} />
            ) : (
              <>
                <ThemedText type="small">{SHEET_COPY.signedOut}</ThemedText>
                <Button label="Continue with Google" onPress={() => void askSignIn()} />
              </>
            )}
            <Button label={SHEET_COPY.cancel} variant="secondary" onPress={onClose} />
          </>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)' },
  sheet: { borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: Spacing.four, paddingBottom: Spacing.five, gap: Spacing.three },
  row: { flexDirection: 'row', gap: Spacing.two },
  choice: { flex: 1, borderWidth: 1, borderRadius: Radius.card, paddingVertical: 10, alignItems: 'center' },
  input: { borderWidth: 1, borderRadius: Radius.card, paddingHorizontal: 14, minHeight: 48, fontSize: 15 },
});
