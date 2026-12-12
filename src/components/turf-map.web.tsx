import * as WebBrowser from 'expo-web-browser';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';

/** The web build has no native map: it points to the website's map, which is the same data. */

export type MapFocus = { lat: number; lng: number; k?: string | null; zoom?: number };

type Props = {
  center: { lat: number; lng: number } | null;
  focus?: MapFocus | null;
  sport?: string | null;
  search?: string;
  cap?: number | null;
  bottomInset?: number;
  /** Only these turfs (keys), when given: the search screen's results. */
  keys?: Set<string> | null;
  /** Room for a header floating over the map's top. */
  topInset?: number;
};

export function TurfMap({ focus }: Props) {
  const url = focus?.k ? `https://www.tapturf.in/turf/${encodeURIComponent(focus.k)}` : 'https://www.tapturf.in/map';
  return (
    <View style={styles.box}>
      <ThemedText type="smallBold" style={styles.center}>
        The map is in the TapTurf app on your phone
      </ThemedText>
      <ThemedText type="small" themeColor="textSecondary" style={styles.center}>
        In a browser, the same map is on tapturf.in.
      </ThemedText>
      <Button label="Open the map on tapturf.in" onPress={() => void WebBrowser.openBrowserAsync(url)} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.two, padding: Spacing.four },
  center: { textAlign: 'center' },
});
