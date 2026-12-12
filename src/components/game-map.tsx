import { Pressable, StyleSheet, View } from 'react-native';
import MapView, { Marker } from 'react-native-maps';

import { Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/**
 * A small still map with the turf's pin (Apple Maps on iPhone, Google Maps
 * on Android). It does not pan or zoom; tapping it opens directions.
 */
export function GameMap({ lat, lng, onPress }: { lat: number; lng: number; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel="Map. Opens directions" style={[styles.wrap, { borderColor: theme.border }]}>
      <View pointerEvents="none" style={styles.fill}>
        <MapView
          style={styles.fill}
          initialRegion={{ latitude: lat, longitude: lng, latitudeDelta: 0.012, longitudeDelta: 0.012 }}
          scrollEnabled={false}
          zoomEnabled={false}
          rotateEnabled={false}
          pitchEnabled={false}
          toolbarEnabled={false}
          liteMode>
          <Marker coordinate={{ latitude: lat, longitude: lng }} pinColor={theme.primary} />
        </MapView>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { height: 150, borderRadius: Radius.card, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth },
  fill: { flex: 1 },
});
