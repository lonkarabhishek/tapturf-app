import * as Crypto from "expo-crypto";
import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  Alert,
  Platform,
  Pressable,
  Share,
  StyleSheet,
  View,
} from "react-native";

import {
  Block,
  Dot,
  Feed,
  PlayerLine,
  SoundButton,
  Teams,
  playerOf,
} from "@/components/auction";
import { Button } from "@/components/button";
import { Card } from "@/components/card";
import { askSignIn } from "@/components/live-panel";
import { Segmented, SwitchRow, TextField } from "@/components/inputs";
import { Loading, Notice } from "@/components/notice";
import { Screen } from "@/components/screen";
import { ThemedText } from "@/components/themed-text";
import { Spacing } from "@/constants/theme";
import { useTheme } from "@/hooks/use-theme";
import { haptic } from "@/lib/haptics";
import { useSession } from "@/lib/auth";
import { act, claim, errorText, readManage, setListed } from "@/lib/auctionApi";
import { LISTED_COPY, listedLine } from "@/shared/auction/browse";
import { deskSecret, forgetDesk, saveDesk } from "@/lib/auctionStore";
import { AuctionSettingsForm } from "@/components/auction-settings-form";
import { TeamSheet, type TeamSave } from "@/components/auction-team-sheet";
import { OwnerTagField } from "@/components/owner-tag-field";
import type { PlayerHit } from "@/lib/gameEdit";
import { useSound, useStageSounds } from "@/lib/auctionSound";
import { useAuction } from "@/lib/useAuction";
import { bidChoices, bidCheck, money, totals } from "@/shared/auction/rules";
import {
  AUCTION_CODE_RE,
  MAX_TEAMS,
  PLAYER_MAX,
  ROLE_LABEL,
  ROLES,
  type Manage,
  type Op,
  type Role,
} from "@/shared/auction/types";

/**
 * The organiser's desk (website /auction/<code>/manage): what only the phone
 * holding the auction's secret can do. Every change is one PATCH (the
 * website's act), answered with the auction as it is after it. The secret
 * was made on this phone when the auction was created here; an auction made
 * on another device is taken over by signing in with the account it is kept
 * with (claim), as on the website. Settings, logos, photos, sheets and
 * pre-selected players are managed on tapturf.in for now. Settings: components/auction-settings-form.tsx.
 */

type Tab = "live" | "players" | "teams" | "settings";
const TABS: { value: Tab; label: string }[] = [
  { value: "live", label: "Live" },
  { value: "players", label: "Players" },
  { value: "teams", label: "Teams" },
  { value: "settings", label: "Settings" },
];
const KEEP_AWAKE = "auction-desk";
type RoleChoice = Role | "none";
const ROLE_OPTIONS: { value: RoleChoice; label: string }[] = [
  { value: "none", label: "Any" },
  ...ROLES.map((r) => ({
    value: r as RoleChoice,
    label: ROLE_LABEL[r]
      .replace("Wicketkeeper", "Keeper")
      .replace("All-rounder", "All-round"),
  })),
];
const site = (code: string, page = "") =>
  `https://www.tapturf.in/auction/${code}${page}`;

export default function AuctionDeskScreen() {
  const theme = useTheme();
  const { code } = useLocalSearchParams<{ code: string }>();
  const ok = !!code && AUCTION_CODE_RE.test(code);
  const { view: live, gone, take, read, now } = useAuction(ok ? code : null);
  const sound = useSound();
  useStageSounds(live, now, sound.play);
  const session = useSession();
  const [secret, setSecret] = useState<string | null | undefined>(undefined);
  const [manage, setManage] = useState<Manage | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("live");
  const [busy, setBusy] = useState(false);
  const [team, setTeam] = useState<number | null>(null);
  const [pName, setPName] = useState("");
  const [pTag, setPTag] = useState<PlayerHit | null>(null);
  const [pRole, setPRole] = useState<RoleChoice>("none");
  const [pBase, setPBase] = useState("");
  const [search, setSearch] = useState("");
  // The team being edited in the sheet: its id, 'new' for Add a team, or null when closed.
  const [editing, setEditing] = useState<number | "new" | null>(null);

  useEffect(() => {
    if (!ok) return;
    let on = true;
    deskSecret(code).then((s) => {
      if (on) setSecret(s);
    });
    return () => {
      on = false;
    };
  }, [code, ok]);

  const loadManage = useCallback(async () => {
    if (!secret) return;
    const m = await readManage(code, secret);
    if (typeof m === "string") setProblem(errorText(m));
    else {
      setManage(m);
      take(m.view);
      setProblem(null);
    }
  }, [code, secret, take]);

  useEffect(() => {
    if (!secret) return;
    const t = setTimeout(() => void loadManage(), 0);
    return () => clearTimeout(t);
  }, [secret, loadManage]);

  const a = live ?? manage?.view ?? null;
  const running = a?.status === "live";
  useEffect(() => {
    if (!running) return;
    activateKeepAwakeAsync(KEEP_AWAKE).catch(() => {});
    return () => {
      deactivateKeepAwake(KEEP_AWAKE).catch(() => {});
    };
  }, [running]);

  const run = async (op: Op, after?: () => void): Promise<boolean> => {
    if (!secret || busy) return false;
    setBusy(true);
    const r = await act(code, secret, op);
    setBusy(false);
    if (r.view) take(r.view);
    if (r.ok) {
      if (r.manage) setManage(r.manage);
      else if (
        op.op === "approve" ||
        op.op === "reject" ||
        op.op === "team_token"
      )
        void loadManage();
      if (op.op === "sold" || op.op === "finish") haptic.celebrate();
      else if (op.op === "unsold") haptic.warning();
      else haptic.tap();
      after?.();
      return true;
    }
    Alert.alert("Not done", errorText(r.error, r.field));
    return false;
  };
  const confirm = (
    title: string,
    body: string,
    yes: string,
    op: Op,
    after?: () => void,
  ) => {
    // React Native's Alert has no buttons on the web: the browser's own confirm there.
    if (Platform.OS === "web") {
      if (globalThis.confirm?.(`${title}\n${body}`)) void run(op, after);
      return;
    }
    Alert.alert(title, body, [
      { text: "Cancel", style: "cancel" },
      { text: yes, style: "destructive", onPress: () => void run(op, after) },
    ]);
  };

  /** Saves the team sheet: the team itself, then its owner's tag and "also plays", each its own change (as the website's desk does). */
  const saveTeam = async (
    id: number | null,
    s: TeamSave,
  ): Promise<string | null> => {
    if (!secret) return "This phone is not running this auction.";
    const r = await act(
      code,
      secret,
      id === null
        ? { op: "team_add", ...s.input }
        : { op: "team_edit", id, ...s.input, purse: s.input.purse ?? 0 },
    );
    if (r.view) take(r.view);
    if (!r.ok)
      return r.error === "purse"
        ? "This team has already spent more than that (a leading bid on the player on the block counts), so its purse can't be that low."
        : r.error === "taken"
          ? "Another team already has that name or colour."
          : errorText(r.error, r.field);
    const tid =
      id ??
      r.view?.teams.find(
        (t) => t.name.toLowerCase() === s.input.name.toLowerCase(),
      )?.id ??
      null;
    const was = id !== null ? (manage?.owners[String(id)] ?? null) : null;
    const playsWas =
      id !== null ? (manage?.ownerPlays.includes(id) ?? false) : false;
    const problems: string[] = [];
    if (tid !== null && s.tag !== was) {
      const t = await act(code, secret, {
        op: "team_tag",
        id: tid,
        username: s.tag,
      });
      if (!t.ok)
        problems.push(
          t.error === "taken"
            ? `@${s.tag} is already another team's owner in this auction, so the tag wasn't saved.`
            : t.error === "bad" && s.tag
              ? `@${s.tag} can't be tagged right now: their profile isn't public.`
              : "The owner's tag couldn't be saved right now.",
        );
    }
    if (tid !== null && s.plays !== playsWas) {
      const o = await act(code, secret, {
        op: "team_owner_plays",
        id: tid,
        plays: s.plays,
      });
      if (!o.ok)
        problems.push("Whether the owner plays couldn't be saved right now.");
    }
    haptic.tap();
    await loadManage();
    return problems.length ? `The team was saved. ${problems.join(" ")}` : null;
  };

  const takeOver = async () => {
    if (!session && !(await askSignIn())) return;
    const fresh = Array.from(Crypto.getRandomBytes(32), (b) =>
      b.toString(16).padStart(2, "0"),
    ).join("");
    const r = await claim(code, fresh);
    if (r === "ok") {
      await saveDesk(code, fresh, live?.name ?? "");
      setSecret(fresh);
    } else if (r === "login") {
      Alert.alert(
        "Sign-in not accepted",
        "Sign out and sign in again. If it keeps happening, tell us from Settings, Help and feedback.",
      );
    } else {
      Alert.alert("Could not take over", errorText(r));
    }
  };

  if (!ok || gone) {
    return (
      <Screen>
        <Stack.Screen options={{ title: "Run auction" }} />
        <Notice title="Auction not found" body="It may have been taken down." />
      </Screen>
    );
  }
  if (secret === undefined) {
    return (
      <Screen>
        <Stack.Screen options={{ title: "Run auction" }} />
        <Loading kind="page" />
      </Screen>
    );
  }
  if (!secret || problem?.startsWith("This phone can't")) {
    return (
      <Screen>
        <Stack.Screen options={{ title: "Run auction" }} />
        <Card>
          <ThemedText type="smallBold">
            This phone does not run this auction yet
          </ThemedText>
          <ThemedText type="small">
            An auction is run from the phone or computer that created it. If you
            created it, sign in with the same Google account to run it from this
            phone too.
          </ThemedText>
        </Card>
        <View style={styles.row}>
          <Button label="Sign in and run it here" onPress={takeOver} />
        </View>
      </Screen>
    );
  }
  if (!a) {
    return (
      <Screen>
        <Stack.Screen options={{ title: "Run auction" }} />
        {problem ? (
          <Notice
            title="Could not open the desk"
            body={problem}
            onRetry={loadManage}
          />
        ) : (
          <Loading kind="page" />
        )}
      </Screen>
    );
  }

  const t = totals(a);
  const lot = a.lot;
  const lotPlayer = lot ? playerOf(a, lot.player) : null;
  const choices = lot ? bidChoices(a, lot) : [];
  const chosen = team != null ? a.teams.find((x) => x.id === team) : undefined;
  const upcoming = a.players.filter(
    (p) =>
      p.status === "upcoming" &&
      (!search.trim() ||
        p.name.toLowerCase().includes(search.trim().toLowerCase())),
  );
  const unsold = a.players.filter((p) => p.status === "unsold");
  const pending = (manage?.pending ?? []).filter((w) => w.status === "pending");

  return (
    <Screen
      onRefresh={() => {
        void read();
        void loadManage();
      }}
    >
      <Stack.Screen options={{ title: "Run auction" }} />
      <ThemedText type="subtitle">{a.name}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {a.status === "setup"
          ? "Getting ready"
          : a.status === "live"
            ? a.paused
              ? "Live · paused"
              : "Live"
            : a.status === "done"
              ? "Finished"
              : "Taken down"}{" "}
        · {t.players} players · {t.upcoming} to go ·{" "}
        {a.settings.mode === "room"
          ? "bids called in the room"
          : "bids from owners' phones"}
      </ThemedText>
      <Segmented options={TABS} value={tab} onChange={setTab} />
      <SoundButton on={sound.on} toggle={sound.toggle} />

      {tab === "live" ? (
        <>
          {a.status === "setup" ? (
            <Card>
              <ThemedText type="smallBold">Ready to start?</ThemedText>
              <ThemedText type="small">
                {t.players} players on the list, {a.teams.length} teams. Add
                players on the Players tab, and send each owner their bid link
                from Teams & links.
              </ThemedText>
              <View style={styles.row}>
                <Button
                  label="Start the auction"
                  onPress={() =>
                    confirm(
                      "Start the auction?",
                      "Followers will see it go live.",
                      "Start",
                      { op: "start" },
                    )
                  }
                  disabled={busy || t.players === 0}
                />
              </View>
            </Card>
          ) : null}

          {a.status !== "setup" ? <Block a={a} now={now} /> : null}

          {running && lot && lotPlayer ? (
            <Card>
              <ThemedText type="smallBold">Record a bid</ThemedText>
              <View style={styles.wrap}>
                {a.teams.map((x) => {
                  const leads = lot.team === x.id;
                  return (
                    <Pressable
                      key={x.id}
                      onPress={() => setTeam(x.id)}
                      accessibilityRole="button"
                      accessibilityState={{ selected: team === x.id }}
                      style={[
                        styles.teamChip,
                        {
                          borderColor:
                            team === x.id ? theme.text : "transparent",
                          backgroundColor: theme.backgroundSelected,
                          opacity: leads ? 0.5 : 1,
                        },
                      ]}
                    >
                      <Dot color={x.color} />
                      <ThemedText type="small">{x.short || x.name}</ThemedText>
                    </Pressable>
                  );
                })}
              </View>
              <View style={styles.row}>
                {choices.map((c) => (
                  <Button
                    key={c}
                    label={money(c, a.settings.unit)}
                    variant="secondary"
                    onPress={() =>
                      chosen
                        ? void run({
                            op: "bid",
                            player: lotPlayer.id,
                            team: chosen.id,
                            amount: c,
                          })
                        : Alert.alert(
                            "Pick a team",
                            "Tap the team that called this bid first.",
                          )
                    }
                    disabled={
                      busy || !chosen || bidCheck(a, chosen, c, now) !== "ok"
                    }
                  />
                ))}
              </View>
              {chosen &&
              choices[0] &&
              bidCheck(a, chosen, choices[0], now) !== "ok" &&
              bidCheck(a, chosen, choices[0], now) !== "low" ? (
                <ThemedText type="small" themeColor="textSecondary">
                  {errorText(bidCheck(a, chosen, choices[0], now) as never)}
                </ThemedText>
              ) : null}
              <View style={styles.row}>
                <Button
                  label={
                    lot.bid != null
                      ? `Sold for ${money(lot.bid, a.settings.unit)}`
                      : "Sold"
                  }
                  onPress={() =>
                    void run({ op: "sold", player: lotPlayer.id }, () =>
                      setTeam(null),
                    )
                  }
                  disabled={busy || lot.bid == null}
                />
                <Button
                  label="Unsold"
                  variant="secondary"
                  onPress={() =>
                    // With a bid on the table, Unsold throws it away: ask first. With none, it is the usual next step.
                    lot.bid != null
                      ? confirm(
                          "Mark unsold?",
                          `The bid of ${money(lot.bid, a.settings.unit)} will be dropped.`,
                          "Unsold",
                          { op: "unsold", player: lotPlayer.id },
                          () => setTeam(null),
                        )
                      : void run({ op: "unsold", player: lotPlayer.id }, () =>
                          setTeam(null),
                        )
                  }
                  disabled={busy}
                />
              </View>
              <View style={styles.row}>
                <Button
                  label="+10 s"
                  variant="secondary"
                  onPress={() => void run({ op: "extend", seconds: 10 })}
                  disabled={busy || a.paused}
                />
                <Button
                  label={a.paused ? "Resume" : "Pause"}
                  variant="secondary"
                  onPress={() =>
                    void run({ op: a.paused ? "resume" : "pause" })
                  }
                  disabled={busy}
                />
              </View>
            </Card>
          ) : null}

          {running && !lot ? (
            <Card>
              <ThemedText type="smallBold">Next player</ThemedText>
              <View style={styles.row}>
                <Button
                  label="Draw at random"
                  onPress={() => void run({ op: "draw" })}
                  disabled={busy || t.upcoming === 0}
                />
                <Button
                  label={a.paused ? "Resume" : "Pause"}
                  variant="secondary"
                  onPress={() =>
                    void run({ op: a.paused ? "resume" : "pause" })
                  }
                  disabled={busy}
                />
              </View>
              <TextField
                label="Or pick one"
                value={search}
                onChangeText={setSearch}
                placeholder="Search players"
              />
              {upcoming.slice(0, 30).map((p) => (
                <Pressable
                  key={p.id}
                  onPress={() => void run({ op: "open", player: p.id })}
                  accessibilityRole="button"
                  accessibilityLabel={`Put ${p.name} on the block`}
                >
                  <PlayerLine a={a} p={p} />
                </Pressable>
              ))}
              {t.upcoming === 0 && unsold.length ? (
                <>
                  <ThemedText type="small" themeColor="textSecondary">
                    Everyone has been up. Unsold players can go again:
                  </ThemedText>
                  {unsold.map((p) => (
                    <Pressable
                      key={p.id}
                      onPress={() => void run({ op: "open", player: p.id })}
                      accessibilityRole="button"
                      accessibilityLabel={`Put ${p.name} on the block again`}
                    >
                      <PlayerLine a={a} p={p} />
                    </Pressable>
                  ))}
                </>
              ) : null}
              {t.upcoming === 0 ? (
                <View style={styles.row}>
                  <Button
                    label="Finish the auction"
                    onPress={() =>
                      confirm(
                        "Finish the auction?",
                        "The squads are final.",
                        "Finish",
                        { op: "finish" },
                      )
                    }
                    disabled={busy}
                  />
                </View>
              ) : null}
            </Card>
          ) : null}

          {a.status !== "setup" ? (
            <View style={styles.row}>
              <Button
                label="Undo last"
                variant="secondary"
                onPress={() =>
                  confirm(
                    "Undo the last change?",
                    "The last bid, sale or player on the block is taken back.",
                    "Undo",
                    { op: "undo" },
                  )
                }
                disabled={busy || !a.feed.length}
              />
            </View>
          ) : null}
          <Teams a={a} highlight={lot?.team} />
          <Feed a={a} />
        </>
      ) : null}

      {tab === "players" ? (
        <>
          {pending.length ? (
            <Card>
              <ThemedText type="smallBold">
                Waiting to join ({pending.length})
              </ThemedText>
              {pending.map((w) => (
                <View key={w.id} style={styles.pendingRow}>
                  <View style={styles.flex}>
                    <ThemedText type="small">{w.name}</ThemedText>
                    <ThemedText type="small" themeColor="textSecondary">
                      {[w.role ? ROLE_LABEL[w.role] : null, w.stats.note]
                        .filter(Boolean)
                        .join(" · ") || "No details"}
                    </ThemedText>
                  </View>
                  <Pressable
                    onPress={() => void run({ op: "approve", ids: [w.id] })}
                    hitSlop={6}
                    accessibilityRole="button"
                    accessibilityLabel={`Add ${w.name}`}
                    style={styles.smallBtn}
                  >
                    <ThemedText
                      type="smallBold"
                      style={{ color: theme.primary }}
                    >
                      Add
                    </ThemedText>
                  </Pressable>
                  <Pressable
                    onPress={() =>
                      confirm(
                        `Say no to ${w.name}?`,
                        "They will not be in this auction.",
                        "Say no",
                        { op: "reject", ids: [w.id] },
                      )
                    }
                    hitSlop={6}
                    accessibilityRole="button"
                    accessibilityLabel={`Say no to ${w.name}`}
                    style={styles.smallBtn}
                  >
                    <ThemedText type="small" style={{ color: theme.danger }}>
                      No
                    </ThemedText>
                  </Pressable>
                </View>
              ))}
              {pending.length > 1 ? (
                <View style={styles.row}>
                  <Button
                    label={`Add all ${pending.length}`}
                    variant="secondary"
                    onPress={() =>
                      void run({ op: "approve", ids: pending.map((w) => w.id) })
                    }
                    disabled={busy}
                  />
                </View>
              ) : null}
            </Card>
          ) : null}
          <Card>
            <ThemedText type="smallBold">Add a player</ThemedText>
            <TextField
              label="Name"
              value={pName}
              onChangeText={setPName}
              maxLength={PLAYER_MAX}
            />
            <OwnerTagField
              tag={pTag}
              signedIn={!!session}
              taken={Object.values(manage?.usernames ?? {})}
              label="Tag their TapTurf profile (optional)"
              hint="Their profile is linked from the player on the auction's pages, with their medal. Only people who let others find them show up."
              tagged="tagged"
              onPick={(h) => {
                setPTag(h);
                if (!pName.trim()) setPName(h.name.slice(0, PLAYER_MAX));
              }}
              onClear={() => setPTag(null)}
            />
            <Segmented
              options={ROLE_OPTIONS}
              value={pRole}
              onChange={setPRole}
            />
            <TextField
              label={`Base price (blank: ${money(a.settings.basePrice, a.settings.unit)})`}
              value={pBase}
              onChangeText={(v) => setPBase(v.replace(/[^0-9]/g, ""))}
              keyboardType="number-pad"
            />
            <View style={styles.row}>
              <Button
                label="Add player"
                onPress={() =>
                  void run(
                    {
                      op: "player_add",
                      name: pName.trim(),
                      role: pRole === "none" ? null : pRole,
                      set: null,
                      base: pBase ? Number(pBase) : null,
                      stats: {},
                      username: pTag?.u ?? null,
                    },
                    () => {
                      setPName("");
                      setPTag(null);
                      setPBase("");
                    },
                  )
                }
                disabled={busy || !pName.trim()}
              />
            </View>
          </Card>
          <Card>
            <ThemedText type="smallBold">
              On the list ({a.players.length})
            </ThemedText>
            {a.players.map((p) => (
              <Pressable
                key={p.id}
                onLongPress={() =>
                  p.status === "upcoming"
                    ? confirm(
                        `Remove ${p.name}?`,
                        "They come off the list.",
                        "Remove",
                        { op: "player_remove", id: p.id },
                      )
                    : undefined
                }
                accessibilityHint={
                  p.status === "upcoming" ? "Long press to remove" : undefined
                }
              >
                <PlayerLine a={a} p={p} />
              </Pressable>
            ))}
            <ThemedText type="small" themeColor="textSecondary">
              Long press a player who has not been up yet to remove them.
              Photos, sets and sheets: on tapturf.in.
            </ThemedText>
          </Card>
        </>
      ) : null}

      {tab === "settings" ? (
        <>
          <AuctionSettingsForm auction={a} busy={busy} run={run} />
          {manage?.listed ? (
            <Card>
              <ThemedText type="smallBold">{LISTED_COPY.label}</ThemedText>
              <SwitchRow
                label={
                  manage.listed.listed
                    ? "Public: on the Auctions page"
                    : "Private: link only"
                }
                value={manage.listed.listed}
                onChange={async (v) => {
                  if (!secret) return;
                  const saved = await setListed(code, secret, v);
                  if (!saved)
                    return Alert.alert("Not saved", LISTED_COPY.failed);
                  setManage({ ...manage, listed: saved });
                  haptic.tap();
                }}
              />
              <ThemedText type="small" themeColor="textSecondary">
                {listedLine(manage.listed)}
              </ThemedText>
            </Card>
          ) : null}
          <Card style={{ borderColor: theme.danger, borderWidth: 1.5 }}>
            <ThemedText type="smallBold">Take this auction down</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              Removes it for everyone. The watch page, the big screen,
              owners&apos; links and registration all stop showing it.
            </ThemedText>
            <Pressable
              onPress={() =>
                confirm(
                  "Take this auction down?",
                  `${a.name} will be gone for everyone: the watch page, the big screen, every owner's link and the registration link stop showing it. This can't be undone from here.`,
                  "Take it down",
                  { op: "remove" },
                  () => {
                    void forgetDesk(code);
                    router.replace("/auctions");
                  },
                )
              }
              disabled={busy}
              accessibilityRole="button"
              accessibilityLabel="Take this auction down"
              style={[
                styles.takeDown,
                { borderColor: theme.danger, opacity: busy ? 0.5 : 1 },
              ]}
            >
              <ThemedText type="smallBold" style={{ color: theme.danger }}>
                Take it down
              </ThemedText>
            </Pressable>
          </Card>
        </>
      ) : null}

      {tab === "teams" ? (
        <>
          <Card>
            <ThemedText type="smallBold">Links</ThemedText>
            <View style={styles.row}>
              <Button
                label="Share follow link"
                variant="secondary"
                onPress={() =>
                  Share.share({
                    message: `Follow ${a.name} live: ${site(code)}`,
                  }).catch(() => {})
                }
              />
            </View>
            {a.settings.registration ? (
              <View style={styles.row}>
                <Button
                  label="Share registration link"
                  variant="secondary"
                  onPress={() =>
                    Share.share({
                      message: `Put your name in for ${a.name}: ${site(code, "/register")}`,
                    }).catch(() => {})
                  }
                />
              </View>
            ) : null}
          </Card>
          {a.teams.map((x) => {
            const token = manage?.tokens[String(x.id)];
            const link = token ? site(code, `/bid#t=${token}`) : null;
            return (
              <Card key={x.id}>
                <View style={styles.row}>
                  <Dot color={x.color} />
                  <ThemedText type="smallBold" style={styles.flex}>
                    {x.name}
                  </ThemedText>
                  <ThemedText type="small">
                    {money(x.purse, a.settings.unit)}
                  </ThemedText>
                </View>
                {x.owner || manage?.owners[String(x.id)] ? (
                  <ThemedText type="small" themeColor="textSecondary">
                    {`Owner: ${[x.owner, manage?.owners[String(x.id)] ? `@${manage.owners[String(x.id)]}` : null].filter(Boolean).join(" ")}${manage?.ownerPlays.includes(x.id) ? ", also plays" : ""}`}
                  </ThemedText>
                ) : null}
                <View style={styles.row}>
                  <Button
                    label="Edit team, owner and tag"
                    variant="secondary"
                    onPress={() => setEditing(x.id)}
                    disabled={!manage}
                  />
                </View>
                <View style={styles.row}>
                  <Button
                    label="Share owner's bid link"
                    variant="secondary"
                    onPress={() =>
                      link
                        ? Share.share({
                            message: `Your bid link for ${x.name} in ${a.name}. Keep it to yourself: ${link}`,
                          }).catch(() => {})
                        : undefined
                    }
                    disabled={!link}
                  />
                </View>
                <Pressable
                  onPress={() =>
                    confirm(
                      `New link for ${x.name}?`,
                      "The old bid link stops working.",
                      "Make a new one",
                      { op: "team_token", id: x.id },
                    )
                  }
                  accessibilityRole="button"
                >
                  <ThemedText type="small" style={{ color: theme.danger }}>
                    Make a new link (the old one stops working)
                  </ThemedText>
                </Pressable>
              </Card>
            );
          })}
          {a.teams.length < MAX_TEAMS ? (
            <View style={styles.row}>
              <Button
                label="Add a team"
                variant="secondary"
                onPress={() => setEditing("new")}
                disabled={!manage}
              />
            </View>
          ) : null}
          {editing !== null && manage ? (
            <TeamSheet
              a={a}
              team={
                editing === "new"
                  ? null
                  : (a.teams.find((t) => t.id === editing) ?? null)
              }
              tagWas={
                editing === "new"
                  ? null
                  : (manage.owners[String(editing)] ?? null)
              }
              playsWas={
                editing === "new" ? false : manage.ownerPlays.includes(editing)
              }
              signedIn={!!session}
              takenTags={Object.entries(manage.owners)
                .filter(([k]) => k !== String(editing))
                .map(([, u]) => u)}
              onSave={(s) => saveTeam(editing === "new" ? null : editing, s)}
              onRemove={
                editing === "new"
                  ? undefined
                  : () => {
                      const t = a.teams.find((x) => x.id === editing);
                      if (!t) return;
                      confirm(
                        `Remove ${t.name}?`,
                        "The team and its owner link go. A team that has bought players cannot be removed.",
                        "Remove",
                        { op: "team_remove", id: t.id },
                        () => setEditing(null),
                      );
                    }
              }
              onClose={() => setEditing(null)}
            />
          ) : null}
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  takeDown: {
    minHeight: 48,
    borderWidth: 1.5,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: Spacing.four,
    alignSelf: "flex-start",
  },
  row: { flexDirection: "row", alignItems: "center", gap: Spacing.two },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.two },
  flex: { flex: 1 },
  teamChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 2,
  },
  pendingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.two,
    paddingVertical: 4,
  },
  smallBtn: {
    paddingHorizontal: 12,
    minHeight: 44,
    minWidth: 44,
    alignItems: "center",
    justifyContent: "center",
  },
});
