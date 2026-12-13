import * as Crypto from 'expo-crypto';
import { router, Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Dot } from '@/components/auction';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { askSignIn } from '@/components/live-panel';
import { Segmented, Stepper, SwitchRow, TextField } from '@/components/inputs';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useSession } from '@/lib/auth';
import { createAuction, errorText, myQuota, weekText } from '@/lib/auctionApi';
import { saveDesk } from '@/lib/auctionStore';
import { digits, emptyForm, formSettings, formTeams, formWhy, nextColor, PURSE_CHIPS, SIGN_IN_COPY, type Form } from '@/shared/auction/draft';
import { monthText, quotaLine, type Quota } from '@/shared/auction/quota';
import { money } from '@/shared/auction/rules';
import { MAX_SQUAD, MAX_TEAMS, MIN_TEAMS, TEAM_COLORS, TEAM_MAX } from '@/shared/auction/types';

/**
 * Start an auction (website /auction/new, components/auction/AuctionCreate.tsx):
 * a name, the teams, the purse, squad sizes, the base price, how bids come
 * in and the clock. The server checks it all (settingsWhy, formWhy are the
 * website's own checks). Needs Google sign-in: the auction is kept with the
 * account. This phone makes the secret that runs the desk and keeps it.
 * Bid steps follow the base price as the website suggests them; the
 * auction day, logo and a linked tournament are set on tapturf.in.
 */

export default function NewAuctionScreen() {
  const theme = useTheme();
  const session = useSession();
  const [f, setF] = useState<Form>(emptyForm);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [quota, setQuota] = useState<Quota | null>(null);
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((p) => ({ ...p, [k]: v }));

  const signedIn = !!session;
  useEffect(() => {
    if (!signedIn) return;
    let live = true;
    myQuota().then((q) => {
      if (live) setQuota(q);
    });
    return () => {
      live = false;
    };
  }, [signedIn]);

  const why = formWhy(f);
  const s = formSettings(f);

  const create = async () => {
    setError(null);
    if (why) {
      setError(errorText('bad', why));
      return;
    }
    if (!session && !(await askSignIn())) return;
    setBusy(true);
    const secret = Array.from(Crypto.getRandomBytes(32), (b) => b.toString(16).padStart(2, '0')).join('');
    const r = await createAuction({ secret, name: f.name.trim(), settings: s, teams: formTeams(f) });
    setBusy(false);
    const b = r.body as { code?: string; error?: string; field?: string; next?: number; limit?: number };
    if (typeof b.code === 'string') {
      await saveDesk(b.code, secret, f.name.trim());
      router.replace({ pathname: '/auction/[code]/manage', params: { code: b.code } });
      return;
    }
    if (b.error === 'week') setError(weekText(b.next));
    else if (b.error === 'month') setError(monthText(b.next, b.limit));
    else if (b.error === 'login') setError('TapTurf did not accept this sign-in. Sign out and sign in again. If it keeps happening, tell us from Settings, Help and feedback.');
    else setError(errorText(b.error as never, b.field));
  };

  const team = (i: number, patch: Partial<Form['teams'][number]>) =>
    set(
      'teams',
      f.teams.map((t, j) => (j === i ? { ...t, ...patch } : t)),
    );

  return (
    <Screen>
      <Stack.Screen options={{ title: 'New auction' }} />
      <ThemedText type="small" themeColor="textSecondary">
        {session ? SIGN_IN_COPY.kept : SIGN_IN_COPY.why}
      </ThemedText>
      {quota ? (
        <ThemedText type="small" themeColor="textSecondary">
          {quotaLine(quota)}
        </ThemedText>
      ) : null}
      <TextField label="Auction name" value={f.name} onChangeText={(v) => set('name', v)} maxLength={60} placeholder="Sunday Premier League auction" />

      <ThemedText type="smallBold">Teams</ThemedText>
      {f.teams.map((t, i) => (
        <Card key={i}>
          <View style={styles.row}>
            <View style={styles.flex}>
              <TextField label={`Team ${i + 1}`} value={t.name} onChangeText={(v) => team(i, { name: v })} maxLength={TEAM_MAX} />
            </View>
            {f.teams.length > MIN_TEAMS ? (
              <Pressable
                onPress={() =>
                  set(
                    'teams',
                    f.teams.filter((_, j) => j !== i),
                  )
                }
                accessibilityRole="button"
                accessibilityLabel={`Remove team ${i + 1}`}
                style={styles.remove}>
                <ThemedText style={{ color: theme.danger }}>Remove</ThemedText>
              </Pressable>
            ) : null}
          </View>
          <TextField label="Owner (optional)" value={t.owner} onChangeText={(v) => team(i, { owner: v })} maxLength={40} />
          <View style={styles.colors}>
            {TEAM_COLORS.slice(0, 8).map((c) => (
              <Pressable key={c} onPress={() => team(i, { color: c })} accessibilityRole="button" accessibilityLabel={`Colour ${c}`} style={[styles.swatch, t.color === c && { borderColor: theme.text }]}>
                <Dot color={c} size={20} />
              </Pressable>
            ))}
          </View>
        </Card>
      ))}
      {f.teams.length < MAX_TEAMS ? (
        <View style={styles.row}>
          <Button label="Add a team" variant="secondary" onPress={() => set('teams', [...f.teams, { name: '', owner: '', color: nextColor(f.teams.map((t) => t.color)) }])} />
        </View>
      ) : null}

      <ThemedText type="smallBold">Money</ThemedText>
      <Segmented
        options={[
          { value: 'points', label: 'Points' },
          { value: 'rupees', label: 'Rupees (virtual)' },
        ]}
        value={f.unit}
        onChange={(v) => set('unit', v)}
      />
      <TextField label="Each team's purse" value={f.purse} onChangeText={(v) => set('purse', digits(v))} keyboardType="number-pad" hint={money(Number(f.purse) || 0, f.unit)} />
      <View style={styles.chips}>
        {PURSE_CHIPS.map((p) => (
          <Pressable key={p} onPress={() => set('purse', String(p))} style={[styles.chip, { backgroundColor: theme.backgroundSelected }]} accessibilityRole="button">
            <ThemedText type="small">{money(p, f.unit)}</ThemedText>
          </Pressable>
        ))}
      </View>
      <TextField
        label="Base price of a player"
        value={f.basePrice}
        onChangeText={(v) => set('basePrice', digits(v))}
        keyboardType="number-pad"
        hint={`Bids go up by ${s.steps.map((x) => money(x.by, f.unit)).join(', then ')}`}
      />

      <ThemedText type="smallBold">Squads</ThemedText>
      <Stepper label="Fewest players a team" value={f.minSquad} min={1} max={f.maxSquad} onChange={(v) => set('minSquad', v ?? 1)} />
      <Stepper label="Most players a team" value={f.maxSquad} min={f.minSquad} max={MAX_SQUAD} onChange={(v) => set('maxSquad', v ?? f.minSquad)} />

      <ThemedText type="smallBold">Bids</ThemedText>
      <Segmented
        options={[
          { value: 'room', label: 'Called in the room' },
          { value: 'online', label: "From owners' phones" },
        ]}
        value={f.mode}
        onChange={(v) => set('mode', v)}
      />
      <View style={styles.row}>
        <View style={styles.flex}>
          <TextField label="Clock for a player (s)" value={f.timer} onChangeText={(v) => set('timer', digits(v, 3))} keyboardType="number-pad" />
        </View>
        <View style={styles.flex}>
          <TextField label="After each bid (s)" value={f.bidTimer} onChangeText={(v) => set('bidTimer', digits(v, 3))} keyboardType="number-pad" />
        </View>
      </View>
      <SwitchRow label="The clock sells the player by itself" value={s.autoSell} onChange={(v) => set('autoSell', v)} />
      <SwitchRow label="Players can register on a link" value={f.registration} onChange={(v) => set('registration', v)} />

      {why ? (
        <ThemedText type="small" themeColor="textSecondary">
          {errorText('bad', why)}
        </ThemedText>
      ) : null}
      {error ? <ThemedText style={{ color: theme.danger }}>{error}</ThemedText> : null}
      <View style={styles.row}>
        <Button label={busy ? 'Creating...' : session ? 'Create auction' : SIGN_IN_COPY.button} onPress={create} disabled={busy || !!why} />
      </View>
      <ThemedText type="small" themeColor="textSecondary">
        Nothing is paid on TapTurf: purses and prices are only for the auction.
      </ThemedText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: Spacing.two },
  flex: { flex: 1 },
  remove: { paddingVertical: 14 },
  colors: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  swatch: { padding: 3, borderRadius: 16, borderWidth: 2, borderColor: 'transparent' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  chip: { borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
});
