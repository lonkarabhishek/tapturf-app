import { HeaderHeightContext } from 'expo-router/build/react-navigation/elements/Header/HeaderHeightContext';
import { use, useRef, useState, type ComponentRef } from 'react';
import type { View } from 'react-native';

/**
 * For a view at the top of a pushed screen that is not a scroll view. iOS draws the native header over the screen,
 * so such a view starts behind the notch; a scroll view moves its content down by itself, a plain view does not.
 * Spread `props` on the view and add `top` as its marginTop: it measures where the view landed and moves it down by
 * however much the header covers (0 on Android and the web, where the screen starts under the header).
 */
export function useBelowHeader() {
  const headerHeight = use(HeaderHeightContext) ?? 0;
  const ref = useRef<ComponentRef<typeof View>>(null);
  const [top, setTop] = useState(0);
  return {
    top,
    props: {
      ref,
      onLayout: () => ref.current?.measureInWindow((_x: number, y: number) => setTop((t) => Math.max(t, Math.round(headerHeight - y)))),
    },
  };
}
