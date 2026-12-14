import * as Clipboard from 'expo-clipboard';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useState } from 'react';
import { Linking, Platform, Pressable, StyleSheet, View } from 'react-native';

import { BUILD } from '@/build';
import { Button } from '@/components/button';
import { TextField } from '@/components/inputs';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/**
 * Help and feedback (audit P2, 14 Dec 2026): a short form in the app. TapTurf's website has no route that takes a
 * message yet, so Send opens the phone's email app with everything filled in, to info@tapturf.in, and the person sends
 * it there; with no email app it is copied instead and the screen says so. Nothing is sent or kept by the app itself.
 * The app details line (version, build, phone type) is optional and shown before sending; never a name, number or email.
 */
const TO = 'info@tapturf.in';
const TOPICS = [
  { value: 'bug', label: 'Something is not working' },
  { value: 'turf', label: "A turf's details are wrong" },
  { value: 'safety', label: 'A player or a game' },
  { value: 'idea', label: 'An idea' },
  { value: 'other', label: 'Something else' },
] as const;
type Topic = (typeof TOPICS)[number]['value'];
const MIN = 10;
const MAX = 1000;

export default function SupportScreen() {
  const theme = useTheme();
  const [topic, setTopic] = useState<Topic | null>(null);
  const [text, setText] = useState('');
  const [withDetails, setWithDetails] = useState(true);
  const [note, setNote] = useState<string | null>(null);

  const details = `App ${Constants.expoConfig?.version ?? ''} · ${BUILD} · ${Platform.OS} ${String(Platform.Version)}`;
  const label = TOPICS.find((t) => t.value === topic)?.label ?? '';
  const trimmed = text.trim();
  const ready = !!topic && trimmed.length >= MIN;

  const send = async () => {
    if (!ready) return;
    const subject = `TapTurf app: ${label}`;
    const body = `${trimmed}${withDetails ? `\n\n${details}` : ''}`;
    const url = `mailto:${TO}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    try {
      await Linking.openURL(url);
      setNote('Your email app is open with this filled in. Tap Send there to reach us.');
      return;
    } catch {
      /* no email app: copy it instead */
    }
    await Clipboard.setStringAsync(`To: ${TO}\nSubject: ${subject}\n\n${body}`).catch(() => {});
    setNote(`No email app opened, so your message is copied. Paste it in an email to ${TO}.`);
  };

  return (
    <Screen>
      <ThemedText themeColor="textSecondary">Tell us what happened. It goes to the TapTurf team by email, from your own email app.</ThemedText>

      <ThemedText type="smallBold" accessibilityRole="header">
        What is it about?
      </ThemedText>
      <View style={styles.topics}>
        {TOPICS.map((t) => {
          const on = topic === t.value;
          return (
            <Pressable
              key={t.value}
              onPress={() => setTopic(t.value)}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              style={[styles.topic, { borderColor: on ? theme.link : theme.border, backgroundColor: on ? theme.backgroundSelected : theme.backgroundElement }]}>
              <View style={[styles.radio, { borderColor: on ? theme.link : theme.textSecondary }]}>{on ? <View style={[styles.radioDot, { backgroundColor: theme.link }]} /> : null}</View>
              <ThemedText style={styles.flex}>{t.label}</ThemedText>
            </Pressable>
          );
        })}
      </View>
      {topic === 'safety' ? (
        <ThemedText type="small" themeColor="textSecondary">
          To report or block a player, open their profile, their request or the game and tap Report. If someone is in danger, call 112.
        </ThemedText>
      ) : null}

      <TextField
        label="Your message"
        multiline
        value={text}
        onChangeText={(v) => setText(v.slice(0, MAX))}
        placeholder="What happened, and where in the app?"
        hint={`${trimmed.length} of ${MAX}${trimmed.length > 0 && trimmed.length < MIN ? ` · at least ${MIN} characters` : ''}`}
      />

      <Pressable onPress={() => setWithDetails((v) => !v)} accessibilityRole="checkbox" accessibilityState={{ checked: withDetails }} style={styles.check}>
        <View style={[styles.box, { borderColor: theme.textSecondary, backgroundColor: withDetails ? theme.link : 'transparent' }]}>
          {withDetails ? <ThemedText style={[styles.tick, { color: theme.background }]}>✓</ThemedText> : null}
        </View>
        <View style={styles.flex}>
          <ThemedText>Add app details</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {details}
          </ThemedText>
        </View>
      </Pressable>

      <Button label="Write the email" onPress={() => void send()} disabled={!ready} />
      <ThemedText type="small" themeColor="textSecondary">
        Opens your email app, to {TO}. Nothing is sent until you send it there.
      </ThemedText>
      {note ? (
        <ThemedText accessibilityLiveRegion="polite" style={{ color: theme.link }}>
          {note}
        </ThemedText>
      ) : null}
      {note ? <Button label="Done" variant="secondary" onPress={() => router.back()} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  topics: { gap: Spacing.two },
  topic: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, borderWidth: 1, borderRadius: Radius.card, paddingHorizontal: Spacing.three, minHeight: 48 },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 10, height: 10, borderRadius: 5 },
  check: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.two, minHeight: 44 },
  box: { width: 22, height: 22, borderRadius: 6, borderWidth: 2, alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  tick: { fontSize: 14, lineHeight: 16, fontWeight: 800 },
  flex: { flex: 1 },
});
