import { useSyncExternalStore } from 'react';
import { Appearance } from 'react-native';

import { useThemePref } from '@/lib/themePref';

function subscribe(onStoreChange: () => void) {
  const subscription = Appearance.addChangeListener(onStoreChange);
  return () => subscription.remove();
}

/** Light or dark as the app shows it: the theme picked in Settings, or the browser's when that is System. */
export function useColorScheme() {
  // Match the server's fallback during hydration before reading the browser's color scheme.
  const browser = useSyncExternalStore(subscribe, Appearance.getColorScheme, () => 'light');
  const pref = useThemePref();
  return pref === 'system' ? browser : pref;
}
