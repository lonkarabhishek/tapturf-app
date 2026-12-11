import { Stack, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { TurfMap } from '@/components/turf-map';

/** The map opened on one turf (its page's "On the map"): the turf's card shows, with every turf around it. */
export default function MapScreen() {
  const p = useLocalSearchParams<{ lat?: string; lng?: string; k?: string }>();
  const insets = useSafeAreaInsets();
  const lat = Number(p.lat);
  const lng = Number(p.lng);
  const ok = Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
  return (
    <>
      <Stack.Screen options={{ title: 'Map' }} />
      <TurfMap center={null} focus={ok ? { lat, lng, k: typeof p.k === 'string' ? p.k.slice(0, 120) : null, zoom: 14.5 } : null} bottomInset={insets.bottom} />
    </>
  );
}
