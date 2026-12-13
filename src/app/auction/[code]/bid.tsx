import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { PlayerCard, useAuctionTags } from '@/components/player-card';
import { Block, Dot, Feed, PlayerLine, SoundButton, Teams } from '@/components/auction';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { TextField } from '@/components/inputs';
import { Loading, Notice } from '@/components/notice';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { haptic } from '@/lib/haptics';
import { bid, errorText, myTeamLink, ownerTeam } from '@/lib/auctionApi';
import { ownerToken, readAuctionLink, saveOwner } from '@/lib/auctionStore';
import { useSound, useStageSounds } from '@/lib/auctionSound';
import { useAuction, useAuctionFeel } from '@/lib/useAuction';
import { bidCheck, bidChoices, money, squadOf, teamMoney } from '@/shared/auction/rules';
import { AUCTION_CODE_RE, OWNER_TOKEN_RE } from '@/shared/auction/types';

/**
 * A team owner's room (website /auction/<code>/bid#t=<token>): the player
 * on the block and quick bid buttons for this owner's team. The token is
 * the team's own link; it bids for that team only. No sign-in.
 */

const WHY: Record<string, string> = {
  closed: 'Bidding on this player has closed.',
  paused: 'The auction is paused.',
  leader: 'Your team has the highest bid.',
  low: 'Someone bid more first.',
  squad: "Your team's squad is full.",
  purse: 'That is more than your team can spend and still fill its squad.',
};

export default function OwnerBidScreen() {
  const theme = useTheme();
  const { code, t } = useLocalSearchParams<{ code: string; t?: string }>();
  const ok = !!code && AUCTION_CODE_RE.test(code);
  const { view: a, gone, read, take, serverNow, now } = useAuction(ok ? code : null);
  const sound = useSound();
  useStageSounds(a, now, sound.play);
  const [token, setToken] = useState<string | null | undefined>(undefined);
  const [teamId, setTeamId] = useState<number | null>(null);
  useAuctionFeel(a, teamId);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [paste, setPaste] = useState('');
  const [sending, setSending] = useState<number | null>(null);
  const [answer, setAnswer] = useState<string | null>(null);
  const [custom, setCustom] = useState('');
  const tags = useAuctionTags(ok ? code : '', a?.players.length ?? 0);
  const [card, setCard] = useState<number | null>(null);

  // The token: from the link that opened this screen, else the one saved on this phone.
  useEffect(() => {
    if (!ok) return;
    let live = true;
    (async () => {
      const given = t && OWNER_TOKEN_RE.test(t) ? t : null;
      let tok = given ?? (await ownerToken(code));
      // No link on this phone: a signed-in owner the organiser tagged gets their team's link from TapTurf.
      if (!tok) {
        const mine = await myTeamLink(code);
        if (mine) {
          tok = mine.token;
          await saveOwner(code, mine.token);
        }
      }
      if (!live) return;
      setToken(tok);
    })();
    return () => {
      live = false;
    };
  }, [code, ok, t]);

  // Which team the token bids for.
  useEffect(() => {
    if (!ok || !token) return;
    let live = true;
    ownerTeam(code, token).then((r) => {
      if (!live) return;
      if ('team' in r) {
        setTeamId(r.team);
        setLinkError(null);
        void saveOwner(code, token);
      } else {
        setLinkError(r.error === 'forbidden' ? 'This bid link no longer works. Ask the organiser for your team’s new link.' : errorText(r.error));
      }
    });
    return () => {
      live = false;
    };
  }, [code, ok, token]);

  if (!ok || gone) {
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Bid' }} />
        <Notice title="Auction not found" body="It may have been taken down." />
      </Screen>
    );
  }

  if (token === null || linkError) {
    const use = () => {
      const l = readAuctionLink(paste);
      if (!l || l.code !== code || !l.token) {
        setLinkError('Paste the whole bid link the organiser sent for your team (it ends with #t= and a long code).');
        return;
      }
      setLinkError(null);
      setToken(l.token);
    };
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Bid' }} />
        <ThemedText type="small" themeColor="textSecondary">
          Each team has its own bid link. Paste yours to bid for your team from this phone.
        </ThemedText>
        <TextField label="Your team's bid link" value={paste} onChangeText={setPaste} autoCapitalize="none" autoCorrect={false} placeholder="tapturf.in/auction/.../bid#t=..." />
        {linkError ? <ThemedText style={{ color: theme.danger }}>{linkError}</ThemedText> : null}
        <View style={styles.row}>
          <Button label="Use this link" onPress={use} disabled={!paste.trim()} />
        </View>
      </Screen>
    );
  }

  if (!a || token === undefined || teamId === null) {
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Bid' }} />
        <Loading kind="stage" />
      </Screen>
    );
  }

  const me = a.teams.find((x) => x.id === teamId);
  if (!me) {
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Bid' }} />
        <Notice title="Your team is not in this auction any more" body="Ask the organiser." />
      </Screen>
    );
  }
  const m = teamMoney(me, a.players, a.settings);
  const lot = a.lot;
  const choices = lot ? bidChoices(a, lot) : [];
  const room = a.settings.mode === 'room';

  const send = async (amount: number) => {
    if (!lot || sending !== null) return;
    const why = bidCheck(a, me, amount, serverNow());
    if (why !== 'ok') {
      setAnswer(WHY[why] ?? errorText(why));
      return;
    }
    setSending(amount);
    setAnswer(null);
    const r = await bid(code, token, lot.player, amount);
    setSending(null);
    if (r.view) take(r.view);
    if (r.ok) {
      setCustom('');
      haptic.success();
    } else {
      setAnswer(r.error === 'room' ? 'In this auction bids are called out in the room; the organiser records them.' : errorText(r.error));
      haptic.error();
      if (r.error === 'forbidden') setLinkError('This bid link no longer works. Ask the organiser for your team’s new link.');
    }
  };

  const customAmount = Number(custom.replace(/[^0-9]/g, '')) || 0;

  return (
    <Screen
      onRefresh={() => {
        void read();
      }}>
      <Stack.Screen options={{ title: `Bid · ${me.name}` }} />
      <Card>
        <View style={styles.row}>
          <Dot color={me.color} size={14} />
          <ThemedText type="smallBold" style={styles.flex}>
            {me.name}
          </ThemedText>
          <ThemedText type="smallBold">{money(m.left, a.settings.unit)} left</ThemedText>
        </View>
        <ThemedText type="small" themeColor="textSecondary">
          {m.squad} of {a.settings.maxSquad} players · need {m.needed} more · you can bid up to {money(m.maxBid, a.settings.unit)}
        </ThemedText>
      </Card>

      <Block a={a} now={now} />
      <SoundButton on={sound.on} toggle={sound.toggle} />

      {room ? (
        <ThemedText type="small" themeColor="textSecondary">
          This auction takes bids in the room: call them out and the organiser records them. You can follow along here.
        </ThemedText>
      ) : lot ? (
        <>
          <View style={styles.row}>
            {choices.map((c) => {
              const why = bidCheck(a, me, c, now);
              return <Button key={c} label={sending === c ? '...' : money(c, a.settings.unit)} onPress={() => send(c)} disabled={why !== 'ok' || sending !== null} />;
            })}
          </View>
          <View style={styles.customRow}>
            <View style={styles.flex}>
              <TextField label="Another amount" value={custom} onChangeText={setCustom} keyboardType="number-pad" placeholder={String(choices[0] ?? '')} />
            </View>
            <View style={styles.customBtn}>
              <Button label="Bid" variant="secondary" onPress={() => send(customAmount)} disabled={!customAmount || sending !== null} />
            </View>
          </View>
          {(() => {
            const why = choices[0] ? bidCheck(a, me, choices[0], now) : 'closed';
            return why !== 'ok' && why !== 'low' ? (
              <ThemedText type="small" themeColor="textSecondary">
                {WHY[why] ?? ''}
              </ThemedText>
            ) : null;
          })()}
        </>
      ) : null}
      {answer ? <ThemedText style={{ color: theme.danger }}>{answer}</ThemedText> : null}

      <Card>
        <ThemedText type="smallBold">Your squad</ThemedText>
        {squadOf(a, me.id).length ? squadOf(a, me.id).map((p) => <PlayerLine key={p.id} a={a} p={p} onOpen={(x) => setCard(x.id)} />) : <ThemedText type="small">No players yet.</ThemedText>}
      </Card>
      <Teams a={a} highlight={me.id} />
      <Feed a={a} />
      <PlayerCard a={a} p={card != null ? (a.players.find((x) => x.id === card) ?? null) : null} tag={card != null ? (tags[card] ?? null) : null} onClose={() => setCard(null)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  flex: { flex: 1 },
  customRow: { flexDirection: 'row', alignItems: 'flex-end', gap: Spacing.two },
  customBtn: { width: 90, flexDirection: 'row' },
});
