import { useSyncExternalStore } from 'react';
import { Appearance, Platform } from 'react-native';

import { readKey, writeKey } from '@/lib/store';

/**
 * The app's theme, chosen in Settings and kept on this phone: Light (the default), Dark, or System (follows the
 * phone). On iOS and Android the choice also goes to Appearance.setColorScheme, so the phone's own parts of the
 * app (tab bar, alert boxes, pickers) follow it too. Someone who picked Dark or System sees Light for a moment at
 * launch while the choice is read.
 */
export type ThemePref = 'light' | 'dark' | 'system';

const KEY = 'tapturf_app_theme_v1';
let pref: ThemePref = 'light';
const subs = new Set<() => void>();

function apply() {
  if (Platform.OS !== 'web') {
    try {
      Appearance.setColorScheme(pref === 'system' ? 'auto' : pref);
    } catch {
      // An older native side without overrides: the app's own colours still follow the choice.
    }
  }
  subs.forEach((f) => f());
}

apply();
void readKey(KEY).then((v) => {
  if ((v === 'dark' || v === 'system') && v !== pref) {
    pref = v;
    apply();
  }
});

export function setThemePref(p: ThemePref) {
  if (p === pref) return;
  pref = p;
  apply();
  void writeKey(KEY, p);
}

export function useThemePref(): ThemePref {
  return useSyncExternalStore(
    (cb) => {
      subs.add(cb);
      return () => subs.delete(cb);
    },
    () => pref,
    () => 'light',
  );
}
