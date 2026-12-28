import Constants from 'expo-constants';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState, type ReactNode } from 'react';
import { Alert, Platform, Pressable, Share, StyleSheet, View } from 'react-native';

import { BallSwitch } from '@/components/ball-switch';
import { SCORER_SWITCH } from '@/shared/live/scorer';
import { api } from '@/lib/api';
import { Segmented } from '@/components/inputs';
import { ask, LIVE_RED } from '@/components/me-parts';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { BUILD } from '@/build';
import { signOut, useSession } from '@/lib/auth';
import { clearPhoneMatches } from '@/lib/matchShelf';
import { haptic, setHapticsOn, useHapticsOn } from '@/lib/haptics';
import { AI_COPY, aiConsentGiven, setAiConsent } from '@/lib/aiConsent';
import { pushWanted, turnPushOff, turnPushOn, type PushResult } from '@/lib/push';
import { setThemePref, useThemePref, type ThemePref } from '@/lib/themePref';
import { fetchPlayed, fetchProfile, type Profile } from '@/lib/me';
import { profileUrl } from '@/lib/profile';
import { openPhoneSheet } from '@/components/phone-sign-in';
import { StoryCardSheet, type Story } from '@/components/story-card';
import { addGoogleToPhone, mergeOpen } from '@/lib/accountLink';
import { ADD_WAY_BODY, pickAddWay } from '@/lib/profileAsks';
import { FACE_LABEL, FACES, setFontPref, SIZE_LABEL, SIZES, useFontPref, type FontFace, type FontSize } from '@/lib/fontPref';
import { Icon, type IconName } from '@/components/icons';
import { deviceZone, zoneInIndia } from '@/lib/region';
import { setRegionTest, useRegionTest, useTester, type RegionTest } from '@/lib/regionTest';

/**
 * Settings and profile, opened from Me: your public profile, sharing it,
 * editing it (app/edit-profile.tsx), haptics on this phone, privacy, terms and sign
 * out, as one grouped list. Theme (Light by default, Dark or System) is kept on this phone (lib/themePref.ts).
 */

const SITE = 'https://www.tapturf.in';
const openSite = (path: string) => void WebBrowser.openBrowserAsync(`${SITE}${path}`).catch(() => {});

/** "+919876543210" as "+91 98765 43210". */
const prettyPhone = (p: string) => {
  const d = p.replace(/\D/g, '').slice(-10);
  return d.length === 10 ? `+91 ${d.slice(0, 5)} ${d.slice(5)}` : p;
};

export default function SettingsScreen() {
  const session = useSession();
  const tester = useTester();
  const regionTest = useRegionTest();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [linkOpen, setLinkOpen] = useState(false);
  const [story, setStory] = useState<Story | null>(null);
  const haptics = useHapticsOn();
  const [pushOn, setPushOn] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  // "Scored by" on scorecards you score (his "Go with all five": on by default, with a switch). null: not read yet.
  const [scorerShow, setScorerShow] = useState<boolean | null>(null);
  // The morning reminder to mark free hours (/api/account/slot-push, 20270201_slot_push.sql): shown only to an account
  // that runs a turf, once the website has it (before that the route answers ready: false, or nothing).
  const [slotPush, setSlotPush] = useState<boolean | null>(null);
  // Anthropic's AI for Ask TapTurf and photo checks (lib/aiConsent.ts): off, the next use asks again.
  const [aiOn, setAiOn] = useState(false);
  const themePref = useThemePref();
  const font = useFontPref();

  useEffect(() => {
    if (!session) return;
    let on = true;
    void fetchProfile().then((r) => on && r.ok && setProfile(r.data));
    void mergeOpen().then((ok) => on && setLinkOpen(ok));
    void api<{ show?: unknown }>('/api/account/scorer-name', { auth: true }).then((r) => on && r.ok && typeof r.body.show === 'boolean' && setScorerShow(r.body.show));
    void api<{ ready?: unknown; owner?: unknown; on?: unknown }>('/api/account/slot-push', { auth: true }).then(
      (r) => on && r.ok && r.body.ready === true && r.body.owner === true && typeof r.body.on === 'boolean' && setSlotPush(r.body.on),
    );
    return () => {
      on = false;
    };
  }, [session]);

  useEffect(() => {
    let on = true;
    void aiConsentGiven().then((v) => on && setAiOn(v));
    return () => {
      on = false;
    };
  }, []);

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
      setPushOn(r === 'on');
      const why: Record<Exclude<PushResult, 'on'>, [string, string]> = {
        denied: ['Notifications are off for TapTurf', "Turn them on in your phone's Settings, then try again."],
        unsupported: ['Not in Expo Go', 'Notifications need the TapTurf app from the App Store or Play Store. They will work there.'],
        not_ready: ['Coming soon', 'TapTurf is getting ready to send notifications to the app. Try again in a few days.'],
        signin: ['Sign in first', 'Notifications go to your TapTurf account. Sign in on the Me tab.'],
        failed: ['Could not turn them on', 'Please try again in a minute.'],
      };
      if (r !== 'on') Alert.alert(...why[r]);
    } finally {
      setPushBusy(false);
    }
  };

  const username = profile?.username ?? null;
  const name = profile?.name || 'You';

  return (
    <Screen>
      {story ? <StoryCardSheet story={story} onClose={() => setStory(null)} /> : null}
      {session ? (
        <Group title="Your profile">
          {username ? <Item icon="user" title="View your public profile" body={`@${username}`} onPress={() => router.push({ pathname: '/u/[username]', params: { username } })} /> : null}
          {username ? (
            <Item
              icon="external"
              title="Share your profile"
              onPress={() => {
                const url = profileUrl(username);
                void Share.share(Platform.OS === 'ios' ? { message: `${name} on TapTurf`, url } : { message: `${name} on TapTurf: ${url}` }).catch(() => {});
              }}
            />
          ) : null}
          {profile ? (
            <Item
              icon="share"
              title="Share your TapTurf story"
              body="A picture of your games, Turfers and medals so far"
              onPress={() =>
                void fetchPlayed().then((r) =>
                  setStory({
                    name: profile.name || 'TapTurf player',
                    username: profile.username,
                    since: profile.created_at,
                    games: r.ok ? r.data.games : 0,
                    people: r.ok ? r.data.people : 0,
                    medals: r.ok ? r.data.medals.length : 0,
                  }),
                )
              }
            />
          ) : null}
          <Item icon="edit" title="Edit profile" body="Photo, name, username, who can tag you, emails" onPress={() => router.push('/edit-profile')} />
          {profile ? (
            <Item
              icon="phone"
              title={profile.phone ? 'Phone number' : 'Add phone number'}
              body={profile.phone ? `${prettyPhone(profile.phone)} · only you see it` : profile.phoneSettable ? 'Log in with an OTP too, and let turfs and hosts know it is really you' : 'Not on this account'}
              onPress={
                !profile.phone && profile.phoneSettable
                  ? () =>
                      void openPhoneSheet('add').then((ok) => {
                        if (ok) void fetchProfile().then((r) => r.ok && setProfile(r.data));
                      })
                  : undefined
              }
            />
          ) : null}
          {profile ? (
            <Item
              icon="chat"
              title={profile.email || profile.googleEmail || !profile.googleLinkable ? 'Email' : 'Add Google or Apple'}
              body={profile.email ?? profile.googleEmail ?? (profile.googleLinkable ? 'Log in with it too, and get emails about your games' : 'No email on this account yet')}
              onPress={
                !profile.email && !profile.googleEmail && profile.googleLinkable
                  ? () =>
                      void (async () => {
                        const how = await pickAddWay('Add Google or Apple', ADD_WAY_BODY, 'Cancel');
                        if (!how) return;
                        const r = await addGoogleToPhone(how, profile.phone);
                        if ('error' in r) Alert.alert('Could not add it', r.error);
                        if ('ok' in r) {
                          haptic.success();
                          void fetchProfile().then((x) => x.ok && setProfile(x.data));
                        }
                      })()
                  : undefined
              }
            />
          ) : null}
          {profile ? (
            <Item
              icon="swap"
              title="Ways to log in"
              body={linkOpen ? 'Your number, Google and Apple: see them, add or remove one, or link another account' : 'Your number, Google and Apple: see them, add or remove one'}
              onPress={() => router.push('/sign-ins')}
            />
          ) : null}
        </Group>
      ) : null}

      {tester ? (
        <Group title="Testing: only you see this">
          <Item icon="map" title="India or outside India" body={`Automatic uses the time zone: ${zoneInIndia(deviceZone()) === false ? 'outside India' : 'India'} now. Signing out resets it.`} />
          <View style={styles.themeRow}>
            <Segmented<RegionTest>
              options={[
                { value: 'auto', label: 'Automatic' },
                { value: 'india', label: 'India' },
                { value: 'abroad', label: 'Outside India' },
              ]}
              value={regionTest}
              onChange={setRegionTest}
            />
          </View>
        </Group>
      ) : null}

      <Group title="On this phone">
        <Item
          icon={themePref === 'dark' ? 'moon' : 'sun'}
          title="Theme"
          body={themePref === 'system' ? 'Follows your phone: light or dark.' : themePref === 'dark' ? 'Dark, whatever your phone uses.' : 'Light, whatever your phone uses.'}
        />
        <View style={styles.themeRow}>
          <Segmented<ThemePref>
            options={[
              { value: 'light', label: 'Light' },
              { value: 'dark', label: 'Dark' },
              { value: 'system', label: 'System' },
            ]}
            value={themePref}
            onChange={setThemePref}
          />
        </View>
        <Item icon="note" title="Text size" body="For TapTurf only. Your phone's own text size also applies." />
        <View style={styles.themeRow}>
          <Segmented<FontSize> options={SIZES.map((v) => ({ value: v, label: SIZE_LABEL[v] }))} value={font.size} onChange={(size) => setFontPref({ size })} />
        </View>
        <Item icon="edit" title="Font" body={`${FACE_LABEL[font.face]}. The fonts are your phone's own.`} />
        <View style={styles.themeRow}>
          <Segmented<FontFace> options={FACES.map((v) => ({ value: v, label: FACE_LABEL[v] }))} value={font.face} onChange={(face) => setFontPref({ face })} />
        </View>
        <Item
          icon="vibrate"
          title="Vibration"
          body="Sixes, wickets, players sold, games joined. Your phone's own setting also applies."
          right={<BallSwitch value={haptics} onChange={setHapticsOn} accessibilityLabel="Vibration" />}
        />
        {session ? (
          <Item
            icon="bell"
            title="Notifications"
            body="Join requests, replies and changes to your games, on this phone."
            right={<BallSwitch value={pushOn} onChange={(v) => void (pushBusy ? null : togglePush(v))} accessibilityLabel="Notifications on this phone" />}
          />
        ) : null}
        {session && slotPush !== null ? (
          <Item
            icon="calendar"
            title="Morning reminder to mark free hours"
            body="9 AM, on days your turf's free hours aren't marked yet. Needs notifications on."
            right={
              <BallSwitch
                value={slotPush}
                onChange={(v) => {
                  setSlotPush(v);
                  void api<{ on?: unknown }>('/api/account/slot-push', { auth: true, method: 'PATCH', body: JSON.stringify({ on: v }) }).then((r) => {
                    if (!r.ok) setSlotPush(!v);
                  });
                }}
                accessibilityLabel="Morning reminder to mark free hours"
              />
            }
          />
        ) : null}
        {session && scorerShow !== null ? (
          <Item
            icon="user"
            title={SCORER_SWITCH.label}
            body={SCORER_SWITCH.note}
            right={
              <BallSwitch
                value={scorerShow}
                onChange={(v) => {
                  setScorerShow(v);
                  void api<{ show?: unknown }>('/api/account/scorer-name', { auth: true, method: 'POST', body: JSON.stringify({ show: v }) }).then((r) => {
                    if (!r.ok) setScorerShow(!v);
                  });
                }}
                accessibilityLabel={SCORER_SWITCH.label}
              />
            }
          />
        ) : null}
      </Group>

      <Group title="Help">
        <Item icon="chat" title="Help and feedback" body="A question, a bug, a wrong turf detail or an idea" onPress={() => router.push('/support')} />
      </Group>

      <Group title="Privacy and terms">
        <Item icon="shield" title="Privacy policy" body="What TapTurf keeps, and how to get a copy or delete your account" external onPress={() => openSite('/privacy')} />
        <Item
          icon="sparkle"
          title={AI_COPY.setting}
          body={AI_COPY.settingBody}
          right={
            <BallSwitch
              value={aiOn}
              onChange={(v) => {
                setAiOn(v);
                void setAiConsent(v);
              }}
              accessibilityLabel={AI_COPY.setting}
            />
          }
        />
        <Item icon="note" title="Terms" external onPress={() => openSite('/terms')} />
      </Group>

      {session ? (
        <Group>
          <Item icon="shield" title="Blocked players" body="People you blocked, and Unblock" onPress={() => router.push('/blocked')} />
          <Item icon="close" title="Delete my account" body="Removes your account and what is kept with it. You get 7 days to change your mind." danger onPress={() => router.push('/delete-account')} />
          <Item
            icon="exit"
            title="Sign out"
            danger
            onPress={async () => {
              if (await ask('Sign out?', 'You can sign in again any time.', 'Sign out')) {
                // On a shared phone: the matches scored and searches made here stay unless cleared (online scorecards and stats are not touched).
                const clear = await ask(
                  'Clear this phone too?',
                  'Matches scored on this phone and recent searches stay here after you sign out. Clear them? Scorecards online and your stats are not touched.',
                  'Clear them',
                );
                if (clear) await clearPhoneMatches();
                await signOut();
              }
            }}
          />
        </Group>
      ) : null}

      <ThemedText type="small" themeColor="textSecondary" style={styles.version}>
        {`TapTurf app ${Constants.expoConfig?.version ?? ''} · ${BUILD}`}
      </ThemedText>
    </Screen>
  );
}

function Group({ title, children }: { title?: string; children: ReactNode }) {
  const theme = useTheme();
  const items = (Array.isArray(children) ? children : [children]).filter(Boolean);
  return (
    <View style={styles.groupWrap}>
      {title ? <ThemedText style={[styles.groupTitle, { color: theme.textSecondary }]}>{title.toUpperCase()}</ThemedText> : null}
      <View
        style={[
          styles.group,
          {
            backgroundColor: theme.backgroundElement,
            borderColor: theme.border,
          },
        ]}>
        {items.map((c, i) => (
          <View key={i} style={i < items.length - 1 ? [styles.divider, { borderColor: theme.border }] : undefined}>
            {c}
          </View>
        ))}
      </View>
    </View>
  );
}

function Item({ icon, title, body, onPress, right, external, danger }: { icon: IconName; title: string; body?: string; onPress?: () => void; right?: ReactNode; external?: boolean; danger?: boolean }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? (external ? 'link' : 'button') : undefined}
      accessibilityLabel={title}
      style={({ pressed }) => [styles.item, pressed && onPress && styles.pressed]}>
      <View style={[styles.icon, { backgroundColor: theme.backgroundSelected }]}>
        <Icon name={icon} size={18} color={danger ? LIVE_RED : theme.text} />
      </View>
      <View style={styles.flex}>
        <ThemedText type="smallBold" style={danger ? { color: LIVE_RED } : undefined}>
          {title}
        </ThemedText>
        {body ? (
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={2}>
            {body}
          </ThemedText>
        ) : null}
      </View>
      {right ?? (onPress && !danger ? <ThemedText style={[styles.chev, { color: theme.textSecondary }]}>{external ? '↗' : '›'}</ThemedText> : null)}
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
    overflow: 'hidden',
  },
  divider: { borderBottomWidth: StyleSheet.hairlineWidth },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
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
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconText: { fontSize: 18, lineHeight: 22 },
  chev: { fontSize: 20, lineHeight: 24 },
  version: { textAlign: 'center', marginTop: Spacing.two },
});
