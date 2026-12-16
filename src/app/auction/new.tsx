import * as Crypto from 'expo-crypto';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Linking, Pressable, StyleSheet, View } from 'react-native';

import { Dot } from '@/components/auction';
import { Button } from '@/components/button';
import { HoldButton } from '@/components/hold-button';
import { Card } from '@/components/card';
import { askSignIn } from '@/components/live-panel';
import { Segmented, Stepper, SwitchRow, TextField } from '@/components/inputs';
import { OwnerTagField } from '@/components/owner-tag-field';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useSession } from '@/lib/auth';
import { act, createAuction, errorText, myQuota, readAuction, weekText } from '@/lib/auctionApi';
import { saveDesk } from '@/lib/auctionStore';
import { addPlayers, formFromAuction, playersFrom } from '@/lib/auctionCopy';
import type { PlayerHit } from '@/lib/gameEdit';
import { digits, emptyForm, formSettings, formTeams, formWhy, nextColor, PURSE_CHIPS, SIGN_IN_COPY, type Form } from '@/shared/auction/draft';
import { monthText, moreMailto, QUOTA_COPY, quotaLeft, quotaLine, type Quota } from '@/shared/auction/quota';
import { fetchProfile } from '@/lib/me';
import { money } from '@/shared/auction/rules';
import { PLAYS_COPY } from '@/shared/auction/tags';
import { AUCTION_CODE_RE, MAX_SQUAD, MAX_TEAMS, MIN_TEAMS, TEAM_COLORS, TEAM_MAX, type PlayerInput } from '@/shared/auction/types';

/**
 * Start an auction (website /auction/new, components/auction/AuctionCreate.tsx):
 * a name, the teams, the purse, squad sizes, the base price, how bids come
 * in and the clock. The server checks it all (settingsWhy, formWhy are the
 * website's own checks). Needs Google sign-in: the auction is kept with the
 * account. This phone makes the secret that runs the desk and keeps it.
 * Bid steps follow the base price as the website suggests them; the
 * auction day, logo and a linked tournament are set on tapturf.in.
 */

/** TapTurf's address, as tapturf.in/contact shows it (the website's lib/contact.ts). */
const CONTACT_EMAIL = 'info@tapturf.in';

export default function NewAuctionScreen() {
  const theme = useTheme();
  const session = useSession();
  const [f, setF] = useState<Form>(emptyForm);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [quota, setQuota] = useState<Quota | null>(null);
  const [monthOut, setMonthOut] = useState(false);
  // Asking for more auctions (the site owner, 16 Dec 2026: "Can we add an option there to mail us for more limits?"): an
  // email to TapTurf with the account's username in it, as the website's QuotaNote does.
  const [username, setUsername] = useState<string | null>(null);
  useEffect(() => {
    if (!session) return;
    let live = true;
    void fetchProfile().then((r) => live && r.ok && setUsername(r.data.username));
    return () => {
      live = false;
    };
  }, [session]);
  const askMore = () => void Linking.openURL(moreMailto(CONTACT_EMAIL, username)).catch(() => Alert.alert('No email app', `Write to ${CONTACT_EMAIL} from any email app.`));
  // Each team's owner tag and "also plays", by the team's place in the form. Saved after the auction exists (ops team_tag, team_owner_plays).
  const [own, setOwn] = useState<{ tag: PlayerHit | null; plays: boolean }[]>([]);
  const ownAt = (i: number) => own[i] ?? { tag: null, plays: false };
  const setOwnAt = (i: number, patch: Partial<{ tag: PlayerHit | null; plays: boolean }>) =>
    setOwn((o) => f.teams.map((_, j) => (j === i ? { ...(o[j] ?? { tag: null, plays: false }), ...patch } : (o[j] ?? { tag: null, plays: false }))));
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((p) => ({ ...p, [k]: v }));

  // Started from another auction ("Start another with these players"): its form, and its players to add once made.
  const { from } = useLocalSearchParams<{ from?: string }>();
  const [source, setSource] = useState<{ name: string; players: PlayerInput[] } | null>(null);
  useEffect(() => {
    if (!from || !AUCTION_CODE_RE.test(from)) return;
    let live = true;
    void readAuction(from).then((a) => {
      if (!live || !a || a === 'gone') return;
      setF(formFromAuction(a));
      setSource({ name: a.name, players: playersFrom(a) });
    });
    return () => {
      live = false;
    };
  }, [from]);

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
  // Which team names clash or are missing, said plainly next to the teams and above the button.
  const names = f.teams.map((t) => t.name.replace(/\s+/g, ' ').trim());
  const teamErr = (i: number): string | null => {
    const n = names[i].toLowerCase();
    if (!n) return why === 'team_names' && names.some((x) => x) ? 'Give this team a name.' : null;
    const first = names.findIndex((x) => x.toLowerCase() === n);
    if (first !== i) return `Same name as Team ${first + 1}. Give each team its own name.`;
    return names.some((x, j) => j !== i && x.toLowerCase() === n) ? `Team ${names.findIndex((x, j) => j !== i && x.toLowerCase() === n) + 1} has this name too.` : null;
  };
  const clash = (() => {
    const seen = new Map<string, number[]>();
    names.forEach((x, i) => x && seen.set(x.toLowerCase(), [...(seen.get(x.toLowerCase()) ?? []), i + 1]));
    const dup = [...seen.values()].find((v) => v.length > 1);
    if (dup)
      return `${dup
        .map((n) => `Team ${n}`)
        .join(' and ')
        .replace(/ and (?=.* and )/g, ', ')} have the same name, “${names[dup[0] - 1]}”. Give each team its own name.`;
    const empty = names.map((x, i) => (x ? 0 : i + 1)).filter(Boolean);
    if (empty.length) return `${empty.map((n) => `Team ${n}`).join(', ')} ${empty.length > 1 ? 'need' : 'needs'} a name.`;
    return null;
  })();
  const s = formSettings(f);

  const create = async () => {
    setError(null);
    if (why) {
      setError(errorText('bad', why));
      return;
    }
    const lonely = f.teams.findIndex((t, i) => ownAt(i).plays && !t.owner.trim() && !ownAt(i).tag);
    if (lonely >= 0) {
      setError(`Team ${lonely + 1}: ${PLAYS_COPY.needsName}`);
      return;
    }
    if (!session && !(await askSignIn())) return;
    setBusy(true);
    const secret = Array.from(Crypto.getRandomBytes(32), (b) => b.toString(16).padStart(2, '0')).join('');
    const r = await createAuction({ secret, name: f.name.trim(), settings: s, teams: formTeams(f) });
    const b = r.body as { code?: string; error?: string; field?: string; next?: number; limit?: number };
    if (typeof b.code === 'string') {
      await saveDesk(b.code, secret, f.name.trim());
      const missed = await saveOwners(b.code, secret);
      if (source?.players.length) {
        const r2 = await addPlayers(b.code, secret, source.players);
        if (r2.error) missed.push(`${r2.added} of ${source.players.length} players were added; add the rest from the desk's Players tab.`);
      }
      setBusy(false);
      router.replace({ pathname: '/auction/[code]/manage', params: { code: b.code } });
      if (missed.length) Alert.alert('Auction created', missed.join(' '));
      return;
    }
    setBusy(false);
    if (b.error === 'week') setError(weekText(b.next));
    else if (b.error === 'month') {
      setError(monthText(b.next, b.limit));
      setMonthOut(true);
    } else if (b.error === 'login') setError('TapTurf did not accept this sign-in. Sign out and sign in again. If it keeps happening, tell us from Settings, Help and feedback.');
    else setError(errorText(b.error as never, b.field));
  };

  /** The owners' tags and "also plays", each its own change once the teams have their numbers. Returns what could not be saved. */
  const saveOwners = async (code: string, secret: string): Promise<string[]> => {
    const want = f.teams.map((t, i) => ({ name: t.name.replace(/\s+/g, ' ').trim(), ...ownAt(i) })).filter((x) => x.tag || x.plays);
    if (!want.length) return [];
    const view = await readAuction(code);
    const teams = view && view !== 'gone' ? view.teams : [];
    const missed: string[] = [];
    for (const x of want) {
      const id = teams.find((t) => t.name.toLowerCase() === x.name.toLowerCase())?.id;
      if (id === undefined) {
        missed.push(`${x.name}'s owner couldn't be tagged right now.`);
        continue;
      }
      if (x.tag) {
        const t = await act(code, secret, { op: 'team_tag', id, username: x.tag.u });
        if (!t.ok)
          missed.push(
            t.error === 'taken'
              ? `@${x.tag.u} is already another team's owner, so the tag on ${x.name} wasn't saved.`
              : t.error === 'bad'
                ? `@${x.tag.u} can't be tagged right now: their profile isn't public.`
                : `${x.name}'s owner tag couldn't be saved right now.`,
          );
      }
      if (x.plays) {
        const o = await act(code, secret, { op: 'team_owner_plays', id, plays: true });
        if (!o.ok) missed.push(`Whether ${x.name}'s owner plays couldn't be saved right now.`);
      }
    }
    return missed;
  };

  const team = (i: number, patch: Partial<Form['teams'][number]>) =>
    set(
      'teams',
      f.teams.map((t, j) => (j === i ? { ...t, ...patch } : t)),
    );

  return (
    <Screen>
      <Stack.Screen options={{ title: 'New auction' }} />
      {source ? (
        <Card>
          <ThemedText type="smallBold">{`From ${source.name}`}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {`Everything is filled in from it. ${source.players.length} ${source.players.length === 1 ? 'player is' : 'players are'} added once you create it, all unsold. Sales, prices, pre-selections and photos stay with the first auction, which is not changed.`}
          </ThemedText>
        </Card>
      ) : null}
      <ThemedText type="small" themeColor="textSecondary">
        {session ? SIGN_IN_COPY.kept : SIGN_IN_COPY.why}
      </ThemedText>
      {quota && !('own' in quota) && quotaLeft(quota) === 0 ? (
        <Card>
          <ThemedText type="smallBold">{QUOTA_COPY.noneTitle}</ThemedText>
          <ThemedText type="small">{quotaLine(quota)}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {QUOTA_COPY.more}
          </ThemedText>
          <Button label={QUOTA_COPY.moreCta} onPress={askMore} />
          <ThemedText type="small" themeColor="textSecondary">{`Or write to ${CONTACT_EMAIL} from any email app.`}</ThemedText>
        </Card>
      ) : quota && quotaLine(quota) ? (
        <View style={styles.quotaRow}>
          <ThemedText type="small" themeColor="textSecondary" style={styles.flex}>
            {`${quotaLine(quota)} ${QUOTA_COPY.more}`}
          </ThemedText>
          <Pressable onPress={askMore} accessibilityRole="link" hitSlop={8}>
            <ThemedText type="small" style={{ color: theme.primary, fontWeight: '700' }}>
              {QUOTA_COPY.moreCta}
            </ThemedText>
          </Pressable>
        </View>
      ) : null}
      {monthOut && !(quota && !('own' in quota) && quotaLeft(quota) === 0) ? <Button label={QUOTA_COPY.moreCta} variant="secondary" onPress={askMore} /> : null}
      <TextField label="Auction name" value={f.name} onChangeText={(v) => set('name', v)} maxLength={60} placeholder="Sunday Premier League auction" />

      <ThemedText type="smallBold">Teams</ThemedText>
      {f.teams.map((t, i) => (
        <Card key={i}>
          <View style={styles.row}>
            <View style={styles.flex}>
              <TextField label={`Team ${i + 1}`} value={t.name} onChangeText={(v) => team(i, { name: v })} maxLength={TEAM_MAX} style={teamErr(i) ? { borderColor: theme.danger, borderWidth: 1.5 } : undefined} />
            </View>
            {f.teams.length > MIN_TEAMS ? (
              <Pressable
                onPress={() => {
                  set(
                    'teams',
                    f.teams.filter((_, j) => j !== i),
                  );
                  setOwn((o) => o.filter((_, j) => j !== i));
                }}
                accessibilityRole="button"
                accessibilityLabel={`Remove team ${i + 1}`}
                style={styles.remove}>
                <ThemedText style={{ color: theme.danger }}>Remove</ThemedText>
              </Pressable>
            ) : null}
          </View>
          {teamErr(i) ? (
            <ThemedText type="small" style={{ color: theme.danger }}>
              {teamErr(i)}
            </ThemedText>
          ) : null}
          <TextField label="Owner (optional)" value={t.owner} onChangeText={(v) => team(i, { owner: v })} maxLength={40} />
          <OwnerTagField
            tag={ownAt(i).tag}
            signedIn={signedIn}
            taken={own.flatMap((o, j) => (j !== i && o.tag ? [o.tag.u] : []))}
            onPick={(h) => {
              setOwnAt(i, { tag: h });
              if (!t.owner.trim()) team(i, { owner: h.name.slice(0, 40) });
            }}
            onClear={() => setOwnAt(i, { tag: null })}
          />
          <SwitchRow label={PLAYS_COPY.toggle} value={ownAt(i).plays} onChange={(v) => setOwnAt(i, { plays: v })} />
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
        <View accessibilityRole="alert" style={[styles.warn, { borderColor: theme.danger }]}>
          <ThemedText type="smallBold" style={{ color: theme.danger }}>
            Can&apos;t create yet
          </ThemedText>
          <ThemedText type="small">{why === 'team_names' && clash ? clash : errorText('bad', why)}</ThemedText>
        </View>
      ) : null}
      {error ? <ThemedText style={{ color: theme.danger }}>{error}</ThemedText> : null}
      <View style={styles.row}>
        {session ? (
          <HoldButton label="Create auction" onConfirm={create} disabled={busy || !!why} loading={busy} hint="Press and hold to create the auction" />
        ) : (
          <Button label={busy ? 'Creating...' : SIGN_IN_COPY.button} onPress={create} disabled={busy || !!why} />
        )}
      </View>
      <ThemedText type="small" themeColor="textSecondary">
        Nothing is paid on TapTurf: purses and prices are only for the auction.
      </ThemedText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  warn: { borderWidth: 1.5, borderRadius: 12, padding: Spacing.three, gap: Spacing.one, backgroundColor: 'rgba(220, 38, 38, 0.08)' },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: Spacing.two },
  flex: { flex: 1 },
  quotaRow: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.two },
  remove: { paddingVertical: 14 },
  colors: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  swatch: { padding: 3, borderRadius: 16, borderWidth: 2, borderColor: 'transparent' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  chip: { borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
});
