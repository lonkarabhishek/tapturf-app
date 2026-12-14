import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { haptic } from '@/lib/haptics';
import { answerInvite, gameFill, myInvite, sendInvite } from '@/lib/ready';
import { INVITE_COPY as W, answerText, pastPlayerLine, readyPlayerLine, sendProblem, type FillResponse, type MyInvite } from '@/shared/ready/invites';
import { indiaDay } from '@/shared/ready/ready';

/**
 * Host invites on a game page (website: the "Fill your open spots" card and "You're invited", lib/ready/invites.ts
 * for every rule and word). The host's lists are read only when "Find players" is tapped, as on the website. An
 * invitation holds no spot; the invited player's "I'm in" makes them a player while a spot is free.
 */
export function FillCard({ gameId, spots, cityLabel }: { gameId: string; spots: number; cityLabel: string }) {
  const theme = useTheme();
  const [fill, setFill] = useState<FillResponse | null>(null);
  const [state, setState] = useState<'idle' | 'loading' | 'failed'>('idle');
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [today] = useState(() => indiaDay(Date.now()));

  const load = async () => {
    setState('loading');
    const f = await gameFill(gameId);
    if (f) {
      setFill(f);
      setState('idle');
    } else setState('failed');
  };

  const invite = async (kind: 'ready' | 'past', ref: string) => {
    setBusy(ref);
    setNote(null);
    const r = await sendInvite(gameId, kind, ref);
    setBusy(null);
    if (r.r === 'ok') {
      haptic.success();
      void load();
    } else setNote(sendProblem(r));
  };

  return (
    <Card>
      <ThemedText type="smallBold" accessibilityRole="header">
        {W.title(spots)}
      </ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {W.lead}
      </ThemedText>
      {!fill ? (
        <>
          {state === 'failed' ? (
            <ThemedText type="small" themeColor="danger">
              {W.failed}
            </ThemedText>
          ) : null}
          <Button label={state === 'loading' ? W.loading : state === 'failed' ? 'Try again' : W.find} onPress={() => void load()} loading={state === 'loading'} />
        </>
      ) : !fill.on ? (
        <ThemedText type="small" themeColor="textSecondary">
          {W.notYet}
        </ThemedText>
      ) : (
        <View style={styles.lists}>
          {fill.why ? (
            <ThemedText type="small" themeColor="textSecondary">
              {W.why[fill.why]}
            </ThemedText>
          ) : null}
          {fill.open ? (
            <>
              <ThemedText type="smallBold">
                {W.readyTitle} in {cityLabel}
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {fill.ready.length ? W.readyHint : W.readyNone}
              </ThemedText>
              {fill.ready.map((p) => (
                <View key={p.ref} style={[styles.person, { borderColor: theme.border }]}>
                  <View style={[styles.initials, { backgroundColor: theme.backgroundSelected }]}>
                    <ThemedText type="smallBold">{p.name.slice(0, 1).toUpperCase()}</ThemedText>
                  </View>
                  <View style={styles.flex}>
                    <ThemedText type="smallBold">{p.name}</ThemedText>
                    <ThemedText type="small" themeColor="textSecondary">
                      {readyPlayerLine(p, today, cityLabel)}
                    </ThemedText>
                    {p.fits || p.near ? (
                      <ThemedText type="small" style={{ color: theme.link }}>
                        {[p.fits ? W.fits : null, p.near ? W.near : null].filter(Boolean).join(' · ')}
                      </ThemedText>
                    ) : null}
                  </View>
                  <View style={styles.inviteBtn}>
                    <Button label={busy === p.ref ? W.inviting : W.invite} variant="secondary" onPress={() => void invite('ready', p.ref)} disabled={!!busy} />
                  </View>
                </View>
              ))}

              <ThemedText type="smallBold">{W.pastTitle}</ThemedText>
              {!fill.past.length ? (
                <ThemedText type="small" themeColor="textSecondary">
                  {W.pastNone}
                </ThemedText>
              ) : null}
              {fill.past.map((p) => (
                <View key={p.ref} style={[styles.person, { borderColor: theme.border }]}>
                  {p.photo ? (
                    <Image source={{ uri: p.photo }} style={styles.initials} contentFit="cover" accessibilityIgnoresInvertColors />
                  ) : (
                    <View style={[styles.initials, { backgroundColor: theme.backgroundSelected }]}>
                      <ThemedText type="smallBold">{p.name.slice(0, 1).toUpperCase()}</ThemedText>
                    </View>
                  )}
                  <View style={styles.flex}>
                    <ThemedText type="smallBold">{p.name}</ThemedText>
                    <ThemedText type="small" themeColor="textSecondary">
                      {pastPlayerLine(p)}
                      {p.series ? ` · ${W.seriesTag}` : ''}
                    </ThemedText>
                  </View>
                  <View style={styles.inviteBtn}>
                    <Button label={busy === p.ref ? W.inviting : W.invite} variant="secondary" onPress={() => void invite('past', p.ref)} disabled={!!busy} />
                  </View>
                </View>
              ))}
            </>
          ) : null}
          {note ? (
            <ThemedText type="small" themeColor="danger" accessibilityLiveRegion="polite">
              {note}
            </ThemedText>
          ) : null}
          {fill.invites.length ? (
            <>
              <ThemedText type="smallBold">{W.sentTitle}</ThemedText>
              {fill.invites.map((v, i) => (
                <View key={`${v.name}-${v.at}-${i}`} style={styles.sent}>
                  <ThemedText type="small" style={styles.flex}>
                    {v.name}
                  </ThemedText>
                  <ThemedText type="smallBold" style={{ color: v.status === 'yes' ? theme.link : v.status === 'no' ? theme.textSecondary : theme.warning }}>
                    {W.status[v.status]}
                  </ThemedText>
                </View>
              ))}
              <ThemedText type="small" themeColor="textSecondary">
                {W.left(fill.left, fill.waiting)}
              </ThemedText>
            </>
          ) : null}
        </View>
      )}
    </Card>
  );
}

/** The invited player's card: shown only while they have an invitation waiting on this game. */
export function InvitedCard({ gameId, onJoined }: { gameId: string; onJoined: () => void }) {
  const [mine, setMine] = useState<MyInvite | null>(null);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    let live = true;
    void myInvite(gameId).then((m) => {
      if (live) setMine(m);
    });
    return () => {
      live = false;
    };
  }, [gameId]);

  if (!mine && !said) return null;
  const answer = async (yes: boolean) => {
    setBusy(true);
    const r = await answerInvite(gameId, yes);
    setBusy(false);
    const t = answerText(r);
    setSaid(t.text);
    setDone(t.done);
    if (t.joined) {
      haptic.success();
      onJoined();
    }
  };
  return (
    <Card>
      <ThemedText type="smallBold" accessibilityRole="header">
        {W.cardTitle}
      </ThemedText>
      {mine ? (
        <ThemedText type="small" themeColor="textSecondary">
          {W.cardLine(mine.by)}
        </ThemedText>
      ) : null}
      {said ? (
        <ThemedText type="small" accessibilityLiveRegion="polite">
          {said}
        </ThemedText>
      ) : null}
      {!done ? (
        <View style={styles.row}>
          <View style={styles.flex}>
            <Button label={W.yes} onPress={() => void answer(true)} loading={busy} />
          </View>
          <View style={styles.flex}>
            <Button label={W.no} variant="secondary" onPress={() => void answer(false)} disabled={busy} />
          </View>
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  lists: { gap: Spacing.two },
  person: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: Spacing.two },
  initials: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  inviteBtn: { width: 104 },
  sent: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, minHeight: 32 },
  row: { flexDirection: 'row', gap: Spacing.two },
  flex: { flex: 1 },
});
