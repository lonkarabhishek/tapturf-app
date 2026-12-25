import * as WebBrowser from 'expo-web-browser';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/app-text';
import { Icon } from '@/components/icons';
import { haptic } from '@/lib/haptics';

/**
 * "Open on tapturf.in": this turf's page on the website, in a browser (the site owner, 25 Dec 2026: "Can we not open
 * turf pages in the app please?", then "in the app give a link of that turf and make it open on the browser"; the app
 * keeps its own turf page, his pick).
 *
 * Opened with WebBrowser (the phone's Safari or Chrome over the app), never Linking.openURL: a link opened in that view
 * is never handed to an app, so the page stays in the browser even on a phone that still holds the older copy of
 * Apple's file, which claimed /turf/ for this app. Linking.openURL would hand that phone's link back to this app.
 */
export function TurfWebLink({ url }: { url: string }) {
  const open = () => {
    haptic.select();
    void WebBrowser.openBrowserAsync(url).catch(() => {});
  };
  return (
    <Pressable onPress={open} accessibilityRole="link" accessibilityLabel="Open on tapturf.in. This turf's page on the website, in your browser." style={({ pressed }) => [styles.row, pressed && { opacity: 0.85 }]}>
      <View style={styles.icon}>
        <Icon name="external" size={16} color="#1F1538" />
      </View>
      <View style={styles.flex}>
        <Text style={styles.title}>Open on tapturf.in</Text>
        <Text style={styles.sub}>{"This turf's page on the website, in your browser."}</Text>
      </View>
      <Text style={styles.chev}>›</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // The highlights link's look (src/components/highlights-link.tsx): its own colours, so it reads in light and dark mode alike.
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 12, minHeight: 56, borderWidth: 1, borderColor: '#B5A2DC', backgroundColor: '#EFEAF8' },
  icon: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#B5A2DC', alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1, minWidth: 0 },
  title: { color: '#1F1538', fontSize: 15, fontWeight: '800' },
  sub: { color: '#3A2D5C', fontSize: 12, fontWeight: '600', marginTop: 1 },
  chev: { color: '#1F1538', fontSize: 22, fontWeight: '700' },
});
