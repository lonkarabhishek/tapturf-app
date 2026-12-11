import { Stack, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { TurfMap } from '@/components/turf-map';
import { useBelowHeader } from '@/hooks/use-below-header';

/** The map opened on one turf (its page's "On the map"): the turf's card shows, with every turf around it. */
export default function MapScreen() {
  const p = useLocalSearchParams<{ lat?: string; lng?: string; k?: string }>();
  const insets = useSafeAreaInsets();
  const below = useBelowHeader();
  const lat = Number(p.lat);
  const lng = Number(p.lng);
  const ok = Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
  return (
    <>
      <Stack.Screen options={{ title: 'Map' }} />
      {/* The map's chips sit at its top: below the header on iOS, where the header is drawn over the screen. */}
      <View {...below.props} style={{ flex: 1, marginTop: below.top }}>
        <TurfMap center={null} focus={ok ? { lat, lng, k: typeof p.k === 'string' ? p.k.slice(0, 120) : null, zoom: 14.5 } : null} bottomInset={insets.bottom} />
      </View>
    </>
  );
}
