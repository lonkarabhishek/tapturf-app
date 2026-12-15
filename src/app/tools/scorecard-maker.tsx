import * as Sharing from 'expo-sharing';
import { markStep } from '@/lib/started';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Alert, Platform, Share, StyleSheet, View } from 'react-native';
import { Text } from '@/components/app-text';
import { captureRef } from 'react-native-view-shot';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Segmented, SwitchRow, TextField } from '@/components/inputs';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { describeResult } from '@/shared/cricket/nrr';
import { logToolUse } from '@/lib/toolUse';
import { parseOvers } from '@/shared/cricket/overs';

/**
 * Scorecard maker, as the website's (components/tools/ScorecardMaker.tsx):
 * type the two scores, the result is worked out (or typed), and a square
 * result card is shared as a picture. The website draws it on a canvas;
 * here it is laid out with views at the same 1080 px proportions and
 * saved with react-native-view-shot.
 */

type Form = {
  tournament: string;
  aName: string;
  aRuns: string;
  aWkts: string;
  aOvers: string;
  bName: string;
  bRuns: string;
  bWkts: string;
  bOvers: string;
  result: string;
  potm: string;
  topScorer: string;
  bestBowler: string;
  venue: string;
};

const EMPTY: Form = { tournament: '', aName: '', aRuns: '', aWkts: '', aOvers: '', bName: '', bRuns: '', bWkts: '', bOvers: '', result: '', potm: '', topScorer: '', bestBowler: '', venue: '' };
const SIZE = 1080;
const GREEN = '#16A34A';

const score = (runs: string, wkts: string, overs: string) => {
  if (runs === '') return '';
  const w = wkts === '' ? '' : `/${wkts}`;
  const o = overs === '' ? '' : ` (${overs} ov)`;
  return `${runs}${w}${o}`;
};
const digits = (x: string, max: number) => x.replace(/[^0-9]/g, '').slice(0, max);
const oversText = (x: string) =>
  x
    .replace(/,/g, '.')
    .replace(/[^0-9.]/g, '')
    .slice(0, 5);

/** The square card. k: screen points per card pixel. */
function ResultCard({ c, k }: { c: Form; k: number }) {
  const px = (n: number) => n * k;
  const teams = [
    { name: c.aName || 'Team A', score: score(c.aRuns, c.aWkts, c.aOvers) },
    { name: c.bName || 'Team B', score: score(c.bRuns, c.bWkts, c.bOvers) },
  ];
  const extras = [c.potm ? ['Player of the match', c.potm] : null, c.topScorer ? ['Top scorer', c.topScorer] : null, c.bestBowler ? ['Best bowler', c.bestBowler] : null, c.venue ? ['Venue', c.venue] : null].filter(
    (x): x is [string, string] => !!x,
  );
  const pad = px(72);
  return (
    <View style={{ width: px(SIZE), height: px(SIZE), backgroundColor: '#111113', padding: pad, paddingTop: 0 }}>
      <View style={{ position: 'absolute', left: 0, right: 0, top: 0, height: px(14), backgroundColor: GREEN }} />
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: pad }}>
        <Text style={{ color: '#86EFAC', fontWeight: '700', fontSize: px(26), flexShrink: 1 }} numberOfLines={1}>
          {(c.tournament || 'Match result').toUpperCase()}
        </Text>
        {c.tournament ? <Text style={{ color: 'rgba(255,255,255,0.55)', fontWeight: '600', fontSize: px(24) }}>MATCH RESULT</Text> : null}
      </View>
      <View style={{ marginTop: px(100) }}>
        {teams.map((t, i) => (
          <View key={i}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: px(110) }}>
              <Text style={{ color: '#fff', fontWeight: '800', fontSize: px(60), flexShrink: 1 }} numberOfLines={1} adjustsFontSizeToFit>
                {t.name}
              </Text>
              <Text style={{ color: '#fff', fontWeight: '800', fontSize: px(68), marginLeft: px(24) }} numberOfLines={1} adjustsFontSizeToFit>
                {t.score || '-'}
              </Text>
            </View>
            {i === 0 ? (
              <View style={{ height: px(120), justifyContent: 'center', alignItems: 'center' }}>
                <View style={{ position: 'absolute', left: 0, right: 0, top: px(10), height: Math.max(1, px(2)), backgroundColor: 'rgba(255,255,255,0.12)' }} />
                <Text style={{ color: 'rgba(255,255,255,0.5)', fontWeight: '700', fontSize: px(22), marginTop: px(40) }}>VS</Text>
              </View>
            ) : null}
          </View>
        ))}
      </View>
      <View style={{ marginTop: px(extras.length ? 60 : 140), backgroundColor: GREEN, borderRadius: px(24), height: px(110), justifyContent: 'center', paddingHorizontal: px(30) }}>
        <Text style={{ color: '#fff', fontWeight: '800', fontSize: px(44), textAlign: 'center' }} numberOfLines={1} adjustsFontSizeToFit>
          {c.result || 'Result'}
        </Text>
      </View>
      <View style={{ marginTop: px(40), gap: px(18) }}>
        {extras.slice(0, 4).map(([key, v]) => (
          <View key={key} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={{ color: 'rgba(255,255,255,0.5)', fontWeight: '600', fontSize: px(22) }}>{key.toUpperCase()}</Text>
            <Text style={{ color: '#fff', fontWeight: '700', fontSize: px(30), flexShrink: 1, marginLeft: px(24), textAlign: 'right' }} numberOfLines={1} adjustsFontSizeToFit>
              {v}
            </Text>
          </View>
        ))}
      </View>
      <View style={{ position: 'absolute', left: pad, right: pad, bottom: pad - px(10), flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text style={{ color: 'rgba(255,255,255,0.45)', fontWeight: '600', fontSize: px(22) }}>Made with TapTurf.in</Text>
        <View style={{ width: px(16), height: px(16), borderRadius: px(8), backgroundColor: GREEN }} />
      </View>
    </View>
  );
}

export default function ScorecardMakerScreen() {
  useEffect(() => markStep('tool'), []);
  const [f, setF] = useState<Form>(EMPTY);
  const [battedFirst, setBattedFirst] = useState<'a' | 'b'>('a');
  const [ownResult, setOwnResult] = useState(false);
  const [more, setMore] = useState(false);
  const [width, setWidth] = useState(0);
  const [sharing, setSharing] = useState(false);
  const cardRef = useRef<ComponentRef<typeof View>>(null);
  const set = (k: keyof Form) => (v: string) => setF((p) => ({ ...p, [k]: v }));

  // The result from the scores (website: describeResult), unless typed.
  const suggested = useMemo(() => {
    if (f.aRuns === '' || f.bRuns === '') return '';
    const pa = parseOvers(f.aOvers || '0');
    const pb = parseOvers(f.bOvers || '0');
    return describeResult(
      {
        id: 'card',
        teamA: f.aName || 'Team A',
        teamB: f.bName || 'Team B',
        a: { runs: Number(f.aRuns), wickets: Number(f.aWkts || 0), balls: pa.ok ? pa.balls : 0 },
        b: { runs: Number(f.bRuns), wickets: Number(f.bWkts || 0), balls: pb.ok ? pb.balls : 0 },
        result: 'auto',
      },
      battedFirst,
    );
  }, [f.aRuns, f.bRuns, f.aWkts, f.bWkts, f.aOvers, f.bOvers, f.aName, f.bName, battedFirst]);

  const card: Form = { ...f, result: ownResult ? f.result : suggested };
  const ready = card.aName.trim() !== '' && card.bName.trim() !== '' && card.aRuns !== '' && card.bRuns !== '';
  // A card with both teams and both scores in: one finished use per visit (as the website's page load).
  const [visit] = useState(() => String(Date.now()));
  useEffect(() => {
    if (ready) logToolUse('scorecard_maker', 'finished', { once: visit });
  }, [ready, visit]);
  const asText = `${card.tournament ? `${card.tournament}\n` : ''}${card.aName} ${score(card.aRuns, card.aWkts, card.aOvers)}\n${card.bName} ${score(card.bRuns, card.bWkts, card.bOvers)}\n${card.result}\nMade with TapTurf.in`;

  const sharePicture = async () => {
    if (Platform.OS === 'web' || !(await Sharing.isAvailableAsync())) {
      Share.share({ message: asText }).catch(() => {});
      return;
    }
    setSharing(true);
    try {
      const uri = await captureRef(cardRef, { format: 'png', quality: 1, width: SIZE, height: SIZE });
      await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: 'Share the result card' });
    } catch {
      Alert.alert('Could not make the picture', 'Share the result as text instead.');
    } finally {
      setSharing(false);
    }
  };

  const side = (s: 'a' | 'b') => (
    <Card>
      <TextField label={s === 'a' ? 'Team A' : 'Team B'} value={f[`${s}Name`]} onChangeText={set(`${s}Name`)} placeholder={s === 'a' ? 'Team A' : 'Team B'} maxLength={30} />
      <View style={styles.row}>
        <View style={styles.flex}>
          <TextField label="Runs" value={f[`${s}Runs`]} onChangeText={(v) => set(`${s}Runs`)(digits(v, 3))} keyboardType="number-pad" placeholder="0" />
        </View>
        <View style={styles.flex}>
          <TextField label="Wickets" value={f[`${s}Wkts`]} onChangeText={(v) => set(`${s}Wkts`)(digits(v, 2))} keyboardType="number-pad" placeholder="0" />
        </View>
        <View style={styles.flex}>
          <TextField label="Overs" value={f[`${s}Overs`]} onChangeText={(v) => set(`${s}Overs`)(oversText(v))} keyboardType="decimal-pad" placeholder="6" />
        </View>
      </View>
    </Card>
  );

  return (
    <Screen>
      <ThemedText type="small" themeColor="textSecondary">
        Type the scores and share a result card.
      </ThemedText>
      <TextField label="Tournament or match name (optional)" value={f.tournament} onChangeText={set('tournament')} maxLength={48} />
      {side('a')}
      {side('b')}
      <ThemedText type="smallBold">Who batted first?</ThemedText>
      <Segmented
        options={[
          { value: 'a', label: f.aName || 'Team A' },
          { value: 'b', label: f.bName || 'Team B' },
        ]}
        value={battedFirst}
        onChange={setBattedFirst}
      />
      <SwitchRow
        label="Type the result myself"
        value={ownResult}
        onChange={(v: boolean) => {
          setOwnResult(v);
          if (v && !f.result) set('result')(suggested);
        }}
      />
      {ownResult ? <TextField label="Result" value={f.result} onChangeText={set('result')} maxLength={60} /> : null}
      <SwitchRow label="Add player of the match, top scorer and more" value={more} onChange={setMore} />
      {more ? (
        <>
          <TextField label="Player of the match" value={f.potm} onChangeText={set('potm')} maxLength={40} />
          <TextField label="Top scorer" value={f.topScorer} onChangeText={set('topScorer')} placeholder="Rahul 45 (22)" maxLength={40} />
          <TextField label="Best bowler" value={f.bestBowler} onChangeText={set('bestBowler')} placeholder="Amit 3/12" maxLength={40} />
          <TextField label="Venue" value={f.venue} onChangeText={set('venue')} maxLength={40} />
        </>
      ) : null}

      <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={styles.cardWrap}>
        {width ? (
          <View ref={cardRef} collapsable={false} style={styles.shot}>
            <ResultCard c={card} k={width / SIZE} />
          </View>
        ) : null}
      </View>
      <View style={styles.row}>
        <Button label={sharing ? 'Making the picture...' : 'Share picture'} onPress={sharePicture} disabled={!ready || sharing} />
      </View>
      <View style={styles.row}>
        <Button label="Share as text" variant="secondary" onPress={() => Share.share({ message: asText }).catch(() => {})} disabled={!ready} />
        <Button
          label="Clear"
          variant="secondary"
          onPress={() => {
            setF(EMPTY);
            setOwnResult(false);
          }}
        />
      </View>
      {!ready ? (
        <ThemedText type="small" themeColor="textSecondary">
          Add both team names and both scores to share.
        </ThemedText>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: Spacing.two },
  flex: { flex: 1 },
  cardWrap: { width: '100%', aspectRatio: 1, borderRadius: 16, overflow: 'hidden' },
  shot: { flex: 1 },
});
