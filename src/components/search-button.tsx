import { router } from 'expo-router';
import { Pressable, StyleSheet } from 'react-native';

import { Icon } from '@/components/icons';
import { useTheme } from '@/hooks/use-theme';

/** The search icon in a tab's top right corner (his ask, 15 Dec 2026): opens the one search over people, turfs, games, auctions and tools. */
export function SearchButton() {
  const theme = useTheme();
  return (
    <Pressable
      onPress={() => router.push('/search')}
      accessibilityRole="button"
      accessibilityLabel="Search TapTurf"
      hitSlop={6}
      style={({ pressed }) => [styles.btn, { backgroundColor: theme.backgroundElement, borderColor: theme.border }, pressed && styles.pressed]}>
      <Icon name="search" size={20} color={theme.text} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.7 },
});
