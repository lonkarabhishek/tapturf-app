import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

import { Fonts } from '@/constants/theme';
import { readKey, writeKey } from '@/lib/store';

/**
 * Text size and font, chosen in Settings and kept on this phone (the site owner, 15 Dec 2026: "Can we give a setting
 * for font size and font type? Not many 3-4 options"). Every piece of text in the app goes through
 * src/components/app-text.tsx, which reads this. The phone's own text size (accessibility) still applies on top.
 * The fonts are the phone's own families: nothing is downloaded. Rounded is the iPhone's; Android has no rounded
 * system font, so it is not offered there.
 */
export type FontSize = 'small' | 'standard' | 'large' | 'xlarge';
export type FontFace = 'standard' | 'rounded' | 'serif' | 'mono';
export type FontPref = { size: FontSize; face: FontFace };

export const SIZE_SCALE: Record<FontSize, number> = { small: 0.9, standard: 1, large: 1.1, xlarge: 1.25 };
export const SIZE_LABEL: Record<FontSize, string> = { small: 'Small', standard: 'Standard', large: 'Large', xlarge: 'Largest' };
export const FACE_LABEL: Record<FontFace, string> = { standard: 'Standard', rounded: 'Rounded', serif: 'Serif', mono: 'Mono' };

/** The fonts offered on this phone. */
export const FACES: FontFace[] = Platform.OS === 'ios' ? ['standard', 'rounded', 'serif', 'mono'] : ['standard', 'serif', 'mono'];
export const SIZES: FontSize[] = ['small', 'standard', 'large', 'xlarge'];

/** The family for a face, or undefined for the app's usual one. */
export function familyOf(face: FontFace): string | undefined {
  if (face === 'standard' || !Fonts) return undefined;
  return face === 'rounded' ? Fonts.rounded : face === 'serif' ? Fonts.serif : Fonts.mono;
}

/** How much a size grows: big display text (28 pt and up: scores, titles) grows half as much, so boards keep their shape. */
export function scaled(size: number, scale: number): number {
  const k = size >= 28 ? 1 + (scale - 1) / 2 : scale;
  return Math.round(size * k * 10) / 10;
}

const KEY = 'tapturf_app_font_v1';
let pref: FontPref = { size: 'standard', face: 'standard' };
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

void readKey(KEY).then((v) => {
  try {
    const o = JSON.parse(v || 'null') as Partial<FontPref> | null;
    const size = o?.size && SIZES.includes(o.size) ? o.size : 'standard';
    const face = o?.face && FACES.includes(o.face) ? o.face : 'standard';
    if (size !== pref.size || face !== pref.face) {
      pref = { size, face };
      emit();
    }
  } catch {
    /* the usual text */
  }
});

export function setFontPref(p: Partial<FontPref>) {
  const next = { ...pref, ...p };
  if (next.size === pref.size && next.face === pref.face) return;
  pref = next;
  emit();
  void writeKey(KEY, JSON.stringify(pref));
}

export function useFontPref(): FontPref {
  return useSyncExternalStore(
    (cb) => {
      subs.add(cb);
      return () => subs.delete(cb);
    },
    () => pref,
    () => pref,
  );
}
