import Constants from "expo-constants";
import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useEffect, useState, type ReactNode } from "react";
import {
  Alert,
  Linking,
  Platform,
  Pressable,
  Share,
  StyleSheet,
  View,
} from "react-native";

import { BallSwitch } from "@/components/ball-switch";
import { Segmented } from "@/components/inputs";
import { ask, LIVE_RED } from "@/components/me-parts";
import { Screen } from "@/components/screen";
import { ThemedText } from "@/components/themed-text";
import { Spacing } from "@/constants/theme";
import { useTheme } from "@/hooks/use-theme";
import { BUILD } from "@/build";
import { signOut, useSession } from "@/lib/auth";
import { setHapticsOn, useHapticsOn } from "@/lib/haptics";
import {
  pushWanted,
  turnPushOff,
  turnPushOn,
  type PushResult,
} from "@/lib/push";
import { setThemePref, useThemePref, type ThemePref } from "@/lib/themePref";
import { fetchProfile, type Profile } from "@/lib/me";
import { profileUrl } from "@/lib/profile";
import { Icon, type IconName } from "@/components/icons";

/**
 * Settings and profile, opened from Me: your public profile, sharing it,
 * editing it (app/edit-profile.tsx), haptics on this phone, privacy, terms and sign
 * out, as one grouped list. Theme (Light by default, Dark or System) is kept on this phone (lib/themePref.ts).
 */

const SITE = "https://www.tapturf.in";
const openSite = (path: string) =>
  void WebBrowser.openBrowserAsync(`${SITE}${path}`).catch(() => {});

export default function SettingsScreen() {
  const session = useSession();
  const [profile, setProfile] = useState<Profile | null>(null);
  const haptics = useHapticsOn();
  const [pushOn, setPushOn] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const themePref = useThemePref();

  useEffect(() => {
    if (!session) return;
    let on = true;
    void fetchProfile().then((r) => on && r.ok && setProfile(r.data));
    return () => {
      on = false;
    };
  }, [session]);

  useEffect(() => {
    let on = true;
    void pushWanted().then((w) => on && setPushOn(w));
    return () => {
      on = false;
    };
  }, []);

  const togglePush = async (want: boolean) => {
    setPushBusy(true);
    try {
      if (!want) {
        await turnPushOff();
        setPushOn(false);
        return;
      }
      const r = await turnPushOn();
      setPushOn(r === "on");
      const why: Record<Exclude<PushResult, "on">, [string, string]> = {
        denied: [
          "Notifications are off for TapTurf",
          "Turn them on in your phone's Settings, then try again.",
        ],
        unsupported: [
          "Not in Expo Go",
          "Notifications need the TapTurf app from the App Store or Play Store. They will work there.",
        ],
        not_ready: [
          "Coming soon",
          "TapTurf is getting ready to send notifications to the app. Try again in a few days.",
        ],
        signin: [
          "Sign in first",
          "Notifications go to your TapTurf account. Sign in on the Me tab.",
        ],
        failed: ["Could not turn them on", "Please try again in a minute."],
      };
      if (r !== "on") Alert.alert(...why[r]);
    } finally {
      setPushBusy(false);
    }
  };

  const username = profile?.username ?? null;
  const name = profile?.name || "You";

  return (
    <Screen>
      {session ? (
        <Group title="Your profile">
          {username ? (
            <Item
              icon="user"
              title="View your public profile"
              body={`@${username}`}
              onPress={() =>
                router.push({ pathname: "/u/[username]", params: { username } })
              }
            />
          ) : null}
          {username ? (
            <Item
              icon="external"
              title="Share your profile"
              onPress={() => {
                const url = profileUrl(username);
                void Share.share(
                  Platform.OS === "ios"
                    ? { message: `${name} on TapTurf`, url }
                    : { message: `${name} on TapTurf: ${url}` },
                ).catch(() => {});
              }}
            />
          ) : null}
          <Item
            icon="edit"
            title="Edit profile"
            body="Photo, name, username, who can tag you, emails"
            onPress={() => router.push("/edit-profile")}
          />
        </Group>
      ) : null}

      <Group title="On this phone">
        <Item
          icon={themePref === "dark" ? "moon" : "sun"}
          title="Theme"
          body={
            themePref === "system"
              ? "Follows your phone: light or dark."
              : themePref === "dark"
                ? "Dark, whatever your phone uses."
                : "Light, whatever your phone uses."
          }
        />
        <View style={styles.themeRow}>
          <Segmented<ThemePref>
            options={[
              { value: "light", label: "Light" },
              { value: "dark", label: "Dark" },
              { value: "system", label: "System" },
            ]}
            value={themePref}
            onChange={setThemePref}
          />
        </View>
        <Item
          icon="vibrate"
          title="Vibration"
          body="Sixes, wickets, players sold, games joined. Your phone's own setting also applies."
          right={
            <BallSwitch
              value={haptics}
              onChange={setHapticsOn}
              accessibilityLabel="Vibration"
            />
          }
        />
        {session ? (
          <Item
            icon="bell"
            title="Notifications"
            body="Join requests, replies and changes to your games, on this phone."
            right={
              <BallSwitch
                value={pushOn}
                onChange={(v) => void (pushBusy ? null : togglePush(v))}
                accessibilityLabel="Notifications on this phone"
              />
            }
          />
        ) : null}
      </Group>

      <Group title="Help">
        <Item
          icon="chat"
          title="Help and feedback"
          body="Email the TapTurf team: a question, a bug, an idea"
          external
          onPress={() => {
            const subject = encodeURIComponent("TapTurf app feedback");
            const body = encodeURIComponent(
              `\n\nApp ${Constants.expoConfig?.version ?? ""} · ${BUILD} · ${Platform.OS}`,
            );
            void Linking.openURL(
              `mailto:info@tapturf.in?subject=${subject}&body=${body}`,
            ).catch(() => {});
          }}
        />
      </Group>

      <Group title="Privacy and terms">
        <Item
          icon="shield"
          title="Privacy policy"
          body="What TapTurf keeps, and how to get a copy or delete your account"
          external
          onPress={() => openSite("/privacy")}
        />
        <Item
          icon="note"
          title="Terms"
          external
          onPress={() => openSite("/terms")}
        />
      </Group>

      {session ? (
        <Group>
          <Item
            icon="close"
            title="Delete my account"
            body="Removes your account and what is kept with it. You get 7 days to change your mind."
            danger
            onPress={() => router.push("/delete-account")}
          />
          <Item
            icon="exit"
            title="Sign out"
            danger
            onPress={async () => {
              if (
                await ask(
                  "Sign out?",
                  "You can sign in again with Google any time.",
                  "Sign out",
                )
              ) {
                await signOut();
                if (router.canGoBack()) router.back();
              }
            }}
          />
        </Group>
      ) : null}

      <ThemedText
        type="small"
        themeColor="textSecondary"
        style={styles.version}
      >
        {`TapTurf app ${Constants.expoConfig?.version ?? ""} · ${BUILD}`}
      </ThemedText>
    </Screen>
  );
}

function Group({ title, children }: { title?: string; children: ReactNode }) {
  const theme = useTheme();
  const items = (Array.isArray(children) ? children : [children]).filter(
    Boolean,
  );
  return (
    <View style={styles.groupWrap}>
      {title ? (
        <ThemedText style={[styles.groupTitle, { color: theme.textSecondary }]}>
          {title.toUpperCase()}
        </ThemedText>
      ) : null}
      <View
        style={[
          styles.group,
          {
            backgroundColor: theme.backgroundElement,
            borderColor: theme.border,
          },
        ]}
      >
        {items.map((c, i) => (
          <View
            key={i}
            style={
              i < items.length - 1
                ? [styles.divider, { borderColor: theme.border }]
                : undefined
            }
          >
            {c}
          </View>
        ))}
      </View>
    </View>
  );
}

function Item({
  icon,
  title,
  body,
  onPress,
  right,
  external,
  danger,
}: {
  icon: IconName;
  title: string;
  body?: string;
  onPress?: () => void;
  right?: ReactNode;
  external?: boolean;
  danger?: boolean;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? (external ? "link" : "button") : undefined}
      accessibilityLabel={title}
      style={({ pressed }) => [
        styles.item,
        pressed && onPress && styles.pressed,
      ]}
    >
      <View
        style={[styles.icon, { backgroundColor: theme.backgroundSelected }]}
      >
        <Icon name={icon} size={18} color={danger ? LIVE_RED : theme.text} />
      </View>
      <View style={styles.flex}>
        <ThemedText
          type="smallBold"
          style={danger ? { color: LIVE_RED } : undefined}
        >
          {title}
        </ThemedText>
        {body ? (
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={2}>
            {body}
          </ThemedText>
        ) : null}
      </View>
      {right ??
        (onPress && !danger ? (
          <ThemedText style={[styles.chev, { color: theme.textSecondary }]}>
            {external ? "↗" : "›"}
          </ThemedText>
        ) : null)}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  themeRow: { paddingHorizontal: Spacing.three, paddingBottom: Spacing.three },
  flex: { flex: 1 },
  groupWrap: { gap: 6 },
  groupTitle: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: 700,
    letterSpacing: 0.8,
    marginLeft: 4,
  },
  group: {
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: "hidden",
  },
  divider: { borderBottomWidth: StyleSheet.hairlineWidth },
  item: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingVertical: 12,
    minHeight: 56,
  },
  pressed: { opacity: 0.6 },
  icon: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  iconText: { fontSize: 18, lineHeight: 22 },
  chev: { fontSize: 20, lineHeight: 24 },
  version: { textAlign: "center", marginTop: Spacing.two },
});
