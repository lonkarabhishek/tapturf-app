import { useColorScheme as usePhoneScheme } from 'react-native';

import { useThemePref } from '@/lib/themePref';

/** Light or dark as the app shows it: the theme picked in Settings, or the phone's when that is System. */
export function useColorScheme() {
  const phone = usePhoneScheme();
  const pref = useThemePref();
  return pref === 'system' ? phone : pref;
}
