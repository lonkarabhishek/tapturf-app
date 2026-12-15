import { useEffect, useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { Text } from '@/components/app-text';

import { Button } from '@/components/button';
import { askSignIn } from '@/components/live-panel';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useSession } from '@/lib/auth';
import { haptic } from '@/lib/haptics';
import { myReview, removeReview, saveReview, type Mine } from '@/lib/reviews';

/**
 * Write a review (the website's game report, its main questions): stars,
 * the sport, when you played, would you play again, and a few words. Your
 * own review can be changed or removed. The website's rules apply on save:
 * no phone numbers or links in the words, one review a turf, a few a day.
 */

const WHEN = [
  { id: 'morning', label: 'Morning' },
  { id: 'afternoon', label: 'Afternoon' },
  { id: 'evening', label: 'Evening' },
  { id: 'night', label: 'Night' },
];
const AGAIN: { id: -1 | 0 | 1; label: string }[] = [
  { id: 1, label: 'Yes' },
  { id: 0, label: 'Maybe' },
  { id: -1, label: 'No' },
];
const MAX = 500;

export function ReviewSheet({ turfId, turfName, sports, onClose, onSaved }: { turfId: string; turfName: string; sports: string[]; onClose: () => void; onSaved: () => void }) {
  const theme = useTheme();
  const session = useSession();
  const [mine, setMine] = useState<Mine | null | undefined>(undefined);
  const [rating, setRating] = useState(0);
  const [sport, setSport] = useState<string | null>(sports.length === 1 ? sports[0] : null);
  const [when, setWhen] = useState<string | null>(null);
  const [again, setAgain] = useState<-1 | 0 | 1 | null>(null);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!session) return;
    let live = true;
    void myReview(turfId).then((m) => {
      if (!live) return;
      setMine(m);
      const r = m?.mine;
      if (r) {
        setRating(r.rating);
        setSport(r.sport);
        setWhen(r.played_when);
        setAgain(r.play_again);
        setComment(r.comment ?? '');
      }
    });
    return () => {
      live = false;
    };
  }, [session, turfId]);

  const save = async () => {
    if (!rating || busy) return;
    setBusy(true);
    setError(null);
    const why = await saveReview({ turf_id: turfId, rating, sport, played_when: when, play_again: again, comment: comment.trim() || null, base: mine?.mine?.id ?? null });
    setBusy(false);
    if (why) return setError(why);
    haptic.success();
    onSaved();
    onClose();
  };

  const remove = () =>
    Alert.alert('Remove your review?', 'It comes off this turf’s page.', [
      { text: 'Keep it', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          if (await removeReview(turfId)) {
            onSaved();
            onClose();
          } else setError("Couldn't remove it just now. Try again.");
        },
      },
    ]);

  const chip = (label: string, on: boolean, press: () => void) => (
    <Pressable
      key={label}
      onPress={press}
      accessibilityRole="radio"
      accessibilityState={{ selected: on }}
      style={[styles.chip, { borderColor: on ? theme.primary : theme.border, backgroundColor: on ? theme.primary : theme.backgroundElement }]}>
      <ThemedText type="small" style={{ color: on ? '#fff' : theme.text, fontWeight: '700' }}>
        {label}
      </ThemedText>
    </Pressable>
  );

  return (
    <Modal transparent animationType="slide" visible onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close" />
      <View style={[styles.sheet, { backgroundColor: theme.background }]}>
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          <ThemedText type="subtitle">{mine?.mine ? 'Your review' : `Review ${turfName}`}</ThemedText>
          {!session ? (
            <>
              <ThemedText type="small" themeColor="textSecondary">
                Sign in to review this turf. Your name shows with your review.
              </ThemedText>
              <Button label="Sign in" onPress={() => void askSignIn()} />
            </>
          ) : mine === undefined ? (
            <ThemedText type="small">Loading...</ThemedText>
          ) : mine?.blocked ? (
            <ThemedText>{"You run this turf, so you can't review it."}</ThemedText>
          ) : (
            <>
              <ThemedText type="smallBold">How was it?</ThemedText>
              <View style={styles.stars}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <Pressable key={n} onPress={() => setRating(n)} accessibilityRole="button" accessibilityLabel={`${n} ${n === 1 ? 'star' : 'stars'}`} hitSlop={4}>
                    <Text style={[styles.star, { color: n <= rating ? '#F5B700' : theme.border }]}>★</Text>
                  </Pressable>
                ))}
              </View>
              {sports.length > 1 ? (
                <>
                  <ThemedText type="smallBold">What did you play?</ThemedText>
                  <View style={styles.chips}>{sports.map((s) => chip(s, sport === s, () => setSport(sport === s ? null : s)))}</View>
                </>
              ) : null}
              <ThemedText type="smallBold">When did you play?</ThemedText>
              <View style={styles.chips}>{WHEN.map((w) => chip(w.label, when === w.id, () => setWhen(when === w.id ? null : w.id)))}</View>
              <ThemedText type="smallBold">Would you play here again?</ThemedText>
              <View style={styles.chips}>{AGAIN.map((a) => chip(a.label, again === a.id, () => setAgain(again === a.id ? null : a.id)))}</View>
              <TextInput
                value={comment}
                onChangeText={setComment}
                placeholder="A tip for other players (optional)"
                placeholderTextColor={theme.textSecondary}
                maxLength={MAX}
                multiline
                accessibilityLabel="A tip for other players"
                style={[styles.input, { color: theme.text, borderColor: theme.border, backgroundColor: theme.backgroundElement }]}
              />
              <ThemedText type="small" themeColor="textSecondary">
                Your name shows with your review. No phone numbers or links.
              </ThemedText>
              {error ? (
                <ThemedText type="small" style={{ color: theme.danger }}>
                  {error}
                </ThemedText>
              ) : null}
              <Button label={busy ? 'Saving' : mine?.mine ? 'Save changes' : 'Post review'} onPress={() => void save()} disabled={!rating} loading={busy} />
              {mine?.mine ? <Button label="Remove my review" variant="danger" onPress={remove} /> : null}
            </>
          )}
          <Button label="Cancel" variant="secondary" onPress={onClose} />
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)' },
  sheet: { borderTopLeftRadius: 28, borderTopRightRadius: 28, maxHeight: '90%' },
  body: { padding: Spacing.four, paddingBottom: Spacing.five, gap: Spacing.three },
  stars: { flexDirection: 'row', gap: 6 },
  star: { fontSize: 38 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  chip: { borderWidth: 1, borderRadius: Radius.pill, paddingHorizontal: 14, minHeight: 40, justifyContent: 'center' },
  input: { borderWidth: 1, borderRadius: Radius.card, padding: 12, minHeight: 90, fontSize: 15, textAlignVertical: 'top' },
});
