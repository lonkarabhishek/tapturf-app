import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";

import { BallSwitch } from "@/components/ball-switch";
import { Button } from "@/components/button";
import { TextField } from "@/components/inputs";
import { Loading, Notice } from "@/components/notice";
import { Screen } from "@/components/screen";
import { ThemedText } from "@/components/themed-text";
import { Spacing } from "@/constants/theme";
import { useTheme } from "@/hooks/use-theme";
import { useSession } from "@/lib/auth";
import { fetchProfile, type Profile } from "@/lib/me";
import {
  AVAILABILITY_TEXT,
  checkUsername,
  EMAIL_SWITCHES,
  fetchEmailPrefs,
  photoState,
  pickGooglePhoto,
  removePhoto,
  saveProfile,
  setEmailPref,
  uploadPhoto,
  USERNAME_RE,
  type Availability,
  type EmailKey,
  type EmailPrefs,
  type PhotoState,
  type Saved,
} from "@/lib/profileEdit";

/**
 * Edit your profile in the app: photo, name, username, "Let others find
 * and tag me" and the email switches, the same as the website's Me tab
 * Profile (components/dashboard/ProfileSection.tsx, EmailPrefs.tsx),
 * through its own routes (lib/profileEdit.ts). The server checks every
 * rule again. The email address and the phone number are never shown.
 */

const TAG_DETAIL =
  "Friends who score live matches can tag you as a player. Off also hides your profile page, the “Managed by” line on turfs you run and your name on tournaments you started.";

export default function EditProfileScreen() {
  const session = useSession();
  const theme = useTheme();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [photo, setPhoto] = useState<PhotoState | null>(null);
  const [prefs, setPrefs] = useState<EmailPrefs | null>(null);
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [taggable, setTaggable] = useState(true);
  const [avail, setAvail] = useState<{ u: string; a: Availability } | null>(
    null,
  );
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ good: boolean; text: string } | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoMsg, setPhotoMsg] = useState<string | null>(null);
  const [emailBusy, setEmailBusy] = useState<EmailKey | null>(null);
  const [emailMsg, setEmailMsg] = useState<string | null>(null);

  const take = (p: Profile) => {
    setProfile(p);
    setName(p.name);
    setUsername(p.username ?? "");
    setTaggable(p.taggable !== false);
  };

  useEffect(() => {
    if (!session) return;
    let on = true;
    void fetchProfile().then((r) => {
      if (!on) return;
      if (r.ok) take(r.data);
      else setLoadError(r.error);
    });
    void photoState().then((s) => on && setPhoto(s));
    void fetchEmailPrefs().then((p) => on && setPrefs(p));
    return () => {
      on = false;
    };
  }, [session]);

  const u = username.trim();
  const current = profile?.username ?? "";
  const usernameChanged = !!u && u.toLowerCase() !== current;
  const localProblem: Availability | null =
    usernameChanged && !USERNAME_RE.test(u) ? "bad" : null;
  const availability: Availability = !usernameChanged
    ? "idle"
    : (localProblem ?? (avail?.u === u ? avail.a : "checking"));

  useEffect(() => {
    if (availability !== "checking") return;
    let live = true;
    const t = setTimeout(async () => {
      const a = await checkUsername(u);
      if (live) setAvail({ u, a });
    }, 450);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [availability, u]);

  if (!session)
    return (
      <Notice
        title="Sign in first"
        body="Your profile is your TapTurf account. Sign in on the Me tab."
      />
    );
  if (loadError)
    return <Notice title="Couldn't open your profile" body={loadError} />;
  if (!profile) return <Loading kind="page" />;

  const nameOk = name.trim().length >= 1;
  const nameChanged = name.trim() !== profile.name;
  const tagChanged =
    taggable !== (profile.taggable !== false) && (!!u || !!profile.username);
  const usernameOk =
    !usernameChanged || availability === "ok" || availability === "unknown";
  const canSave =
    !saving &&
    nameOk &&
    usernameOk &&
    (nameChanged || usernameChanged || tagChanged);

  const save = async () => {
    setSaving(true);
    setMsg(null);
    const patch: { name?: string; username?: string; taggable?: boolean } = {};
    if (nameChanged) patch.name = name.trim();
    if (usernameChanged) patch.username = u;
    if (tagChanged || usernameChanged) patch.taggable = taggable;
    const r = await saveProfile(patch);
    setSaving(false);
    if (r.ok) {
      take(r.profile);
      setMsg({ good: true, text: "Saved. Your profile shows the change now." });
    } else setMsg({ good: false, text: r.error });
  };

  const photoDone = (r: Saved) => {
    if (r.ok) {
      setProfile((p) =>
        p ? { ...p, profile_image_url: r.profile.profile_image_url } : p,
      );
      setPhotoMsg(null);
    } else setPhotoMsg(r.error);
  };

  const choosePhoto = async () => {
    setPhotoMsg(null);
    let picked: ImagePicker.ImagePickerResult;
    try {
      picked = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 1,
      });
    } catch {
      setPhotoMsg("Could not open your photos. Try again.");
      return;
    }
    const a = picked.canceled ? null : picked.assets?.[0];
    if (!a) return;
    setPhotoBusy(true);
    photoDone(await uploadPhoto(a.uri, a.width, a.height));
    setPhotoBusy(false);
  };

  const run = async (f: () => Promise<Saved>) => {
    setPhotoBusy(true);
    setPhotoMsg(null);
    photoDone(await f());
    setPhotoBusy(false);
  };

  const flip = async (key: EmailKey, on: boolean) => {
    setEmailBusy(key);
    setEmailMsg(null);
    const r = await setEmailPref(key, on);
    setEmailBusy(null);
    if (typeof r === "string") setEmailMsg(r);
    else setPrefs(r);
  };

  const pic = profile.profile_image_url;
  const initials =
    profile.name
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? "")
      .join("") || "?";
  const canUpload = !!photo?.upload && !!photo.ready;

  return (
    <Screen>
      <View
        style={[
          styles.card,
          {
            backgroundColor: theme.backgroundElement,
            borderColor: theme.border,
          },
        ]}
      >
        <View style={styles.photoRow}>
          {pic ? (
            <Image
              source={{ uri: pic }}
              style={styles.avatar}
              contentFit="cover"
              accessibilityLabel="Your profile photo"
            />
          ) : (
            <View
              style={[
                styles.avatar,
                styles.initials,
                { backgroundColor: theme.backgroundSelected },
              ]}
            >
              <ThemedText style={styles.initialsText}>{initials}</ThemedText>
            </View>
          )}
          <View style={styles.flex}>
            <ThemedText type="smallBold">Profile photo</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {canUpload
                ? "Every photo is checked before it shows."
                : photo
                  ? "Uploading a photo isn't available right now."
                  : "Shows on your profile, games and lineups."}
            </ThemedText>
          </View>
        </View>
        <View style={styles.buttons}>
          {canUpload ? (
            <Button
              label={pic ? "Change photo" : "Choose a photo"}
              onPress={() => void choosePhoto()}
              loading={photoBusy}
              disabled={photoBusy}
            />
          ) : null}
          {photo?.google && photo.google !== pic ? (
            <Button
              label="Use my Google photo"
              variant="secondary"
              onPress={() => void run(pickGooglePhoto)}
              disabled={photoBusy}
            />
          ) : null}
          {pic ? (
            <Button
              label="Remove photo"
              variant="secondary"
              onPress={() => void run(removePhoto)}
              disabled={photoBusy}
            />
          ) : null}
        </View>
        {photoMsg ? (
          <ThemedText
            type="small"
            style={{ color: theme.danger }}
            accessibilityRole="alert"
          >
            {photoMsg}
          </ThemedText>
        ) : null}
      </View>

      <View
        style={[
          styles.card,
          {
            backgroundColor: theme.backgroundElement,
            borderColor: theme.border,
          },
        ]}
      >
        <TextField
          label="Name"
          value={name}
          onChangeText={setName}
          maxLength={60}
          autoCapitalize="words"
          error={!nameOk ? "Your name can't be empty." : null}
          hint="Shows on your profile, games and scorecards."
        />
        <TextField
          label="Username"
          value={username}
          onChangeText={(t) => setUsername(t.replace(/\s/g, ""))}
          maxLength={20}
          autoCapitalize="none"
          autoCorrect={false}
          placeholder="e.g. asha_rao"
          error={
            availability === "taken" ||
            availability === "reserved" ||
            availability === "bad"
              ? AVAILABILITY_TEXT[availability]
              : null
          }
          hint={
            availability === "ok" || availability === "checking"
              ? AVAILABILITY_TEXT[availability]
              : profile.username
                ? `tapturf.in/u/${profile.username}. You can change it 3 times in 30 days.`
                : "Pick one so friends can find and tag you."
          }
        />
        <View style={styles.switchRow}>
          <View style={styles.flex}>
            <ThemedText type="smallBold">Let others find and tag me</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {TAG_DETAIL}
            </ThemedText>
          </View>
          <BallSwitch
            value={taggable}
            onChange={setTaggable}
            disabled={!u}
            accessibilityLabel="Let others find and tag me"
          />
        </View>
        <Button
          label="Save"
          onPress={() => void save()}
          disabled={!canSave}
          loading={saving}
        />
        {msg ? (
          <ThemedText
            type="small"
            style={{ color: msg.good ? theme.text : theme.danger }}
            accessibilityRole={msg.good ? undefined : "alert"}
          >
            {msg.text}
          </ThemedText>
        ) : null}
        {profile.username && profile.taggable !== false ? (
          <Button
            label="View my public profile"
            variant="secondary"
            onPress={() =>
              router.push({
                pathname: "/u/[username]",
                params: { username: profile.username as string },
              })
            }
          />
        ) : null}
      </View>

      {prefs?.ready ? (
        <View
          style={[
            styles.card,
            {
              backgroundColor: theme.backgroundElement,
              borderColor: theme.border,
            },
          ]}
        >
          <ThemedText type="smallBold">Emails</ThemedText>
          {prefs.has ? (
            <>
              <ThemedText type="small" themeColor="textSecondary">
                We email the address Google confirmed for your account. Only you
                see these settings.
              </ThemedText>
              {prefs.suppressed ? (
                <ThemedText type="small" style={{ color: theme.danger }}>
                  Emails to your address bounced or were marked as spam, so we
                  stopped sending them. If that&apos;s a mistake, write to
                  info@tapturf.in.
                </ThemedText>
              ) : null}
              {EMAIL_SWITCHES.filter((s) => prefs[s.key] !== null).map((s) => (
                <View key={s.key} style={styles.switchRow}>
                  <View style={styles.flex}>
                    <ThemedText type="smallBold">{s.label}</ThemedText>
                    <ThemedText type="small" themeColor="textSecondary">
                      {s.detail}
                    </ThemedText>
                  </View>
                  <BallSwitch
                    value={!!prefs[s.key]}
                    onChange={(v) => void flip(s.key, v)}
                    disabled={!!emailBusy}
                    accessibilityLabel={s.label}
                  />
                </View>
              ))}
              {emailMsg ? (
                <ThemedText
                  type="small"
                  style={{ color: theme.danger }}
                  accessibilityRole="alert"
                >
                  {emailMsg}
                </ThemedText>
              ) : null}
              <ThemedText type="small" themeColor="textSecondary">
                Every email also has a link to turn it off.
              </ThemedText>
            </>
          ) : (
            <ThemedText type="small" themeColor="textSecondary">
              We email only an address Google has confirmed, and this account
              has none yet.
            </ThemedText>
          )}
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: {
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    padding: Spacing.three,
    gap: Spacing.three,
  },
  photoRow: { flexDirection: "row", alignItems: "center", gap: Spacing.three },
  avatar: { width: 72, height: 72, borderRadius: 36 },
  initials: { alignItems: "center", justifyContent: "center" },
  initialsText: { fontSize: 24, lineHeight: 30, fontWeight: 700 },
  buttons: { gap: Spacing.two },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.three,
    minHeight: 56,
  },
});
