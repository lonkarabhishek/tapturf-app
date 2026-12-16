import { Linking, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';

const TO = 'info@tapturf.in';

/**
 * "Report this" on pages that show what other people typed or uploaded: a live score, a tournament, an auction
 * (App Review 1.2: a way to flag objectionable content). It opens an email to TapTurf's team with the page's link
 * filled in; the terms say every report is looked at within 24 hours.
 */
export function ReportLink({ what, url }: { what: 'live score' | 'tournament' | 'auction'; url: string }) {
  // A person named on someone else's scorecard asks to have their name taken off (the site owner, 16 Dec 2026, agreed:
  // a self-serve "remove my name" request). The email says which scorecard; the team takes the name off.
  const removeName = () => {
    const subject = 'Remove my name from a scorecard';
    const body = `Please take my name off this scorecard: ${url}\n\nThe name as it shows on the scorecard:\n`;
    void Linking.openURL(`mailto:${TO}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`).catch(() => {});
  };
  const open = () => {
    const subject = `Report a ${what}`;
    const body = `I want to report this ${what}: ${url}\n\nWhat is wrong (a name, a photo, something offensive):\n`;
    void Linking.openURL(`mailto:${TO}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`).catch(() => {});
  };
  return (
    <View style={styles.row}>
      <Pressable onPress={open} accessibilityRole="link" accessibilityLabel={`Report this ${what} to TapTurf`} hitSlop={8} style={styles.wrap}>
        <ThemedText type="small" themeColor="textSecondary" style={styles.text}>
          {`Report this ${what}`}
        </ThemedText>
      </Pressable>
      {what === 'live score' ? (
        <Pressable onPress={removeName} accessibilityRole="link" accessibilityLabel="Ask TapTurf to remove your name from this scorecard" hitSlop={8} style={styles.wrap}>
          <ThemedText type="small" themeColor="textSecondary" style={styles.text}>
            Remove my name
          </ThemedText>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'center', gap: 24 },
  wrap: { paddingVertical: 12 },
  text: { textDecorationLine: 'underline' },
});
