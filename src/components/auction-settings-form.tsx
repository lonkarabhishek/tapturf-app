import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { Button } from "@/components/button";
import { Card } from "@/components/card";
import { Segmented, Stepper, SwitchRow, TextField } from "@/components/inputs";
import { ThemedText } from "@/components/themed-text";
import { Spacing } from "@/constants/theme";
import { useTheme } from "@/hooks/use-theme";
import { errorText } from "@/lib/auctionApi";
import {
  money,
  settingsWhy,
  stepsFor,
  teamMoney,
} from "@/shared/auction/rules";
import {
  MAX_SQUAD,
  MAX_TIMER,
  MIN_TIMER,
  NAME_MAX,
  type Auction,
  type AutoNext,
  type Mode,
  type Op,
  type Settings,
  type Step,
} from "@/shared/auction/types";

/**
 * The desk's settings in the app: the website's Settings tab
 * (components/auction/desk/SettingsTab.tsx) as one form saved whole with
 * the same op ({ op: "settings", name, settings, purseAll? }); the server
 * checks it all again. The day, the unit and the linked tournament are
 * sent back exactly as they are. Bid steps: kept, or the website's
 * suggestion for the base price. The logo stays on tapturf.in.
 */

type Draft = {
  name: string;
  purse: string;
  purseAll: boolean;
  basePrice: string;
  minSquad: number;
  maxSquad: number;
  timer: number;
  bidTimer: number;
  mode: Mode;
  autoSell: boolean;
  autoNext: AutoNext;
  registration: boolean;
  steps: Step[];
};

const draftOf = (a: Auction): Draft => ({
  name: a.name,
  purse: String(a.settings.purse),
  purseAll: false,
  basePrice: String(a.settings.basePrice),
  minSquad: a.settings.minSquad,
  maxSquad: a.settings.maxSquad,
  timer: a.settings.timer,
  bidTimer: a.settings.bidTimer,
  mode: a.settings.mode,
  autoSell: a.settings.autoSell,
  autoNext: a.settings.autoNext,
  registration: a.settings.registration,
  steps: a.settings.steps,
});

const amount = (s: string) => (/^\d{1,11}$/.test(s) ? Number(s) : NaN);

/** The website's words for each reason (SettingsTab.tsx whyOf). */
function whyText(why: string, team?: string): string {
  switch (why) {
    case "name":
      return "Give the auction a name.";
    case "purse":
      return "Give each team a starting purse: a whole number, 1 or more.";
    case "basePrice":
      return "The base price is a whole number from 1 up to the purse.";
    case "spent":
      return `${team ?? "A team"} has already spent more than that, so every purse can't be set to it.`;
    case "squad":
      return `Squad sizes go from 1 to ${MAX_SQUAD}, and the maximum can't be less than the minimum.`;
    case "timer":
      return `Each clock is ${MIN_TIMER} to ${MAX_TIMER} seconds.`;
    default:
      return errorText("bad", why);
  }
}

export function AuctionSettingsForm({
  auction: a,
  busy,
  run,
}: {
  auction: Auction;
  busy: boolean;
  run: (op: Op, after?: () => void) => Promise<boolean>;
}) {
  const theme = useTheme();
  const [d, setD] = useState<Draft>(() => draftOf(a));
  const [tried, setTried] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  const done = a.status === "done";
  const unit = a.settings.unit;
  const edit = (p: Partial<Draft>) => {
    setD((x) => ({ ...x, ...p }));
    setSaved(null);
  };

  const name = d.name.replace(/\s+/g, " ").trim();
  const settings: Settings = {
    ...a.settings,
    purse: amount(d.purse),
    basePrice: amount(d.basePrice),
    minSquad: d.minSquad,
    maxSquad: d.maxSquad,
    timer: d.timer,
    bidTimer: d.bidTimer,
    mode: d.mode,
    autoSell: d.autoSell,
    autoNext: d.autoNext,
    registration: d.registration,
    steps: d.steps,
  };
  const overspent =
    d.purseAll && !Number.isNaN(settings.purse)
      ? a.teams.find(
          (t) => teamMoney(t, a.players, a.settings).spent > settings.purse,
        )
      : undefined;
  const why = !name
    ? "name"
    : (settingsWhy(settings) ?? (overspent ? "spent" : null));
  const dirty = JSON.stringify(d) !== JSON.stringify(draftOf(a));

  const save = async () => {
    if (why) {
      setTried(true);
      return;
    }
    const ok = await run({
      op: "settings",
      name,
      settings,
      ...(d.purseAll ? { purseAll: true } : {}),
    });
    if (ok) {
      setTried(false);
      setSaved(
        d.purseAll
          ? "Settings saved. Every team's purse was set."
          : "Settings saved.",
      );
      setD((x) => ({ ...x, purseAll: false }));
    }
  };

  if (done) {
    return (
      <Card>
        <ThemedText type="smallBold">Settings</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          This auction is finished, so its settings can&apos;t change.
        </ThemedText>
      </Card>
    );
  }

  const base = amount(d.basePrice);
  return (
    <Card style={styles.gap}>
      <ThemedText type="smallBold">Settings</ThemedText>
      <TextField
        label="Auction name"
        value={d.name}
        onChangeText={(v) => edit({ name: v })}
        maxLength={NAME_MAX}
      />
      <TextField
        label="Each team's starting purse"
        value={d.purse}
        onChangeText={(v) => edit({ purse: v.replace(/[^0-9]/g, "") })}
        keyboardType="number-pad"
        hint={
          Number.isNaN(amount(d.purse))
            ? undefined
            : money(amount(d.purse), unit)
        }
      />
      <SwitchRow
        label="Give every team this purse"
        value={d.purseAll}
        onChange={(v) => edit({ purseAll: v })}
      />
      <ThemedText type="small" themeColor="textSecondary">
        {d.purseAll
          ? "Saving gives all the teams this purse, whatever they have now."
          : "Left off, teams keep the purses they have and only new teams start with this. One team’s purse is changed on Teams."}
      </ThemedText>
      <TextField
        label="Base price"
        value={d.basePrice}
        onChangeText={(v) => edit({ basePrice: v.replace(/[^0-9]/g, "") })}
        keyboardType="number-pad"
        hint={Number.isNaN(base) ? undefined : money(base, unit)}
      />
      <View style={styles.gapSmall}>
        <ThemedText type="small" themeColor="textSecondary">
          {`Bids go up by ${d.steps.map((s) => money(s.by, unit) + (s.upTo !== null ? ` up to ${money(s.upTo, unit)}` : "")).join(", then ")}.`}
        </ThemedText>
        {!Number.isNaN(base) && base > 0 ? (
          <Button
            label="Suggest bid steps for this base price"
            variant="secondary"
            onPress={() => edit({ steps: stepsFor(base) })}
          />
        ) : null}
      </View>
      <Stepper
        label="Fewest players a team"
        value={d.minSquad}
        min={1}
        max={d.maxSquad}
        onChange={(v) => edit({ minSquad: v ?? 1 })}
      />
      <Stepper
        label="Most players a team"
        value={d.maxSquad}
        min={d.minSquad}
        max={MAX_SQUAD}
        onChange={(v) => edit({ maxSquad: v ?? d.minSquad })}
      />
      <TextField
        label="Clock when a player comes up (seconds)"
        value={String(d.timer)}
        onChangeText={(v) =>
          edit({ timer: Number(v.replace(/[^0-9]/g, "").slice(0, 3)) || 0 })
        }
        keyboardType="number-pad"
      />
      <TextField
        label="Clock after each bid (seconds)"
        value={String(d.bidTimer)}
        onChangeText={(v) =>
          edit({ bidTimer: Number(v.replace(/[^0-9]/g, "").slice(0, 3)) || 0 })
        }
        keyboardType="number-pad"
      />
      <SwitchRow
        label="The clock closes each player by itself"
        value={d.autoSell}
        onChange={(v) => edit({ autoSell: v })}
      />
      <ThemedText type="small" themeColor="textSecondary">
        {d.autoSell
          ? "At zero the player is sold to the highest bid, or goes unsold with none."
          : "Off: at zero nothing happens until you say sold or unsold."}
      </ThemedText>
      <ThemedText type="smallBold">How bids arrive</ThemedText>
      <Segmented<Mode>
        options={[
          { value: "room", label: "In the room" },
          { value: "online", label: "From phones" },
        ]}
        value={d.mode}
        onChange={(v) => edit({ mode: v })}
      />
      <ThemedText type="small" themeColor="textSecondary">
        {d.mode === "room"
          ? "Owners call out or raise a paddle, and the desk records each bid."
          : "Each owner bids on their own link. The desk can still record bids."}
      </ThemedText>
      <ThemedText type="smallBold">Next player</ThemedText>
      <Segmented<AutoNext>
        options={[
          { value: "off", label: "I choose" },
          { value: "order", label: "List order" },
          { value: "random", label: "Random" },
        ]}
        value={d.autoNext}
        onChange={(v) => edit({ autoNext: v })}
      />
      <SwitchRow
        label={
          d.registration
            ? "The registration link is open"
            : "The registration link is closed"
        }
        value={d.registration}
        onChange={(v) => edit({ registration: v })}
      />
      {tried && why ? (
        <ThemedText
          type="small"
          style={{ color: theme.danger }}
          accessibilityRole="alert"
        >
          {whyText(why, overspent?.name)}
        </ThemedText>
      ) : null}
      {saved ? <ThemedText type="small">{saved}</ThemedText> : null}
      <Button
        label="Save settings"
        onPress={() => void save()}
        disabled={!dirty || busy}
        loading={busy}
      />
      {dirty ? (
        <Button
          label="Undo my changes"
          variant="secondary"
          onPress={() => setD(draftOf(a))}
          disabled={busy}
        />
      ) : null}
      <ThemedText type="small" themeColor="textSecondary">
        The auction day, the linked tournament and the logo are changed on
        tapturf.in for now.
      </ThemedText>
    </Card>
  );
}

const styles = StyleSheet.create({
  gap: { gap: Spacing.three },
  gapSmall: { gap: Spacing.two },
});
