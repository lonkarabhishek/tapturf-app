import { Linking, Pressable, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';

const TO = 'info@tapturf.in';

/**
 * "Report this" on pages that show what other people typed or uploaded: a live score, a tournament, an auction
 * (App Review 1.2: a way to flag objectionable content). It opens an email to TapTurf's team with the page's link
 * filled in; the terms say every report is looked at within 24 hours.
 */
export function ReportLink({ what, url }: { what: 'live score' | 'tournament' | 'auction'; url: string }) {
  const open = () => {
    const subject = `Report a ${what}`;
    const body = `I want to report this ${what}: ${url}\n\nWhat is wrong (a name, a photo, something offensive):\n`;
    void Linking.openURL(`mailto:${TO}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`).catch(() => {});
  };
  return (
    <Pressable onPress={open} accessibilityRole="link" accessibilityLabel={`Report this ${what} to TapTurf`} hitSlop={8} style={styles.wrap}>
      <ThemedText type="small" themeColor="textSecondary" style={styles.text}>
        {`Report this ${what}`}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { alignSelf: 'center', paddingVertical: 12 },
  text: { textDecorationLine: 'underline' },
});
