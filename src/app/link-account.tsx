import { Image } from "expo-image";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Platform, Pressable, StyleSheet, View } from "react-native";

import { Button } from "@/components/button";
import { Card } from "@/components/card";
import { Loading, Notice } from "@/components/notice";
import { provePhone } from "@/components/phone-sign-in";
import { Screen } from "@/components/screen";
import { ThemedText } from "@/components/themed-text";
import { Radius, Spacing } from "@/constants/theme";
import { useTheme } from "@/hooks/use-theme";
import {
  mergeNow,
  mergePreview,
  sideLines,
  takeLinkHandoff,
  type MergePick,
  type MergePreview,
  type MergeSide,
  type Proofs,
} from "@/lib/accountLink";
import {
  appleAvailable,
  currentAuth,
  ensureAccount,
  proveApple,
  proveGoogle,
  setPhoneProfile,
  type Proof,
  type ProofResult,
} from "@/lib/auth";
import { haptic } from "@/lib/haptics";
import { fetchProfile } from "@/lib/me";

/**
 * Link another account (Settings). For someone with one TapTurf account opened by their phone number and another
 * opened by Google or Apple: confirm this account again, sign in to the other one, see both side by side, pick whose
 * name, photo and username to keep, then link. Both confirmations are taken without changing this phone's sign-in
 * (a throwaway OTP, a throwaway Google or Apple session); the website checks both again and does the rest in one
 * step (lib/account/merge.ts there). The older account is the one that stays.
 */

type Via = "phone" | "supabase";
type Picks = { name: MergePick; photo: MergePick; username: MergePick };

/** Where each pick starts: the kept account's, unless only the other one has it. */
function startPicks(p: MergePreview): Picks {
  const other: MergePick = p.keep === "mine" ? "other" : "mine";
  const has = (k: "photo" | "username", who: MergePick) => !!p[who][k];
  return {
    name: p.keep,
    photo: has("photo", p.keep) || !has("photo", other) ? p.keep : other,
    username:
      has("username", p.keep) || !has("username", other) ? p.keep : other,
  };
}

export default function LinkAccountScreen() {
  const theme = useTheme();
  const [via, setVia] = useState<Via | null | undefined>(undefined);
  const [myPhone, setMyPhone] = useState<string | null>(null);
  const [apple, setApple] = useState(false);
  const [self, setSelf] = useState<string | null>(null);
  const [preview, setPreview] = useState<MergePreview | null>(null);
  const [picks, setPicks] = useState<Picks | null>(null);
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const proofs = useRef<Proofs | null>(null);
  // The other account's proof, already made (from the phone sheet): only this account is left to confirm.
  const [given, setGiven] = useState<string | null>(null);
  const sessions = useRef<Proof[]>([]);

  useEffect(() => {
    let live = true;
    void currentAuth().then((a) => live && setVia(a ? a.via : null));
    void fetchProfile().then((r) => live && r.ok && setMyPhone(r.data.phone));
    void appleAvailable().then(
      (ok) => live && setApple(Platform.OS === "ios" && ok),
    );
    const held = sessions.current;
    const h = takeLinkHandoff();
    if (h) {
      void Promise.resolve().then(() => live && setGiven(h));
      // This phone's own sign-in may be fresh enough on its own: then the preview comes straight up.
      void mergePreview({ proof: h }).then((r) => {
        if (!live) return;
        if ("ok" in r) {
          proofs.current = { proof: h };
          setPreview(r.ok);
          setPicks(startPicks(r.ok));
        } else if (r.code !== "reauth") setError(r.error);
      });
    }
    return () => {
      live = false;
      for (const s of held) void s.done();
    };
  }, []);

  const startAgain = () => {
    for (const s of sessions.current) void s.done();
    sessions.current = [];
    proofs.current = null;
    setGiven(null);
    setSelf(null);
    setPreview(null);
    setPicks(null);
    setAgree(false);
  };

  const fromSupabase = async (
    get: () => Promise<ProofResult>,
  ): Promise<string | null> => {
    const r = await get();
    if ("ok" in r) {
      sessions.current.push(r.ok);
      return r.ok.token;
    }
    if ("error" in r) setError(r.error);
    else if ("notBack" in r)
      setError("The sign-in didn't come back to the app. Please try again.");
    return null;
  };

  /** Step 1: this account, again. */
  const confirmMine = async (how: "phone" | "google" | "apple") => {
    setError(null);
    setBusy(true);
    const t =
      how === "phone"
        ? await provePhone({
            phone: myPhone,
            note: "First, confirm the account you are signed in to: we send an OTP to its number.",
          })
        : await fromSupabase(how === "google" ? proveGoogle : proveApple);
    if (t && given) {
      const p = { self: t, proof: given };
      const r = await mergePreview(p);
      setBusy(false);
      if ("ok" in r) {
        proofs.current = p;
        setPreview(r.ok);
        setPicks(startPicks(r.ok));
      } else setError(r.error);
      return;
    }
    setBusy(false);
    if (t) setSelf(t);
  };

  /** Step 2: the other account; then the preview. */
  const confirmOther = async (how: "phone" | "google" | "apple") => {
    if (!self) return;
    setError(null);
    setBusy(true);
    const t =
      how === "phone"
        ? await provePhone({
            note: "Now the other account: type the number it opens with, and we send it an OTP.",
          })
        : await fromSupabase(how === "google" ? proveGoogle : proveApple);
    if (!t) return setBusy(false);
    const p = { self, proof: t };
    const r = await mergePreview(p);
    setBusy(false);
    if ("ok" in r) {
      proofs.current = p;
      setPreview(r.ok);
      setPicks(startPicks(r.ok));
      return;
    }
    setError(r.error);
    if (r.again) startAgain();
  };

  const link = async () => {
    if (!proofs.current || !picks || !agree || busy) return;
    setBusy(true);
    setError(null);
    const r = await mergeNow(proofs.current, picks);
    if ("ok" in r) {
      const p = r.ok.profile;
      if (via === "phone")
        await setPhoneProfile({
          id: String(p.id),
          name: typeof p.name === "string" ? p.name : "",
          phone: typeof p.phone === "string" ? p.phone : null,
        });
      else await ensureAccount();
      haptic.success();
      startAgain();
      setDone(true);
    } else {
      setError(r.error);
      if (r.again) startAgain();
    }
    setBusy(false);
  };

  if (via === undefined) return <Loading kind="list" />;
  if (via === null)
    return (
      <Notice
        title="Sign in first"
        body="Sign in to the account you use most, then come back here to link the other one."
      />
    );

  if (done)
    return (
      <Screen>
        <Card>
          <ThemedText type="subtitle">Your accounts are linked</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            Your phone number and your Google or Apple sign-in now open this one
            account, with everything from both.
          </ThemedText>
        </Card>
        <Button label="Done" onPress={() => router.back()} />
      </Screen>
    );

  const otherKind = via === "phone" ? "Google or Apple" : "phone number";
  return (
    <Screen>
      {!preview ? (
        <>
          <ThemedText type="small" themeColor="textSecondary">
            {`Have a second TapTurf account that opens with your ${otherKind}? Link the two and both ways in open one account, with your games, tournaments, auctions, reviews and medals from both. You confirm both accounts first; nothing changes until you tap Link.`}
          </ThemedText>
          <Card>
            <ThemedText type="smallBold">1. Confirm this account</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {self
                ? "Confirmed."
                : via === "phone"
                  ? "We send an OTP to the number you are signed in with."
                  : "Sign in again with the Google or Apple account you use here."}
            </ThemedText>
            {self ? null : (
              <SignInButtons
                phone={via === "phone"}
                apple={apple}
                busy={busy}
                onPick={(h) => void confirmMine(h)}
              />
            )}
          </Card>
          <Card style={!self && !given ? styles.dim : undefined}>
            <ThemedText type="smallBold">
              2. Sign in to the other account
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {given
                ? "Confirmed: your number, with the OTP you just entered."
                : via === "phone"
                  ? "The Google or Apple account your other TapTurf account opens with."
                  : "The number your other TapTurf account opens with."}
            </ThemedText>
            {self && !given ? (
              <SignInButtons
                phone={via !== "phone"}
                apple={apple}
                busy={busy}
                onPick={(h) => void confirmOther(h)}
              />
            ) : null}
          </Card>
        </>
      ) : (
        <>
          <ThemedText type="small" themeColor="textSecondary">
            These two become one account. The older one stays, and everything
            from the other moves into it.
          </ThemedText>
          <SideCard
            side={preview.mine}
            title="This account"
            stays={preview.keep === "mine"}
          />
          <SideCard
            side={preview.other}
            title="The other account"
            stays={preview.keep === "other"}
          />
          {picks ? (
            <Card>
              <ThemedText type="smallBold">Keep whose</ThemedText>
              <PickRow
                label="Name"
                a={preview.mine.name}
                b={preview.other.name}
                value={picks.name}
                onPick={(v) => setPicks({ ...picks, name: v })}
              />
              <PickRow
                label="Photo"
                a={preview.mine.photo ? "This account’s" : "No photo"}
                b={preview.other.photo ? "The other’s" : "No photo"}
                value={picks.photo}
                onPick={(v) => setPicks({ ...picks, photo: v })}
              />
              <PickRow
                label="Username"
                a={preview.mine.username ? `@${preview.mine.username}` : "None"}
                b={
                  preview.other.username ? `@${preview.other.username}` : "None"
                }
                value={picks.username}
                onPick={(v) => setPicks({ ...picks, username: v })}
              />
            </Card>
          ) : null}
          <Card>
            <ThemedText type="small" themeColor="textSecondary">
              Where both accounts had the same thing (both in one game, say),
              the kept account’s stays. The other account is kept with no way to
              sign in, and its old username sends people to this one. An account
              can be linked once in 30 days.
            </ThemedText>
            <Pressable
              onPress={() => setAgree((a) => !a)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: agree }}
              style={styles.agree}
            >
              <View
                style={[
                  styles.box,
                  {
                    borderColor: theme.text,
                    backgroundColor: agree ? theme.text : "transparent",
                  },
                ]}
              />
              <ThemedText type="small" style={styles.flex}>
                I understand this can’t be undone from the app.
              </ThemedText>
            </Pressable>
            <Button
              label={busy ? "Linking…" : "Link accounts"}
              onPress={() => void link()}
              disabled={!agree || busy}
            />
            <Button
              label="Start again"
              variant="secondary"
              onPress={startAgain}
              disabled={busy}
            />
          </Card>
        </>
      )}
      {error ? (
        <ThemedText
          type="small"
          style={{ color: theme.danger }}
          accessibilityLiveRegion="polite"
        >
          {error}
        </ThemedText>
      ) : null}
    </Screen>
  );
}

function SignInButtons({
  phone,
  apple,
  busy,
  onPick,
}: {
  phone: boolean;
  apple: boolean;
  busy: boolean;
  onPick: (how: "phone" | "google" | "apple") => void;
}) {
  if (phone)
    return (
      <Button
        label={busy ? "Waiting…" : "Confirm with an OTP"}
        onPress={() => onPick("phone")}
        disabled={busy}
      />
    );
  return (
    <View style={styles.buttons}>
      <Button
        label={busy ? "Waiting…" : "Continue with Google"}
        onPress={() => onPick("google")}
        disabled={busy}
      />
      {apple ? (
        <Button
          label="Continue with Apple"
          variant="secondary"
          onPress={() => onPick("apple")}
          disabled={busy}
        />
      ) : null}
    </View>
  );
}

function SideCard({
  side,
  title,
  stays,
}: {
  side: MergeSide;
  title: string;
  stays: boolean;
}) {
  const theme = useTheme();
  const [how, what] = sideLines(side);
  return (
    <Card>
      <View style={styles.sideHead}>
        {side.photo ? (
          <Image source={{ uri: side.photo }} style={styles.avatar} />
        ) : (
          <View
            style={[
              styles.avatar,
              styles.initial,
              { backgroundColor: theme.backgroundSelected },
            ]}
          >
            <ThemedText type="smallBold">
              {side.name[0]?.toUpperCase() ?? "?"}
            </ThemedText>
          </View>
        )}
        <View style={styles.flex}>
          <ThemedText type="small" themeColor="textSecondary">
            {title}
            {stays ? " · stays" : " · moves in"}
          </ThemedText>
          <ThemedText type="smallBold" numberOfLines={1}>
            {side.name}
            {side.username ? `  @${side.username}` : ""}
          </ThemedText>
        </View>
      </View>
      <ThemedText type="small" themeColor="textSecondary">
        {how}
      </ThemedText>
      <ThemedText type="small">{what}</ThemedText>
    </Card>
  );
}

function PickRow({
  label,
  a,
  b,
  value,
  onPick,
}: {
  label: string;
  a: string;
  b: string;
  value: MergePick;
  onPick: (v: MergePick) => void;
}) {
  const theme = useTheme();
  const chip = (v: MergePick, text: string) => {
    const on = value === v;
    return (
      <Pressable
        onPress={() => onPick(v)}
        accessibilityRole="radio"
        accessibilityState={{ checked: on }}
        accessibilityLabel={`${label}: ${text}`}
        style={[
          styles.chip,
          {
            borderColor: on ? theme.text : theme.border,
            backgroundColor: on ? theme.backgroundSelected : "transparent",
          },
        ]}
      >
        <ThemedText type={on ? "smallBold" : "small"} numberOfLines={1}>
          {text}
        </ThemedText>
      </Pressable>
    );
  };
  return (
    <View
      style={styles.pick}
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
    >
      <ThemedText type="small" themeColor="textSecondary">
        {label}
      </ThemedText>
      <View style={styles.chips}>
        {chip("mine", a)}
        {chip("other", b)}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  buttons: { gap: Spacing.two },
  dim: { opacity: 0.55 },
  sideHead: { flexDirection: "row", alignItems: "center", gap: Spacing.two },
  avatar: { width: 44, height: 44, borderRadius: 22 },
  initial: { alignItems: "center", justifyContent: "center" },
  pick: { gap: Spacing.one, marginTop: Spacing.two },
  chips: { flexDirection: "row", gap: Spacing.two },
  chip: {
    flex: 1,
    minHeight: 44,
    borderWidth: 1,
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.two,
    justifyContent: "center",
  },
  agree: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.two,
    minHeight: 44,
  },
  box: { width: 22, height: 22, borderRadius: 4, borderWidth: 2 },
});
