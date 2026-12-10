import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Tabs } from 'expo-router';
import { Pressable, type ColorValue } from 'react-native';

import type { IconName } from '@/components/ui';
import { Colors } from '@/constants/theme';

function tabIcon(name: IconName) {
  return function TabIcon({ color, size }: { color: ColorValue; size: number }) {
    return <Ionicons name={name} color={typeof color === "string" ? color : undefined} size={size} />;
  };
}

/** Me sits behind the avatar in the top bar, as in the plan. */
function AvatarButton() {
  return (
    <Pressable
      onPress={() => router.push('/me')}
      hitSlop={10}
      style={{ marginHorizontal: 16 }}
      accessibilityRole="button"
      accessibilityLabel="Me">
      <Ionicons name="person-circle-outline" size={30} color={Colors.primary} />
    </Pressable>
  );
}

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: Colors.primary,
        tabBarInactiveTintColor: Colors.textSecondary,
        headerTitleStyle: { color: Colors.text, fontWeight: '700' },
        headerRight: () => <AvatarButton />,
      }}>
      <Tabs.Screen name="index" options={{ title: 'Tools', tabBarIcon: tabIcon('construct-outline') }} />
      <Tabs.Screen name="live" options={{ title: 'Live', tabBarIcon: tabIcon('radio-outline') }} />
      <Tabs.Screen name="games" options={{ title: 'Games', tabBarIcon: tabIcon('people-outline') }} />
      <Tabs.Screen name="turfs" options={{ title: 'Turfs', tabBarIcon: tabIcon('location-outline') }} />
    </Tabs>
  );
}
