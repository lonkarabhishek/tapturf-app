import { LinearGradient } from 'expo-linear-gradient';
import * as Linking from 'expo-linking';
import * as Sharing from 'expo-sharing';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Animated, Easing, Modal, Pressable, Share, StyleSheet, View } from 'react-native';
import { Text } from '@/components/app-text';
import { SafeAreaView } from 'react-native-safe-area-context';
import { captureRef } from 'react-native-view-shot';

import { Photo } from '@/components/auction';
import { AuctionLogo } from '@/components/auction-cards';
import { AU, TeamMark } from '@/components/auction-arena';
import { Hammer } from '@/components/auction-hammer';
import { Icon } from '@/components/icons';
import { useHistory } from '@/components/auction-extras';
import { amount, highlights, minutesWords, SLIDE_MS, type Slide } from '@/lib/auctionHighlights';
import { useSound } from '@/lib/auctionSound';
import { haptic } from '@/lib/haptics';
import { ROLE_LABEL, type Auction } from '@/shared/auction/types';

/**
 * Auction highlights: the auction's story so far (or the whole of it once
 * it is finished), played full screen like a story. Slides come from the
 * auction and its history (lib/auctionHighlights.ts): the numbers counting
 * up, the first hammer, the top three counted down with the gavel, the
 * bidding war, the steal, the busiest and the biggest-spending teams, every
 * squad, what is left, and a finale. Tap the right side for the next slide,
 * the left for the one before, hold to pause. Any slide can be shared as a
 * picture.
 */

const SITE = 'https://www.tapturf.in';

export function HighlightsButton({ a }: { a: Auction }) {
  const [open, setOpen] = useState(false);
  const sold = a.players.some((p) => p.status === 'sold');
  if (!sold) return null;
  return (
    <>
      <Pressable
        onPress={() => {
          haptic.select();
          setOpen(true);
        }}
        accessibilityRole="button"
        accessibilityLabel={a.status === 'done' ? 'Watch the auction highlights' : 'Watch the highlights so far'}
        style={({ pressed }) => [styles.entry, pressed && { opacity: 0.85 }]}>
        <LinearGradient colors={['#B5A2DC', '#7E66C2']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
        <View style={styles.playCircle}>
          <Icon name="live" size={18} color="#2A1F4A" />
        </View>
        <View style={styles.flex}>
          <Text style={styles.entryTitle}>{a.status === 'done' ? 'Watch the highlights' : 'Highlights so far'}</Text>
          <Text style={styles.entrySub}>{a.status === 'done' ? 'How the auction went, start to finish' : 'How the auction has gone till now'}</Text>
        </View>
        <Text style={styles.entryChev}>›</Text>
      </Pressable>
      {open ? <HighlightsPlayer a={a} onClose={() => setOpen(false)} /> : null}
      {a.status === 'done' ? <HighlightsVideoLink code={a.code} /> : null}
    </>
  );
}

/**
 * The auction's highlights as a video to share (the site owner, 24 Dec 2026: "Add the button first"): the website
 * makes the MP4 on the phone (its "Highlights video" button, components/auction/results/HighlightsVideo.tsx), so
 * this opens the auction's page there in the phone's own browser, which he has made one in. The address is the bare
 * domain on purpose: the app claims only www.tapturf.in pages (app.json associatedDomains and intentFilters), so the
 * phone gives tapturf.in to its browser, and the site sends it on to www there. [Inference, not checked on a phone:
 * a redirect inside the browser does not hand the page back to the app, as a www link opened from here could.] The
 * video itself in the app needs a store build; this needs only an update.
 */
export const highlightsVideoUrl = (code: string) => `https://tapturf.in/auction/${code}`;

function HighlightsVideoLink({ code }: { code: string }) {
  const open = () => {
    haptic.select();
    const url = highlightsVideoUrl(code);
    void Linking.openURL(url).catch(() => WebBrowser.openBrowserAsync(url).catch(() => {}));
  };
  return (
    <Pressable
      onPress={open}
      accessibilityRole="link"
      accessibilityLabel="Make a highlights video. Opens the auction on tapturf.in in your browser; tap Highlights video at the top there."
      style={({ pressed }) => [styles.videoRow, pressed && { opacity: 0.85 }]}>
      <View style={styles.videoIcon}>
        <Icon name="external" size={16} color="#1F1538" />
      </View>
      <View style={styles.flex}>
        <Text style={styles.videoTitle}>Make a highlights video</Text>
        <Text style={styles.videoSub}>{'Opens tapturf.in in your browser. Tap "Highlights video" at the top, then share it.'}</Text>
      </View>
      <Text style={styles.videoChev}>›</Text>
    </Pressable>
  );
}

function HighlightsPlayer({ a, onClose }: { a: Auction; onClose: () => void }) {
  const history = useHistory(a.code, a.rev);
  const { load } = history;
  const [ready, setReady] = useState(false);
  useEffect(() => {
    void load().then(() => setReady(true));
  }, [load]);
  const slides = highlights(a, history.items);
  const [i, setI] = useState(0);
  const [progress] = useState(() => new Animated.Value(0));
  const paused = useRef(false);
  const shot = useRef<ComponentRef<typeof View>>(null);
  const sound = useSound();
  const slide = slides[Math.min(i, slides.length - 1)];

  // Each slide's bar fills over its time, then the next slide comes.
  useEffect(() => {
    if (!ready) return;
    progress.setValue(0);
    const run = Animated.timing(progress, { toValue: 1, duration: SLIDE_MS[slide.kind], easing: Easing.linear, useNativeDriver: false });
    run.start(({ finished }) => {
      if (finished) setI((n) => Math.min(n + 1, slides.length - 1));
    });
    return () => run.stop();
  }, [i, ready, slide.kind, slides.length, progress]);

  // The gavel for a sale shown, a bid knock for the war.
  const { play } = sound;
  useEffect(() => {
    if (!ready) return;
    if (slide.kind === 'top' || slide.kind === 'first') {
      const t = setTimeout(() => play('sold'), 600);
      return () => clearTimeout(t);
    }
    if (slide.kind === 'war') play('bid');
  }, [i, ready, slide.kind, play]);

  const go = (d: number) => {
    haptic.select();
    setI((n) => Math.max(0, Math.min(slides.length - 1, n + d)));
  };
  const hold = () => {
    paused.current = true;
    progress.stopAnimation();
  };
  const release = () => {
    if (!paused.current) return;
    paused.current = false;
    progress.stopAnimation((v) => {
      Animated.timing(progress, { toValue: 1, duration: Math.max(200, (1 - v) * SLIDE_MS[slide.kind]), easing: Easing.linear, useNativeDriver: false }).start(({ finished }) => {
        if (finished) setI((n) => Math.min(n + 1, slides.length - 1));
      });
    });
  };
  const share = async () => {
    hold();
    try {
      const uri = await captureRef(shot, { format: 'png', quality: 1 });
      await Sharing.shareAsync(uri, { mimeType: 'image/png', UTI: 'public.png', dialogTitle: `${a.name} highlights` });
    } catch {
      void Share.share({ message: `${a.name} on TapTurf: ${SITE}/auction/${a.code}` }).catch(() => {});
    }
    release();
  };

  return (
    <Modal visible animationType="fade" presentationStyle="fullScreen" onRequestClose={onClose}>
      <View style={styles.player}>
        <View ref={shot} collapsable={false} style={StyleSheet.absoluteFill}>
          <Backdrop slide={slide} />
          <SafeAreaView style={styles.flex} edges={['top', 'bottom']}>
            <View style={styles.bars}>
              {slides.map((_, k) => (
                <View key={k} style={styles.barTrack}>
                  {k < i ? (
                    <View style={[styles.barFill, { width: '100%' }]} />
                  ) : k === i ? (
                    <Animated.View style={[styles.barFill, { width: progress.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }]} />
                  ) : null}
                </View>
              ))}
            </View>
            <View style={styles.headRow}>
              <AuctionLogo c={{ code: a.code, logo: a.logo ?? 0, name: a.name }} size={30} />
              <Text style={styles.headName} numberOfLines={1}>
                {a.name}
              </Text>
            </View>
            <View style={styles.stage}>{ready ? <SlideView key={i} a={a} s={slide} /> : <Text style={styles.dim}>Getting the highlights ready...</Text>}</View>
            <Text style={styles.watermark}>{`tapturf.in/auction/${a.code}`}</Text>
          </SafeAreaView>
        </View>
        {/* Tap zones over the slide: back, pause while held, next. */}
        <View style={styles.zones} pointerEvents="box-none">
          <Pressable style={styles.zoneLeft} onPress={() => go(-1)} onLongPress={hold} onPressOut={release} delayLongPress={250} accessibilityLabel="Previous" />
          <Pressable style={styles.zoneRight} onPress={() => (i === slides.length - 1 ? onClose() : go(1))} onLongPress={hold} onPressOut={release} delayLongPress={250} accessibilityLabel="Next" />
        </View>
        <SafeAreaView style={styles.controls} edges={['top', 'bottom']} pointerEvents="box-none">
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" hitSlop={12} style={styles.close}>
            <Icon name="close" size={24} color="#fff" />
          </Pressable>
          <View style={styles.flex} pointerEvents="none" />
          <View style={styles.bottomRow}>
            <Pressable onPress={() => void share()} accessibilityRole="button" style={styles.shareBtn}>
              <Icon name="share" size={16} color="#1a1206" />
              <Text style={styles.shareText}>Share this</Text>
            </Pressable>
            <Pressable onPress={sound.toggle} accessibilityRole="button" accessibilityLabel={sound.on ? 'Sound off' : 'Sound on'} style={styles.soundBtn}>
              <Text style={styles.soundText}>{sound.on ? 'Sound on' : 'Sound off'}</Text>
            </Pressable>
          </View>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

/** The colour behind a slide: the team's on a team's moment, the gold of a top buy, else the night pitch. */
function Backdrop({ slide }: { slide: Slide }) {
  const tint = 'team' in slide && slide.team ? slide.team.color : slide.kind === 'top' ? '#C9962B' : slide.kind === 'war' ? '#B83A3A' : '#4E7A5E';
  return (
    <>
      <LinearGradient colors={['#0E1611', '#16211A', '#0B110D']} style={StyleSheet.absoluteFill} />
      <LinearGradient colors={[`${tint}AA`, `${tint}22`, 'rgba(0,0,0,0)']} start={{ x: 0.5, y: 0 }} end={{ x: 0.5, y: 0.9 }} style={StyleSheet.absoluteFill} />
    </>
  );
}

/** Rises into place, after `delay` ms. */
function Rise({ delay = 0, children, from = 24 }: { delay?: number; children: ReactNode; from?: number }) {
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: 520, delay, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [v, delay]);
  return <Animated.View style={{ opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [from, 0] }) }] }}>{children}</Animated.View>;
}

/** Pops in, bigger than life, then settles. */
function Pop({ delay = 0, children }: { delay?: number; children: ReactNode }) {
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.sequence([Animated.delay(delay), Animated.spring(v, { toValue: 1, friction: 5, tension: 90, useNativeDriver: true })]).start();
  }, [v, delay]);
  return <Animated.View style={{ opacity: v, transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1.8, 1] }) }] }}>{children}</Animated.View>;
}

/** A number counting up to its value. */
function CountUp({ to, format, delay = 0, style }: { to: number; format: (n: number) => string; delay?: number; style: object }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    let t: ReturnType<typeof setInterval> | null = null;
    const s = setTimeout(() => {
      const steps = 30;
      let k = 0;
      t = setInterval(() => {
        k += 1;
        setN(k >= steps ? to : Math.round((to * k) / steps));
        if (k >= steps && t) clearInterval(t);
      }, 33);
    }, delay);
    return () => {
      clearTimeout(s);
      if (t) clearInterval(t);
    };
  }, [to, delay]);
  return <Text style={style}>{format(n)}</Text>;
}

function SlideView({ a, s }: { a: Auction; s: Slide }) {
  const money = (n: number) => amount(a, n);
  switch (s.kind) {
    case 'intro':
      return (
        <View style={styles.center}>
          <Pop>
            <AuctionLogo c={{ code: a.code, logo: a.logo ?? 0, name: a.name }} size={110} />
          </Pop>
          <Rise delay={300}>
            <Text style={styles.kicker}>{s.done ? 'THE FULL STORY' : 'THE STORY SO FAR'}</Text>
          </Rise>
          <Rise delay={450}>
            <Text style={styles.huge}>{a.name}</Text>
          </Rise>
          <Rise delay={650}>
            <Text style={styles.sub}>{s.done ? 'Auction highlights' : 'Auction highlights, live'}</Text>
          </Rise>
        </View>
      );
    case 'numbers':
      return (
        <View style={styles.center}>
          <Rise>
            <Text style={styles.kicker}>BY THE NUMBERS</Text>
          </Rise>
          <Rise delay={200}>
            <CountUp to={s.spent} format={money} delay={300} style={styles.giant} />
            <Text style={styles.sub}>spent on players</Text>
          </Rise>
          <View style={styles.statRow}>
            <Rise delay={700}>
              <Stat n={s.sold} label="sold" />
            </Rise>
            {s.pre ? (
              <Rise delay={850}>
                <Stat n={s.pre} label="pre-selected" />
              </Rise>
            ) : null}
            <Rise delay={1000}>
              <Stat n={s.teams} label="teams" />
            </Rise>
          </View>
          <View style={styles.statRow}>
            {s.bids != null ? (
              <Rise delay={1200}>
                <Stat n={s.bids} label="bids" />
              </Rise>
            ) : null}
            {s.minutes ? (
              <Rise delay={1350}>
                <View style={styles.stat}>
                  <Text style={styles.statN}>{minutesWords(s.minutes)}</Text>
                  <Text style={styles.statL}>of bidding</Text>
                </View>
              </Rise>
            ) : null}
          </View>
        </View>
      );
    case 'first':
    case 'top':
      return (
        <View style={styles.center}>
          <Rise>
            <Text style={styles.kicker}>{s.kind === 'first' ? 'THE FIRST HAMMER' : s.rank === 1 ? 'THE BIGGEST BUY' : `NUMBER ${s.rank}`}</Text>
          </Rise>
          <Rise delay={150}>
            <View style={[styles.photoRing, { borderColor: s.team.color }]}>
              <Photo a={a} p={s.player} size={150} radius={36} />
            </View>
          </Rise>
          <Rise delay={350}>
            <Text style={styles.big}>{s.player.name}</Text>
            {s.player.role ? <Text style={styles.sub}>{ROLE_LABEL[s.player.role]}</Text> : null}
          </Rise>
          <View style={styles.hammerRow}>
            <Hammer knock="sold" play size={70} />
          </View>
          <Pop delay={600}>
            <Text style={[styles.giant, styles.gold]}>{money(s.price)}</Text>
          </Pop>
          <Rise delay={900}>
            <View style={styles.teamLine}>
              <TeamMark code={a.code} team={s.team} size={30} />
              <Text style={styles.teamName}>{s.team.name}</Text>
            </View>
            {s.kind === 'top' && s.times ? <Text style={styles.sub}>{`${s.times}x the base price`}</Text> : null}
          </Rise>
        </View>
      );
    case 'war':
      return (
        <View style={styles.center}>
          <Rise>
            <Text style={[styles.kicker, { color: '#FF8A8A' }]}>THE BIDDING WAR</Text>
          </Rise>
          <Rise delay={150}>
            <Photo a={a} p={s.player} size={120} radius={30} />
          </Rise>
          <Rise delay={300}>
            <Text style={styles.big}>{s.player.name}</Text>
          </Rise>
          <Pop delay={500}>
            <Text style={styles.giant}>{`${s.bids} bids`}</Text>
          </Pop>
          <View style={styles.marks}>
            {s.teams.map((t, k) => (
              <Rise key={t.id} delay={800 + k * 150}>
                <TeamMark code={a.code} team={t} size={44} />
              </Rise>
            ))}
          </View>
          <Rise delay={1300}>
            <Text style={styles.sub}>
              {s.won
                ? `${s.won.team.name} won it for ${money(s.won.price)}`
                : s.reversed
                  ? `${s.reversed.team.name} won it for ${money(s.reversed.price)}, then the sale was reversed.${s.final ? ` ${s.final.team.name} picked the player up later for ${money(s.final.price)}.` : ''}`
                  : s.final
                    ? `Later sold to ${s.final.team.name} for ${money(s.final.price)}`
                    : `${s.teams.length} teams fought for this one`}
            </Text>
          </Rise>
        </View>
      );
    case 'steal':
      return (
        <View style={styles.center}>
          <Rise>
            <Text style={[styles.kicker, { color: '#8BE0A4' }]}>STEAL OF THE AUCTION</Text>
          </Rise>
          <Rise delay={150}>
            <Photo a={a} p={s.player} size={130} radius={32} />
          </Rise>
          <Rise delay={300}>
            <Text style={styles.big}>{s.player.name}</Text>
            <Text style={styles.sub}>
              {[s.player.stats.runs != null ? `${s.player.stats.runs} runs` : null, s.player.stats.wickets != null ? `${s.player.stats.wickets} wickets` : null].filter(Boolean).join(' · ') || 'Bought at the base price'}
            </Text>
          </Rise>
          <Pop delay={600}>
            <Text style={[styles.giant, { color: '#8BE0A4' }]}>{money(s.price)}</Text>
          </Pop>
          <Rise delay={900}>
            <View style={styles.teamLine}>
              <TeamMark code={a.code} team={s.team} size={30} />
              <Text style={styles.teamName}>{`${s.team.name}, at base price`}</Text>
            </View>
          </Rise>
        </View>
      );
    case 'busy':
    case 'spender':
      return (
        <View style={styles.center}>
          <Rise>
            <Text style={styles.kicker}>{s.kind === 'busy' ? 'NEVER STOPPED BIDDING' : 'THE BIGGEST SPENDERS'}</Text>
          </Rise>
          <Pop delay={200}>
            <TeamMark code={a.code} team={s.team} size={120} />
          </Pop>
          <Rise delay={500}>
            <Text style={styles.big}>{s.team.name}</Text>
          </Rise>
          <Rise delay={700}>
            {s.kind === 'busy' ? <CountUp to={s.bids} format={(n) => `${n} bids`} delay={700} style={styles.giant} /> : <CountUp to={s.spent} format={money} delay={700} style={[styles.giant, styles.gold]} />}
          </Rise>
          <Rise delay={1100}>
            <Text style={styles.sub}>{s.kind === 'busy' ? `and ${s.won} players won` : `on ${s.players} players`}</Text>
          </Rise>
        </View>
      );
    case 'team':
      return (
        <View style={styles.teamSlide}>
          <Rise>
            <View style={styles.teamHead}>
              <TeamMark code={a.code} team={s.team} size={64} />
              <View style={styles.flex}>
                <Text style={styles.kicker}>THE SQUAD</Text>
                <Text style={styles.big} numberOfLines={2}>
                  {s.team.name}
                </Text>
              </View>
            </View>
          </Rise>
          {s.squad.map((p, k) => (
            <Rise key={p.id} delay={250 + k * 140} from={14}>
              <View style={styles.squadRow}>
                <Photo a={a} p={p} size={42} radius={12} />
                <View style={styles.flex}>
                  <Text style={styles.squadName} numberOfLines={1}>
                    {p.name}
                  </Text>
                  <Text style={styles.squadSub}>{[p.role ? ROLE_LABEL[p.role] : null, p.retained ? 'Pre-selected' : null].filter(Boolean).join(' · ')}</Text>
                </View>
                <Text style={styles.squadPrice}>{money(p.price ?? 0)}</Text>
              </View>
            </Rise>
          ))}
          <Rise delay={250 + s.squad.length * 140 + 150}>
            <Text style={styles.sub}>{`${s.count} players · spent ${money(s.spent)} · ${money(s.left)} left`}</Text>
          </Rise>
        </View>
      );
    case 'rest':
      return (
        <View style={styles.center}>
          <Rise>
            <Text style={styles.kicker}>{a.status === 'done' ? 'LEFT ON THE TABLE' : 'STILL TO COME'}</Text>
          </Rise>
          <View style={styles.statRow}>
            {s.unsold ? (
              <Pop delay={200}>
                <Stat n={s.unsold} label="unsold" />
              </Pop>
            ) : null}
            {s.upcoming ? (
              <Pop delay={400}>
                <Stat n={s.upcoming} label={a.status === 'done' ? 'not put up' : 'still to come'} />
              </Pop>
            ) : null}
          </View>
        </View>
      );
    case 'outro':
      return (
        <View style={styles.center}>
          <Pop>
            <AuctionLogo c={{ code: a.code, logo: a.logo ?? 0, name: a.name }} size={90} />
          </Pop>
          <Rise delay={300}>
            <Text style={styles.huge}>{s.done ? "That's a wrap" : 'To be continued'}</Text>
          </Rise>
          <Rise delay={550}>
            <Text style={styles.sub}>{s.done ? 'Every squad is set. See you on the turf.' : 'The auction is still going. Watch it live on TapTurf.'}</Text>
          </Rise>
          <Rise delay={800}>
            <Text style={styles.kicker}>MADE ON TAPTURF</Text>
          </Rise>
        </View>
      );
  }
}

function Stat({ n, label }: { n: number; label: string }) {
  return (
    <View style={styles.stat}>
      <CountUp to={n} format={(x) => String(x)} style={styles.statN} />
      <Text style={styles.statL}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  entry: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 20, padding: 14, overflow: 'hidden', minHeight: 64 },
  playCircle: { width: 38, height: 38, borderRadius: 19, backgroundColor: 'rgba(255,255,255,0.85)', alignItems: 'center', justifyContent: 'center' },
  entryTitle: { color: '#1F1538', fontSize: 16, fontWeight: '900' },
  entrySub: { color: '#2A1F4A', fontSize: 12, fontWeight: '600' },
  entryChev: { color: '#1F1538', fontSize: 24, fontWeight: '700' },
  // Its own colours, not the theme's: a light lilac card with dark words reads on the light page and in dark mode alike.
  videoRow: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 12, minHeight: 56, borderWidth: 1, borderColor: '#B5A2DC', backgroundColor: '#EFEAF8' },
  videoIcon: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#B5A2DC', alignItems: 'center', justifyContent: 'center' },
  videoTitle: { color: '#1F1538', fontSize: 15, fontWeight: '800' },
  videoSub: { color: '#3A2D5C', fontSize: 12, fontWeight: '600', marginTop: 1 },
  videoChev: { color: '#1F1538', fontSize: 22, fontWeight: '700' },
  player: { flex: 1, backgroundColor: '#0E1611' },
  bars: { flexDirection: 'row', gap: 3, paddingHorizontal: 10, paddingTop: 8 },
  barTrack: { flex: 1, height: 3, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.25)', overflow: 'hidden' },
  barFill: { height: 3, backgroundColor: '#fff' },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingTop: 12, paddingRight: 56 },
  headName: { color: '#fff', fontSize: 14, fontWeight: '800', flex: 1 },
  stage: { flex: 1, justifyContent: 'center', paddingHorizontal: 24, paddingBottom: 70 },
  center: { alignItems: 'center', gap: 14 },
  watermark: { color: 'rgba(255,255,255,0.45)', fontSize: 11, textAlign: 'center', paddingBottom: 80 },
  kicker: { color: AU.lilacLight, fontSize: 13, fontWeight: '900', letterSpacing: 3, textAlign: 'center' },
  huge: { color: '#fff', fontSize: 34, lineHeight: 40, fontWeight: '900', textAlign: 'center', letterSpacing: -0.8 },
  big: { color: '#fff', fontSize: 28, lineHeight: 33, fontWeight: '900', textAlign: 'center', letterSpacing: -0.5 },
  giant: { color: '#fff', fontSize: 48, lineHeight: 54, fontWeight: '900', textAlign: 'center', letterSpacing: -1 },
  gold: { color: '#F5C451' },
  sub: { color: 'rgba(255,255,255,0.8)', fontSize: 15, textAlign: 'center', marginTop: 4 },
  dim: { color: 'rgba(255,255,255,0.6)', fontSize: 15, textAlign: 'center' },
  statRow: { flexDirection: 'row', gap: 26, justifyContent: 'center', marginTop: 8 },
  stat: { alignItems: 'center' },
  statN: { color: '#fff', fontSize: 30, fontWeight: '900' },
  statL: { color: 'rgba(255,255,255,0.7)', fontSize: 13, fontWeight: '700' },
  photoRing: { borderWidth: 4, borderRadius: 42, padding: 3 },
  hammerRow: { height: 60, alignItems: 'center', justifyContent: 'center' },
  teamLine: { flexDirection: 'row', alignItems: 'center', gap: 10, justifyContent: 'center' },
  teamName: { color: '#fff', fontSize: 18, fontWeight: '800' },
  marks: { flexDirection: 'row', gap: 12, justifyContent: 'center', flexWrap: 'wrap' },
  teamSlide: { gap: 10 },
  teamHead: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 6 },
  squadRow: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: 'rgba(0,0,0,0.28)', borderRadius: 14, padding: 8 },
  squadName: { color: '#fff', fontSize: 16, fontWeight: '800' },
  squadSub: { color: 'rgba(255,255,255,0.65)', fontSize: 12 },
  squadPrice: { color: '#F5C451', fontSize: 16, fontWeight: '900' },
  zones: { position: 'absolute', left: 0, right: 0, flexDirection: 'row', top: 90, bottom: 90 },
  zoneLeft: { flex: 1 },
  zoneRight: { flex: 2 },
  controls: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  close: { position: 'absolute', right: 12, top: 52, width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  bottomRow: { flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingBottom: 12 },
  shareBtn: { flex: 1, flexDirection: 'row', gap: 8, minHeight: 48, borderRadius: 999, backgroundColor: '#F5C451', alignItems: 'center', justifyContent: 'center' },
  shareText: { color: '#1a1206', fontSize: 15, fontWeight: '900' },
  soundBtn: { minHeight: 48, borderRadius: 999, paddingHorizontal: 16, borderWidth: 1, borderColor: 'rgba(255,255,255,0.35)', alignItems: 'center', justifyContent: 'center' },
  soundText: { color: '#fff', fontSize: 14, fontWeight: '700' },
});
