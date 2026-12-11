import { NativeTabs } from "expo-router/native-tabs";
import { useState } from "react";
import { useColorScheme } from "react-native";

import {
  TAB_PHOTO_PT,
  TabPhotoMaker,
  useMePhotoUrl,
  type TabPhoto,
} from "@/components/me-tab-photo";

import { Colors } from "@/constants/theme";

/**
 * Five tabs, the most a phone's tab bar holds, as the website's phone nav
 * (Home, Turfs, Games, Me): Home (live now and the tools), Games,
 * Calendar, Turfs, Me. The full Live page opens from Home.
 */
export default function TabsLayout() {
  const c = Colors[useColorScheme() === "dark" ? "dark" : "light"];
  // The Me tab shows your photo once it is drawn (components/me-tab-photo.tsx); until then, and signed out, the person icon.
  const url = useMePhotoUrl();
  const [photo, setPhoto] = useState<TabPhoto | null>(null);
  const img = (uri: string) => ({
    uri,
    width: TAB_PHOTO_PT,
    height: TAB_PHOTO_PT,
    scale: 3,
  });
  return (
    <>
      <NativeTabs
        backgroundColor={c.background}
        indicatorColor={c.backgroundSelected}
        tintColor={c.primary}
        labelStyle={{ selected: { color: c.primary } }}
      >
        <NativeTabs.Trigger name="index">
          <NativeTabs.Trigger.Label>Home</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf="house" md="home" />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="games">
          <NativeTabs.Trigger.Label>Games</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf="person.3" md="groups" />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="calendar">
          <NativeTabs.Trigger.Label>Calendar</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf="calendar" md="calendar_month" />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="turfs">
          <NativeTabs.Trigger.Label>Turfs</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf="mappin.and.ellipse" md="location_on" />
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
            <NativeTabs.Trigger.Icon
              sf="person.crop.circle"
              md="account_circle"
            />
          )}
        </NativeTabs.Trigger>
      </NativeTabs>
      <TabPhotoMaker url={url} ring={c.primary} onReady={setPhoto} />
    </>
  );
}
