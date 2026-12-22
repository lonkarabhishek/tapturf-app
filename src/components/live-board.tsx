import { LinearGradient } from 'expo-linear-gradient';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '@/components/app-text';

import { Card } from '@/components/card';
import { ThemedText } from '@/components/themed-text';
import { Brand, Colors, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { BoardView, TimelineLine } from '@/shared/board/types';
import type { BallChip, CommentaryLine, InningsView, MatchView, OverView } from '@/shared/cricket/scoring';
import { kindLabel } from '@/shared/cricket/kind';

/**
 * The live score as a stage: a deep pine card with oatmeal type, a lilac
 * "Need X runs" bar, the over's balls as coloured circles, a runs-per-over
 * chart and the latest balls. Built from the same derived views the scorer
 * uses, so nothing new is read from TapTurf.
 */

const OAT = '#EFE8DA';
const OAT_DIM = 'rgba(239,232,218,0.68)';
const LINE = 'rgba(239,232,218,0.14)';
const RED = '#E5484D';
const AMBER = '#E0A23B';
const STAGE: [string, string, string] = ['#33493B', Brand.pine, '#16211A'];

/** A ball as a small circle: 4 lilac, 6 oatmeal, W red, extras outlined amber, runs faint. */
export function BallDot({ chip, tone, size = 28, onStage = true }: { chip: string; tone: BallChip['tone'] | null; size?: number; onStage?: boolean }) {
  const theme = useTheme();
  const base = onStage ? 'rgba(239,232,218,0.14)' : theme.backgroundSelected;
  const ink = onStage ? OAT : theme.text;
  const look =
    tone === 'four'
      ? { bg: Brand.lilac, fg: Brand.onAccent, border: Brand.lilac }
      : tone === 'six'
        ? onStage || theme.background === Colors.dark.background
          ? // On the green stage, and on dark mode's pine cards, a six is oatmeal: pine on pine would not show.
            { bg: Brand.oatmeal, fg: Brand.pine, border: Brand.oatmeal }
          : { bg: Brand.pine, fg: Brand.oatmeal, border: Brand.pine }
        : tone === 'wicket'
          ? { bg: RED, fg: '#fff', border: RED }
          : tone === 'extra'
            ? // Amber on the stage and in dark mode; on light cards the theme's darker amber, so Wd and Nb read (4.6:1).
              onStage || theme.background === Colors.dark.background
              ? { bg: 'transparent', fg: AMBER, border: AMBER }
              : { bg: 'transparent', fg: theme.warning, border: theme.warning }
            : { bg: base, fg: ink, border: base };
  const label = chip === '.' ? '•' : chip;
  return (
    <View style={[styles.dot, { minWidth: size + Math.max(0, label.length - 1) * 8, height: size, borderRadius: size / 2, backgroundColor: look.bg, borderColor: look.border }]}>
      <Text style={[styles.dotText, { color: look.fg, fontSize: label.length > 2 ? 10 : 12 }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

function LiveChip({ live }: { live: boolean }) {
  return (
    <View style={[styles.liveChip, { backgroundColor: live ? RED : 'rgba(239,232,218,0.16)' }]}>
      {live ? <View style={styles.liveDot} /> : null}
      <Text style={styles.liveText}>{live ? 'LIVE' : 'RESULT'}</Text>
    </View>
  );
}

const sr = (runs: number, balls: number) => (balls ? Math.round((runs / balls) * 100) : 0);

/** The big card at the top of a live cricket match. */
export function CricketHero({ v }: { v: MatchView }) {
  const cur = v.current;
  const live = v.status === 'live';
  const other = v.innings.find((i) => i !== cur && i.legalBalls > 0) ?? null;
  // Every innings with a ball or a batter, first innings first; the current one when nothing was bowled at all.
  const batted = v.innings.filter((i) => i.legalBalls > 0 || i.batters.length > 0);
  const finals = batted.length ? batted : [cur];
  return (
    <LinearGradient colors={STAGE} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.stage}>
      <View style={styles.between}>
        <Text style={styles.kicker} numberOfLines={2}>
          {[`${v.setup.teamA} vs ${v.setup.teamB}`, `${v.setup.overs} ov`, v.setup.kind ? kindLabel(v.setup.kind) : null].filter(Boolean).join(' · ').toUpperCase()}
        </Text>
        {cur.target != null && live ? (
          <View style={styles.targetChip}>
            <Text style={styles.targetText}>{`TARGET ${cur.target}`}</Text>
          </View>
        ) : null}
      </View>
      <View style={[styles.between, styles.gapTop]}>
        <LiveChip live={live} />
        {v.freeHit && live ? <Text style={styles.freeHit}>FREE HIT</Text> : null}
      </View>

      {live ? (
        <View style={[styles.between, styles.gapTop]}>
          <View style={styles.flex}>
            <Text style={styles.label}>BATTING</Text>
            <Text style={styles.team} numberOfLines={1}>
              {cur.battingName}
            </Text>
          </View>
          <View style={styles.right}>
            <Text style={styles.bigScore}>{cur.score}</Text>
            <Text style={styles.dim}>{`${cur.overs} ov`}</Text>
          </View>
        </View>
      ) : (
        // A finished match as a TV summary (the site owner, 22 Dec 2026: "show summary score nicely bro. Like rn golden
        // team's font is big and the next team is small. We are used to Star sports type summary"): both innings in the
        // order they were batted, the same size, the winner's score in lilac; the result under them. Under each innings its
        // top batter and the other side's best bowler in it ("With highest batter and opposition bowler").
        <View style={[styles.final, styles.gapTop]} accessibilityLabel={finals.map((i) => `${i.battingName} ${i.score}, ${i.overs} overs`).join('. ')}>
          <Text style={styles.label}>FINAL SCORE</Text>
          {finals.map((i, k) => {
            const won = v.result?.winner != null && v.result.winner === i.batting;
            const bat = [...i.batters].filter((b) => b.balls > 0 || b.runs > 0).sort((x, y) => y.runs - x.runs || x.balls - y.balls)[0] ?? null;
            const bowl = [...i.bowlers].filter((b) => b.balls > 0).sort((x, y) => y.wickets - x.wickets || x.runs - y.runs || y.balls - x.balls)[0] ?? null;
            return (
              <View key={i.index} style={k > 0 ? styles.finalRule : null}>
                <View style={styles.finalRow}>
                  <Text style={[styles.finalTeam, won ? styles.finalWon : null]} numberOfLines={1}>
                    {i.battingName}
                  </Text>
                  <Text style={[styles.finalScore, won ? styles.finalWon : null]}>{i.score}</Text>
                  <Text style={styles.finalOvers}>{`(${i.overs})`}</Text>
                </View>
                {bat || bowl ? (
                  <View style={styles.finalStars}>
                    <View style={styles.flex}>
                      {bat ? (
                        <>
                          <Text style={styles.oatBold} numberOfLines={1}>
                            {bat.name}
                          </Text>
                          <Text style={styles.dim}>{`${bat.runs}${bat.status === 'out' ? '' : '*'} (${bat.balls})`}</Text>
                        </>
                      ) : null}
                    </View>
                    <View style={[styles.flex, styles.right]}>
                      {bowl ? (
                        <>
                          <Text style={[styles.oatBold, styles.textRight]} numberOfLines={1}>
                            {bowl.name}
                          </Text>
                          <Text style={[styles.dim, styles.textRight]}>{`${bowl.wickets}/${bowl.runs} (${bowl.overs})`}</Text>
                        </>
                      ) : null}
                    </View>
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      )}

      {live && other ? (
        <View style={[styles.between, styles.gapSmall]}>
          <Text style={styles.dim} numberOfLines={1}>
            {`${other.battingName}  ${other.score}`}
          </Text>
          <Text style={styles.oatBold}>{`${other.overs} ov`}</Text>
        </View>
      ) : null}

      {live && cur.crr != null ? (
        <View style={[styles.between, styles.gapSmall]}>
          <Text style={styles.dim}>{cur.target != null ? `Target ${cur.target}` : cur.projected != null ? `Projected ${cur.projected}` : ''}</Text>
          <Text style={styles.dim}>
            {v.chase?.rrr != null ? `RRR ${v.chase.rrr.toFixed(2)} · ` : ''}CRR {cur.crr.toFixed(2)}
          </Text>
        </View>
      ) : null}

      {v.result ? (
        <View style={styles.needBar}>
          <Text style={styles.needText}>{v.result.text}</Text>
        </View>
      ) : live && v.chase && v.chase.runsNeeded > 0 ? (
        <View style={styles.needBar} accessibilityLabel={v.chase.text}>
          <Text style={styles.needText}>
            {'NEED '}
            <Text style={styles.needBig}>{v.chase.runsNeeded}</Text>
            {v.chase.runsNeeded === 1 ? ' RUN' : ' RUNS'}
            <Text style={styles.needSmall}>{`  from ${v.chase.ballsLeft} ${v.chase.ballsLeft === 1 ? 'ball' : 'balls'}`}</Text>
          </Text>
        </View>
      ) : live && v.headline ? (
        <Text style={[styles.oatBold, styles.gapTop]}>{v.headline}</Text>
      ) : null}

      {live && (cur.striker || cur.nonStriker || cur.bowler) ? (
        <View style={[styles.divider, styles.people]}>
          {[cur.striker, cur.nonStriker]
            .filter((b) => b !== null)
            .map((b) => (
              <View key={b!.id} style={styles.between}>
                <Text style={b!.onStrike ? styles.oatBold : styles.oat} numberOfLines={1}>
                  {`${b!.name}${b!.onStrike ? '*' : ''}  ${b!.runs} (${b!.balls})`}
                </Text>
                <Text style={styles.dim}>{`SR ${sr(b!.runs, b!.balls)}`}</Text>
              </View>
            ))}
          {cur.bowler ? (
            <View style={styles.between}>
              <Text style={styles.dim} numberOfLines={1}>
                {'Bowling '}
                <Text style={styles.oatBold}>{cur.bowler.name}</Text>
              </Text>
              <Text style={styles.oatBold}>{`${cur.bowler.wickets}-${cur.bowler.runs} (${cur.bowler.overs})`}</Text>
            </View>
          ) : null}
          {cur.partnership ? <Text style={styles.dim}>{`Partnership ${cur.partnership.runs} (${cur.partnership.balls})`}</Text> : null}
        </View>
      ) : null}

      {live && cur.thisOver && cur.thisOver.balls.length ? (
        <View style={[styles.divider, styles.overRow]}>
          <Text style={styles.label}>{cur.thisOver.complete ? `OVER ${cur.thisOver.number}` : 'THIS OVER'}</Text>
          <View style={styles.dots}>
            {cur.thisOver.balls.map((b, i) => (
              <BallDot key={i} chip={b.chip} tone={b.tone} />
            ))}
          </View>
        </View>
      ) : null}
    </LinearGradient>
  );
}

const firstName = (s: string) => (s.split(' ')[0] || s).slice(0, 9);

/** Runs per over, one bar each, wicket overs in red, the overs still to come as dashes. */
export function OverBars({ inn }: { inn: InningsView }) {
  const theme = useTheme();
  const overs: (OverView | null)[] = [...inn.byOver];
  const total = Math.ceil(inn.maxBalls / 6);
  for (let i = overs.length; i < Math.min(total, overs.length + 3); i++) overs.push(null);
  if (!inn.byOver.length) return null;
  const top = Math.max(6, ...inn.byOver.map((o) => o.runs));
  const H = 64;
  return (
    <Card>
      <View style={styles.between}>
        <ThemedText style={[styles.cardKicker, { color: theme.textSecondary }]}>RUNS PER OVER · BOWLER</ThemedText>
        <ThemedText style={[styles.cardKicker, { color: theme.textSecondary }]}>{inn.battingName.toUpperCase()}</ThemedText>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.bars}>
        {overs.map((o, i) => (
          <View key={i} style={styles.barCol} accessibilityLabel={o ? `Over ${o.number}, ${o.runs} runs${o.wickets ? `, ${o.wickets} wickets` : ''}, ${o.bowlerName}` : `Over ${i + 1} to come`}>
            <ThemedText style={[styles.barNum, { color: theme.text }]}>{o ? String(o.runs) : ''}</ThemedText>
            <View style={[styles.barTrack, { height: H }]}>{o ? <View style={[styles.bar, { height: Math.max(4, (o.runs / top) * H), backgroundColor: o.wickets ? RED : theme.accent }]} /> : null}</View>
            <ThemedText style={[styles.barOv, { color: theme.textSecondary }]}>{`Ov ${i + 1}`}</ThemedText>
            <ThemedText style={[styles.barWho, { color: theme.text }]} numberOfLines={1}>
              {o ? firstName(o.bowlerName) : '—'}
            </ThemedText>
          </View>
        ))}
      </ScrollView>
    </Card>
  );
}

/** The latest balls, newest first: 3.5 · (1) · Tariq to Abdul. */
export function BallByBall({ lines, count = 12 }: { lines: CommentaryLine[]; count?: number }) {
  const theme = useTheme();
  const balls = lines
    .filter((l) => l.kind === 'ball')
    .slice(-count)
    .reverse();
  if (!balls.length) return null;
  return (
    <Card>
      <View style={styles.between}>
        <ThemedText style={[styles.cardKicker, { color: theme.textSecondary }]}>BALL BY BALL</ThemedText>
        <ThemedText style={[styles.cardKicker, { color: theme.link }]}>{`LATEST ${balls.length} BALLS`}</ThemedText>
      </View>
      {balls.map((l, i) => (
        <View key={l.key} style={[styles.bbbRow, i < balls.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: theme.border }]}>
          <ThemedText style={[styles.bbbOver, { color: theme.textSecondary }]}>{l.label}</ThemedText>
          <BallDot chip={l.chip ?? '•'} tone={l.tone} size={24} onStage={false} />
          <ThemedText type="small" style={[styles.flex, l.wicket && { color: theme.danger, fontWeight: 700 }]} numberOfLines={2}>
            {l.text}
          </ThemedText>
        </View>
      ))}
    </Card>
  );
}

/** Football, badminton and the rest: the same stage, two big scores. */
export function BoardHero({ v }: { v: BoardView }) {
  const live = v.status === 'live';
  const side = (s: 'a' | 'b') => (
    <View style={styles.side}>
      <Text style={styles.sideName} numberOfLines={2}>
        {v.teams[s].name}
      </Text>
      <Text style={styles.sideScore}>{v.current ? v.current[s] : String(v.teams[s].score)}</Text>
      {v.current ? <Text style={styles.dim}>{`${v.scoreUnit} ${v.teams[s].score}`}</Text> : null}
      {v.server === s ? <Text style={styles.serve}>● Serving</Text> : null}
    </View>
  );
  return (
    <LinearGradient colors={STAGE} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.stage}>
      <View style={styles.between}>
        <Text style={styles.kicker} numberOfLines={1}>
          {[v.sportName, v.period?.label, v.currentLabel].filter(Boolean).join(' · ').toUpperCase()}
        </Text>
        <LiveChip live={live} />
      </View>
      <View style={styles.sides}>
        {side('a')}
        <Text style={styles.vs}>{v.current ? 'vs' : '–'}</Text>
        {side('b')}
      </View>
      {v.result ? (
        <View style={styles.needBar}>
          <Text style={styles.needText}>{v.result.text}</Text>
        </View>
      ) : null}
      {v.notices.length ? <Text style={[styles.freeHit, styles.center]}>{v.notices.join(' · ')}</Text> : null}
      {v.serveNote ? <Text style={[styles.dim, styles.center]}>{v.serveNote}</Text> : null}
    </LinearGradient>
  );
}

/** What happened, newest first. */
export function BoardTimeline({ lines, count = 12 }: { lines: TimelineLine[]; count?: number }) {
  const theme = useTheme();
  const shown = lines.slice(-count).reverse();
  if (!shown.length) return null;
  return (
    <Card>
      <ThemedText style={[styles.cardKicker, { color: theme.textSecondary }]}>WHAT HAPPENED</ThemedText>
      {shown.map((l, i) => (
        <View key={l.key} style={[styles.bbbRow, i < shown.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: theme.border }]}>
          <ThemedText style={[styles.bbbOver, { color: theme.textSecondary }]}>{l.when ?? ''}</ThemedText>
          <View style={[styles.toneDot, { backgroundColor: l.tone === 'score' ? theme.accent : l.tone === 'card' ? AMBER : l.tone === 'end' ? theme.primary : theme.border }]} />
          <ThemedText type="small" style={[styles.flex, l.tone === 'end' && { fontWeight: 700 }]} numberOfLines={2}>
            {l.text}
          </ThemedText>
          {l.score ? <ThemedText type="smallBold">{l.score}</ThemedText> : null}
        </View>
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  stage: { borderRadius: 24, padding: Spacing.three, gap: 2, overflow: 'hidden' },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two },
  right: { alignItems: 'flex-end' },
  gapTop: { marginTop: Spacing.two },
  gapSmall: { marginTop: Spacing.one },
  kicker: { color: OAT_DIM, fontSize: 11, lineHeight: 14, fontWeight: 800, letterSpacing: 1, flexShrink: 1 },
  label: { color: OAT_DIM, fontSize: 11, lineHeight: 14, fontWeight: 700, letterSpacing: 1.2 },
  team: { color: OAT, fontSize: 20, lineHeight: 26, fontWeight: 800 },
  bigScore: { color: Brand.lilac, fontSize: 44, lineHeight: 50, fontWeight: 900, letterSpacing: -1 },
  final: { gap: 2 },
  finalRow: { flexDirection: 'row', alignItems: 'baseline', gap: Spacing.two, paddingVertical: 6 },
  finalRule: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'rgba(239,232,218,0.22)' },
  finalTeam: { flex: 1, color: OAT, fontSize: 18, lineHeight: 24, fontWeight: 800 },
  finalScore: { color: OAT, fontSize: 26, lineHeight: 32, fontWeight: 900, fontVariant: ['tabular-nums'] },
  finalOvers: { color: OAT_DIM, fontSize: 13, lineHeight: 18, minWidth: 44, textAlign: 'right', fontVariant: ['tabular-nums'] },
  finalWon: { color: Brand.lilac },
  finalStars: { flexDirection: 'row', gap: Spacing.three, paddingBottom: 8 },
  textRight: { textAlign: 'right' },
  dim: { color: OAT_DIM, fontSize: 13, lineHeight: 18 },
  oat: { color: OAT, fontSize: 14, lineHeight: 20, flexShrink: 1 },
  oatBold: { color: OAT, fontSize: 14, lineHeight: 20, fontWeight: 700, flexShrink: 1 },
  targetChip: { backgroundColor: Brand.oatmeal, borderRadius: Radius.pill, paddingHorizontal: 10, paddingVertical: 3 },
  targetText: { color: Brand.pine, fontSize: 11, lineHeight: 14, fontWeight: 900, letterSpacing: 0.6 },
  liveChip: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: Radius.pill, paddingHorizontal: 9, paddingVertical: 3 },
  liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#fff' },
  liveText: { color: '#fff', fontSize: 11, lineHeight: 14, fontWeight: 900, letterSpacing: 0.8 },
  freeHit: { color: Brand.lilac, fontSize: 12, lineHeight: 16, fontWeight: 900, letterSpacing: 1 },
  needBar: { marginTop: Spacing.three, backgroundColor: Brand.lilac, borderRadius: 14, paddingVertical: 10, paddingHorizontal: Spacing.three, alignItems: 'center' },
  needText: { color: Brand.onAccent, fontSize: 15, lineHeight: 22, fontWeight: 900, textAlign: 'center' },
  needBig: { fontSize: 22, lineHeight: 26 },
  needSmall: { fontSize: 12, fontWeight: 700 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderColor: LINE, marginTop: Spacing.three, paddingTop: Spacing.three },
  people: { gap: 4 },
  overRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  dots: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, flex: 1 },
  dot: { alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, paddingHorizontal: 4 },
  dotText: { fontWeight: 800 },
  cardKicker: { fontSize: 11, lineHeight: 14, fontWeight: 800, letterSpacing: 1 },
  bars: { gap: 10, paddingTop: Spacing.two },
  barCol: { width: 48, alignItems: 'center', gap: 2 },
  barNum: { fontSize: 12, lineHeight: 16, fontWeight: 800 },
  barTrack: { width: 40, justifyContent: 'flex-end' },
  bar: { width: 40, borderTopLeftRadius: 6, borderTopRightRadius: 6 },
  barOv: { fontSize: 11, lineHeight: 14 },
  barWho: { fontSize: 11, lineHeight: 14, fontWeight: 700 },
  bbbRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingVertical: 8 },
  bbbOver: { minWidth: 34, fontSize: 12, lineHeight: 16, fontWeight: 700 },
  toneDot: { width: 10, height: 10, borderRadius: 5 },
  sides: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, marginTop: Spacing.three },
  side: { flex: 1, alignItems: 'center', gap: 2 },
  sideName: { color: OAT, fontSize: 15, lineHeight: 20, fontWeight: 700, textAlign: 'center' },
  sideScore: { color: Brand.lilac, fontSize: 52, lineHeight: 60, fontWeight: 900 },
  vs: { color: OAT_DIM, fontSize: 18, fontWeight: 700 },
  serve: { color: Brand.oatmeal, fontSize: 11, lineHeight: 14, fontWeight: 700 },
});
