import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useState } from "react";
import { Platform, Share, StyleSheet, View } from "react-native";

import { Button } from "@/components/button";
import { Sheet } from "@/components/filter-bar";
import { MEDAL_BY_ID, MedalCoin } from "@/components/medal";
import { ThemedText } from "@/components/themed-text";
import { API_BASE } from "@/config";
import { Spacing } from "@/constants/theme";
import { useTheme } from "@/hooks/use-theme";
import { haptic } from "@/lib/haptics";
import { profileUrl } from "@/lib/profile";

/**
 * One medal, big, with what it is and how it was earned (or what it still
 * takes), and two ways to show it off: "Share this medal" (a line and the
 * profile link through the phone's share sheet) and "Flaunt all my medals"
 * (the website's story picture, GET /api/og/medals/<username>, saved to the
 * app's cache and handed to the share sheet). The picture is made by the
 * website only for a public profile with a username; the app never changes
 * any setting, it only says where to change it.
 */

export type MedalInfo = {
  id: string;
  earned: boolean;
  earnedOn?: string | null;
  need?: string;
  progress?: number;
};

const shortDay = (iso: string) => {
  const d = new Date(`${iso.slice(0, 10)}T12:00:00`);
  return Number.isNaN(d.getTime())
    ? ""
    : d.toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      });
};

export function MedalSheet({
  medal,
  username,
  onClose,
}: {
  medal: MedalInfo | null;
  username: string | null;
  onClose: () => void;
}) {
  const theme = useTheme();
  const def = medal ? MEDAL_BY_ID.get(medal.id) : undefined;
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  const close = () => {
    setProblem("");
    onClose();
  };

  const shareOne = () => {
    if (!def) return;
    const link = username ? `\n${profileUrl(username)}` : "";
    const line = medal?.earned
      ? `I earned the ${def.name} medal on TapTurf: ${def.blurb}.`
      : `Going for the ${def.name} medal on TapTurf: ${def.blurb}.`;
    haptic.select();
    Share.share({ message: `${line}${link}` }).catch(() => {});
  };

  const flaunt = async () => {
    if (!username) return;
    const url = `${API_BASE}/api/og/medals/${encodeURIComponent(username.toLowerCase())}`;
    setProblem("");
    if (Platform.OS === "web") {
      void WebBrowser.openBrowserAsync(url);
      return;
    }
    setBusy(true);
    try {
      const file = await File.downloadFileAsync(
        url,
        new File(Paths.cache, `tapturf-medals-${Date.now()}.png`),
        { idempotent: true },
      );
      if (!(await Sharing.isAvailableAsync())) {
        setProblem(
          "Sharing is not available on this phone. Open the picture on tapturf.in instead.",
        );
        return;
      }
      await Sharing.shareAsync(file.uri, {
        mimeType: "image/png",
        UTI: "public.png",
        dialogTitle: "Flaunt your medals",
      });
    } catch {
      setProblem(
        "Couldn't make your picture. Your profile must be public (“Let others find and tag me” in Edit profile) and you need a connection. Try again.",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet title={def?.name ?? "Medal"} open={!!medal && !!def} onClose={close}>
      {medal && def ? (
        <View style={styles.body}>
          <View style={[styles.coin, medal.earned ? null : styles.dim]}>
            <MedalCoin id={medal.id} size={120} />
          </View>
          <ThemedText style={styles.blurb}>{def.blurb}</ThemedText>
          {medal.earned ? (
            <ThemedText
              type="small"
              themeColor="textSecondary"
              style={styles.center}
            >
              {medal.earnedOn ? `Earned ${shortDay(medal.earnedOn)}` : "Earned"}
              {`  ·  Tier ${def.tier} of 4`}
            </ThemedText>
          ) : (
            <View style={styles.progress}>
              <ThemedText
                type="small"
                themeColor="textSecondary"
                style={styles.center}
              >
                {medal.need || "Not earned yet"}
              </ThemedText>
              {typeof medal.progress === "number" ? (
                <View
                  style={[
                    styles.track,
                    { backgroundColor: theme.backgroundSelected },
                  ]}
                >
                  <View
                    style={[
                      styles.fill,
                      {
                        width: `${Math.round(Math.max(0, Math.min(1, medal.progress)) * 100)}%`,
                        backgroundColor: theme.primary,
                      },
                    ]}
                  />
                </View>
              ) : null}
            </View>
          )}
          <View style={styles.actions}>
            <Button
              label={
                medal.earned ? "Share this medal" : "Share what I am going for"
              }
              onPress={shareOne}
            />
            {username ? (
              <Button
                label={busy ? "Making your picture…" : "Flaunt all my medals"}
                variant="secondary"
                loading={busy}
                onPress={() => void flaunt()}
              />
            ) : (
              <Button
                label="Pick a username for a story picture"
                variant="secondary"
                onPress={() => {
                  close();
                  router.push("/edit-profile");
                }}
              />
            )}
            {username ? (
              <ThemedText
                type="small"
                themeColor="textSecondary"
                style={styles.center}
              >
                A picture sized for an Instagram story. Your share sheet opens:
                pick Instagram, then Story.
              </ThemedText>
            ) : null}
            {problem ? (
              <ThemedText type="small" style={styles.problem}>
                {problem}
              </ThemedText>
            ) : null}
          </View>
        </View>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { alignItems: "stretch", gap: Spacing.two, paddingBottom: Spacing.two },
  coin: { alignSelf: "center", marginVertical: Spacing.two },
  dim: { opacity: 0.4 },
  blurb: { textAlign: "center", fontSize: 17, fontWeight: 700 },
  center: { textAlign: "center" },
  progress: { gap: Spacing.two },
  track: {
    height: 8,
    borderRadius: 4,
    overflow: "hidden",
    marginHorizontal: Spacing.four,
  },
  fill: { height: 8, borderRadius: 4 },
  problem: { textAlign: "center", color: "#E5484D" },
  actions: { gap: Spacing.two, marginTop: Spacing.two },
});
