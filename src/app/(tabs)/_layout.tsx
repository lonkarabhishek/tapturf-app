import { NativeTabs } from 'expo-router/native-tabs';
import { useState } from 'react';
import { Platform } from 'react-native';

import { useColorScheme } from '@/hooks/use-color-scheme';

import { TAB_PHOTO_PT, TabPhotoMaker, useMePhotoUrl, type TabPhoto } from '@/components/me-tab-photo';

import { Colors } from '@/constants/theme';
import { useMode } from '@/lib/owner';
import { useAbroad } from '@/lib/regionTest';
import { useUnreadCount } from '@/lib/unread';

/**
 * Play: Home, Games, Tools, Turfs, Me (docs/roadmap.md, decided 11 Dec 2026). The calendar opens from Home and Me.
 * Manage (an approved turf owner who picked Manage on Home): Home, Calendar (the turf's hours, Booked or Free), Requests, Turfs (theirs), Me.
 * A hidden tab is left out of the bar, so a player never sees the owner tabs.
 * Outside India (the phone's time zone, lib/region.ts) a player's Turfs tab gives its place to Score (the site owner,
 * 28 Dec 2026: "hide Turf Tab if person is outside of India ... instead show our boost Padel scoring").
 */
export default function TabsLayout() {
  const dark = useColorScheme() === 'dark';
  const c = Colors[dark ? 'dark' : 'light'];
  // Dark: the active tab is cream on a faint neutral highlight, not a green glow (review, 12 Dec 2026). iPhone draws its own glass; this sets its colour.
  const active = dark ? c.text : c.primary;
  // The Me tab shows your photo once it is drawn (components/me-tab-photo.tsx); until then, and signed out, the person icon.
  const url = useMePhotoUrl();
  const unread = useUnreadCount();
  const manage = useMode().mode === 'manage';
  // Read once for the bar: an unsure zone keeps Turfs (lib/region.ts).
  // Outside India by the phone's time zone; on the site owner's phone, his test switch in Settings can override it.
  const abroad = useAbroad();
  const [photo, setPhoto] = useState<TabPhoto | null>(null);
  const img = (uri: string) => ({
    uri,
    width: TAB_PHOTO_PT,
    height: TAB_PHOTO_PT,
    scale: 3,
  });
  return (
    <>
      {/* iPhone (iOS 26+): the bar always stays full size (the site owner, 14 Dec 2026: "no need to hide it").
          Android: slightly smaller labels (12 to 11), always shown. */}
      <NativeTabs
        backgroundColor={c.background}
        indicatorColor={dark ? 'rgba(239,232,218,0.10)' : c.backgroundSelected}
        tintColor={active}
        minimizeBehavior="never"
        // Android hides the names of all but the picked tab when there are more than three: always show them (his
        // report, 15 Dec 2026: "on Android ... They dont show names only symbols").
        labelVisibilityMode="labeled"
        labelStyle={Platform.OS === 'android' ? { default: { fontSize: 11 }, selected: { color: active, fontSize: 11 } } : { selected: { color: active } }}>
        <NativeTabs.Trigger name="index">
          <NativeTabs.Trigger.Label>Home</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf="house" md="home" />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="games" hidden={manage}>
          <NativeTabs.Trigger.Label>Games</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf="person.3" md="groups" />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="tools" hidden={manage}>
          <NativeTabs.Trigger.Label>Tools</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf="wrench.and.screwdriver" md="handyman" />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="schedule" hidden={!manage}>
          <NativeTabs.Trigger.Label>Calendar</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf="calendar" md="calendar_month" />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="requests" hidden={!manage}>
          <NativeTabs.Trigger.Label>Requests</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf="tray" md="inbox" />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="venues" hidden={!manage}>
          <NativeTabs.Trigger.Label>Turfs</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf="sportscourt" md="stadium" />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="turfs" hidden={manage || abroad}>
          <NativeTabs.Trigger.Label>Turfs</NativeTabs.Trigger.Label>
          {/* A pitch, not a map pin (his ask, 15 Dec 2026: "turfs should feel like turfs not location"). */}
          <NativeTabs.Trigger.Icon sf="sportscourt" md="stadium" />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="score" hidden={manage || !abroad}>
          <NativeTabs.Trigger.Label>Score</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf="flag.checkered" md="scoreboard" />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="me">
          <NativeTabs.Trigger.Label>Me</NativeTabs.Trigger.Label>
          {photo ? (
            <NativeTabs.Trigger.Icon
              src={{
                default: img(photo.default),
                selected: img(photo.selected),
              }}
              renderingMode="original"
            />
          ) : (
            <NativeTabs.Trigger.Icon sf="person.crop.circle" md="account_circle" />
          )}
          {/* Unread alerts plus requests waiting for an answer (lib/unread.ts); none at all at 0 (iPhone drew "0" with hidden). */}
          {unread > 0 ? <NativeTabs.Trigger.Badge>{unread > 99 ? '99+' : String(unread)}</NativeTabs.Trigger.Badge> : null}
        </NativeTabs.Trigger>
      </NativeTabs>
      <TabPhotoMaker url={url} ring={c.primary} onReady={setPhoto} />
    </>
  );
}
