import { Image } from 'expo-image';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { Text } from '@/components/app-text';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Icon } from '@/components/icons';
import { askSignIn } from '@/components/live-panel';
import { ThemedText } from '@/components/themed-text';
import { Brand, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { AI_COPY, aiConsentGiven, setAiConsent } from '@/lib/aiConsent';
import { askChips, askTapTurf, type AskContext, type AskTurn } from '@/lib/ask';
import type { AskAnswer, AskTurf, AskView } from '@/lib/askAnswer';
import { haptic } from '@/lib/haptics';
import { whereAmI } from '@/lib/location';
import { readKey, writeKey } from '@/lib/store';
import { useTurfPlace } from '@/lib/turfPlace';
import { ownerPhoto } from '@/lib/turfPhotos';

/**
 * Ask TapTurf in the app, drawn as the website's chat draws it
 * (components/ask on the website): the reply typing in, then the pictures
 * the answer carries: turf cards with photos, prices and free hours in
 * headed rows, a price chart, a comparison, a small map, a game draft,
 * tournament tiles, bars and tables, an owner's steps. Each page keeps its
 * own chat on this phone (30 turns), so it is there when you come back;
 * New chat starts again. The answers come from the website's own AI
 * (lib/ask.ts).
 */

type Msg = { id: number; q: string; a: AskAnswer | null; error: { why: string; text: string } | null; at: { lat: number; lng: number } | null; fresh?: boolean };

const THREAD_KEY = 'tapturf_ask_thread_v1';
const KEEP = 30;
const threadKey = (ctx?: AskContext) => `${THREAD_KEY}:${ctx?.live ? `live:${ctx.live}` : ctx?.tournament ? `tour:${ctx.tournament}` : ctx?.turfId ? `turf:${ctx.turfId}` : ctx?.turf ? `turf:${ctx.turf}` : 'home'}`;

/** The line under the chat, in words that fit the screen it was opened on: a match, a tournament, or turfs and games. */
function askNote(ctx?: AskContext): string {
  if (ctx?.live) return 'Answers are written by Claude, Anthropic’s AI, from this match’s scorecard, and can be wrong. The scorecard itself has the final word.';
  if (ctx?.tournament) return 'Answers are written by Claude, Anthropic’s AI, from this tournament’s table and scorecards, and can be wrong. The table itself has the final word.';
  return 'Answers are written by Claude, Anthropic’s AI, from what is on TapTurf, and can be wrong. Check with the turf before you go.';
}

/** The tools the app has its own screen for (an answer's tool link opens it here). */
const APP_TOOLS = new Set(['cricket-toss', 'umpire-counter', 'nrr-calculator', 'team-generator', 'expense-splitter', 'scorecard-maker', 'cricket-scorer', 'sport-scoreboard']);

export function AskButton({ ctx, title, city, compact }: { ctx?: AskContext; title: string; city?: string | null; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable
        onPress={() => {
          haptic.select();
          setOpen(true);
        }}
        accessibilityRole="button"
        accessibilityLabel={title}
        style={({ pressed }) => [compact ? styles.btnCompact : styles.btn, { backgroundColor: Brand.lilac }, pressed && styles.pressed]}>
        <Icon name="sparkle" size={18} color={Brand.onAccent} />
        <ThemedText style={[styles.btnText, { color: Brand.onAccent }]}>{compact ? 'Ask' : title}</ThemedText>
      </Pressable>
      {open ? <AskSheet ctx={ctx} title={title} city={city ?? ctx?.city ?? null} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function AskSheet({ ctx, title, city: cityProp, onClose }: { ctx?: AskContext; title: string; city: string | null; onClose: () => void }) {
  const theme = useTheme();
  // Where the player is, as the website's chat sends it with every question (its city preference and, once known,
  // the location): the place the Turfs tab is showing, then whatever "Use my location" found in this chat.
  const { source } = useTurfPlace();
  const city = cityProp ?? (source?.kind === 'city' ? source.city.id : null);
  const placeAt = source?.kind === 'gps' ? { lat: source.lat, lng: source.lng } : null;
  const [foundAt, setFoundAt] = useState<{ lat: number; lng: number } | null>(null);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [chips, setChips] = useState<string[]>([]);
  // Nothing is sent to the AI before the player allows it on this phone (lib/aiConsent.ts, Apple 5.1.2(i)).
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const nextId = useRef(1);
  const key = threadKey(ctx);

  useEffect(() => {
    void aiConsentGiven().then(setAllowed);
  }, []);

  const allow = async () => {
    haptic.tap();
    await setAiConsent(true);
    setAllowed(true);
  };

  // The page's chat from last time, and its first questions.
  useEffect(() => {
    let live = true;
    void readKey(key).then((raw) => {
      if (!live || !raw) return;
      try {
        const kept = (JSON.parse(raw) as Msg[]).filter((m) => m && typeof m.q === 'string').map((m) => ({ ...m, fresh: false }));
        nextId.current = Math.max(1, ...kept.map((m) => m.id + 1));
        setMsgs(kept);
        setTimeout(() => scroll.current?.scrollToEnd({ animated: false }), 50);
      } catch {
        // A broken copy starts a new chat.
      }
    });
    void askChips(ctx, city).then((c) => live && setChips(c));
    return () => {
      live = false;
    };
  }, [key, ctx, city]);

  const keep = (list: Msg[]) => void writeKey(key, JSON.stringify(list.filter((m) => m.a || m.error).slice(-KEEP)));

  const send = async (q: string, at: { lat: number; lng: number } | null = null) => {
    const question = q.trim();
    if (!question || busy || !allowed) return;
    setText('');
    setBusy(true);
    const id = nextId.current++;
    const before = msgs;
    setMsgs([...before, { id, q: question, a: null, error: null, at }]);
    setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 50);
    const history: AskTurn[] = before.filter((m) => m.a).map((m) => ({ user: m.q, reply: m.a!.reply, filters: m.a!.memo }));
    const r = await askTapTurf(question, { ctx, history, city, at: at ?? foundAt ?? placeAt });
    const done: Msg = { id, q: question, a: r.ok ? r.answer : null, error: r.ok ? null : { why: r.why, text: r.text }, at, fresh: true };
    const next = [...before, done];
    setMsgs(next);
    keep(next);
    setBusy(false);
    setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 120);
  };

  const newChat = () => {
    haptic.select();
    setMsgs([]);
    void writeKey(key, '');
  };

  const withLocation = async (q: string) => {
    const at = await whereAmI(true);
    if (at && at !== 'denied') {
      setFoundAt(at);
      void send(q, at);
    }
  };

  const go = (path: Parameters<typeof router.push>[0]) => {
    onClose();
    router.push(path);
  };
  const openHref = (href: string) => {
    const tool = /^\/tools\/([a-z-]+)$/.exec(href)?.[1];
    if (tool && APP_TOOLS.has(tool)) return go(`/tools/${tool}` as never);
    if (href.startsWith('/game/create')) return go('/game/new');
    // An auction the answer found, or the auction's front door, open in the app's own auction screens (the site owner, 23 Dec 2026: "Train our ai to answer about auctions as well").
    const auction = /^\/auction\/([a-z0-9]{12})$/.exec(href)?.[1];
    if (auction) return go({ pathname: '/auction/[code]', params: { code: auction } });
    // The Auctions page: the website's answer to watching with none live, or more than one (26 Dec 2026).
    if (href === '/auction' || href === '/auctions') return go('/auctions');
    void WebBrowser.openBrowserAsync(href.startsWith('http') ? href : `https://www.tapturf.in${href}`).catch(() => {});
  };

  const last = msgs[msgs.length - 1];
  const next = !allowed ? [] : last?.a ? last.a.followups : msgs.length ? [] : chips;
  const canType = allowed === true && !busy;

  return (
    <Modal visible animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}>
      <SafeAreaView style={[styles.flex, { backgroundColor: theme.background }]} edges={['top', 'bottom']}>
        {/* The text box rides up with the keyboard on both phones. */}
        <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <View style={[styles.head, { borderBottomColor: theme.border }]}>
            <View style={[styles.spark, { backgroundColor: Brand.lilac }]}>
              <Icon name="sparkle" size={16} color={Brand.onAccent} />
            </View>
            <ThemedText type="smallBold" style={styles.flex} numberOfLines={1}>
              {title}
            </ThemedText>
            {msgs.length ? (
              <Pressable onPress={newChat} accessibilityRole="button" accessibilityLabel="Start a new chat" hitSlop={8} style={[styles.newChat, { borderColor: theme.border }]}>
                <ThemedText type="small" style={{ fontWeight: '700' }}>
                  New chat
                </ThemedText>
              </Pressable>
            ) : null}
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" hitSlop={10} style={styles.close}>
              <Icon name="close" size={22} color={theme.text} />
            </Pressable>
          </View>

          <ScrollView ref={scroll} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive">
            {allowed === false ? (
              <View style={[styles.consent, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]} accessibilityLabel="Before you ask">
                <View style={[styles.bigSpark, styles.selfCenter, { backgroundColor: Brand.lilac }]}>
                  <Icon name="sparkle" size={28} color={Brand.onAccent} />
                </View>
                <ThemedText type="subtitle" style={styles.center}>
                  Before you ask
                </ThemedText>
                <ThemedText type="smallBold" style={styles.center}>
                  {AI_COPY.title}
                </ThemedText>
                <ThemedText type="small">{AI_COPY.ask}</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  {AI_COPY.more}
                </ThemedText>
                <Pressable onPress={() => void WebBrowser.openBrowserAsync('https://www.tapturf.in/privacy').catch(() => {})} accessibilityRole="link" hitSlop={8}>
                  <ThemedText type="smallBold" style={{ color: theme.link }}>
                    Read the privacy policy
                  </ThemedText>
                </Pressable>
                <View style={styles.consentBtns}>
                  <Pressable onPress={onClose} accessibilityRole="button" style={[styles.consentBtn, { borderColor: theme.border, borderWidth: 1 }]}>
                    <ThemedText type="smallBold">Not now</ThemedText>
                  </Pressable>
                  <Pressable onPress={() => void allow()} accessibilityRole="button" style={[styles.consentBtn, { backgroundColor: theme.primary }]}>
                    <ThemedText style={styles.mineText}>Allow</ThemedText>
                  </Pressable>
                </View>
              </View>
            ) : null}

            {!msgs.length && allowed ? (
              <View style={styles.welcome}>
                <View style={[styles.bigSpark, { backgroundColor: Brand.lilac }]}>
                  <Icon name="sparkle" size={28} color={Brand.onAccent} />
                </View>
                <ThemedText type="subtitle" style={styles.center}>
                  {ctx?.live ? 'Ask about this match' : ctx?.tournament ? 'Ask about this tournament' : ctx?.turf ? `Ask about ${ctx.turf}` : 'What are you playing today?'}
                </ThemedText>
                <ThemedText type="small" themeColor="textSecondary" style={styles.center}>
                  {ctx?.live || ctx?.tournament ? 'Answers come from the scorecards on TapTurf. Sign in to ask.' : 'Turfs, prices, free hours, games and tools, from what is on TapTurf.'}
                </ThemedText>
              </View>
            ) : null}

            {msgs.map((m) => (
              <View key={m.id} style={styles.turn}>
                <View style={[styles.mine, { backgroundColor: theme.primary }]}>
                  <ThemedText style={styles.mineText}>{m.q}</ThemedText>
                </View>
                {!m.a && !m.error ? <Thinking ctx={ctx} q={m.q} /> : null}
                {m.error ? (
                  <View style={[styles.reply, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
                    <ThemedText type="small">{m.error.text}</ThemedText>
                    {m.error.why === 'sign_in' || m.error.why === 'sign_in_live' ? (
                      <Pressable onPress={async () => (await askSignIn()) && void send(m.q)} accessibilityRole="button" style={[styles.inline, { backgroundColor: theme.primary }]}>
                        <ThemedText style={styles.mineText}>Sign in</ThemedText>
                      </Pressable>
                    ) : m.error.why === 'down' ? (
                      <Pressable onPress={() => void send(m.q)} accessibilityRole="button" style={[styles.inline, { borderColor: theme.border, borderWidth: 1 }]}>
                        <ThemedText type="smallBold">Try again</ThemedText>
                      </Pressable>
                    ) : null}
                  </View>
                ) : null}
                {m.a ? (
                  <Answer
                    a={m.a}
                    typing={!!m.fresh}
                    needsAt={!m.at}
                    onLocation={() => void withLocation(m.q)}
                    onTurf={(t) => go({ pathname: '/turf/[id]', params: { id: t.id } })}
                    onGame={(id) => go({ pathname: '/game/[id]', params: { id } })}
                    onHref={openHref}
                    onHost={() => go('/game/new')}
                  />
                ) : null}
              </View>
            ))}

            {next.length && !busy ? (
              <View style={styles.chips}>
                {next.map((c) => (
                  <Pressable
                    key={c}
                    onPress={() => void send(c)}
                    accessibilityRole="button"
                    style={({ pressed }) => [styles.chip, { borderColor: theme.border, backgroundColor: theme.backgroundElement }, pressed && styles.pressed]}>
                    <Icon name="sparkle" size={12} color={theme.link} />
                    <ThemedText type="small">{c}</ThemedText>
                  </Pressable>
                ))}
              </View>
            ) : null}
            <ThemedText type="small" themeColor="textSecondary" style={styles.note}>
              {askNote(ctx)}
            </ThemedText>
          </ScrollView>

          <View style={[styles.inputRow, { borderTopColor: theme.border, backgroundColor: theme.background }]}>
            <TextInput
              value={text}
              onChangeText={setText}
              placeholder={allowed === false ? 'Allow above to ask' : 'Ask a question'}
              placeholderTextColor={theme.textSecondary}
              editable={allowed === true}
              maxLength={160}
              returnKeyType="send"
              onSubmitEditing={() => void send(text)}
              onFocus={() => setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 250)}
              accessibilityLabel="Your question"
              style={[styles.input, { color: theme.text, backgroundColor: theme.backgroundElement, borderColor: theme.border }]}
            />
            <Pressable
              onPress={() => void send(text)}
              disabled={!canType || text.trim().length < 2}
              accessibilityRole="button"
              accessibilityLabel="Send"
              style={[styles.send, { backgroundColor: theme.primary }, (!canType || text.trim().length < 2) && styles.dim]}>
              <Icon name="sparkle" size={18} color="#fff" />
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Thinking and typing                                                 */
/* ------------------------------------------------------------------ */

function Thinking({ ctx, q }: { ctx?: AskContext; q: string }) {
  const theme = useTheme();
  const steps = ctx?.live
    ? ['Reading the scorecard', 'Checking the overs', 'Writing it up']
    : ctx?.tournament
      ? ['Reading the scorecards', 'Working out the table', 'Writing it up']
      : /game|play|join/i.test(q)
        ? ['Looking at games', 'Checking spots', 'Writing it up']
        : ['Reading your question', 'Looking through turfs', 'Checking prices and hours', 'Writing it up'];
  const [i, setI] = useState(0);
  const [dots, setDots] = useState(1);
  useEffect(() => {
    const t = setInterval(() => setI((n) => Math.min(n + 1, steps.length - 1)), 1600);
    const d = setInterval(() => setDots((n) => (n % 3) + 1), 400);
    return () => {
      clearInterval(t);
      clearInterval(d);
    };
  }, [steps.length]);
  return (
    <View style={[styles.thinking, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]} accessibilityLiveRegion="polite">
      <Icon name="sparkle" size={16} color={theme.link} />
      <ThemedText type="small" themeColor="textSecondary">{`${steps[i]}${'.'.repeat(dots)}`}</ThemedText>
    </View>
  );
}

/** The reply, typing in when it has just arrived. */
function Typed({ text, typing }: { text: string; typing: boolean }) {
  const [n, setN] = useState(typing ? 0 : text.length);
  useEffect(() => {
    if (!typing) return;
    const step = Math.max(2, Math.ceil(text.length / 60));
    const t = setInterval(() => setN((x) => Math.min(text.length, x + step)), 16);
    return () => clearInterval(t);
  }, [text, typing]);
  return <ThemedText>{text.slice(0, n)}</ThemedText>;
}

/* ------------------------------------------------------------------ */
/* An answer and its pictures                                          */
/* ------------------------------------------------------------------ */

function Answer({
  a,
  typing,
  needsAt,
  onLocation,
  onTurf,
  onGame,
  onHref,
  onHost,
}: {
  a: AskAnswer;
  typing: boolean;
  needsAt: boolean;
  onLocation: () => void;
  onTurf: (t: AskTurf) => void;
  onGame: (id: string) => void;
  onHref: (href: string) => void;
  onHost: () => void;
}) {
  const theme = useTheme();
  const byId = new Map(a.turfs.map((t) => [t.id, t]));
  const groups = a.rows.length ? splitRows(a.turfs, a.rows) : [{ label: null as string | null, turfs: a.turfs }];
  const card = [styles.reply, { backgroundColor: theme.backgroundElement, borderColor: theme.border }];
  return (
    <View style={styles.answer}>
      <View style={card}>
        {a.asOf ? (
          <View style={[styles.liveTag, { backgroundColor: '#E5484D' }]}>
            <Text style={styles.liveTagText}>{`LIVE · as of ${a.asOf}`}</Text>
          </View>
        ) : null}
        <Typed text={a.reply} typing={typing} />
        {a.answer && a.answer.text !== a.reply ? <ThemedText type="small">{a.answer.text}</ThemedText> : null}
        {(() => {
          // The website's line under an answer (components/ask/AskPanel.tsx): how many matched and what was widened, or what we don't list.
          const n = a.total;
          const widened = a.relaxed.length ? `, after widening ${a.relaxed.join(' and ')}.` : '.';
          const line =
            a.intent === 'find_turf' && n != null && !a.rows.length
              ? n === 0
                ? 'Nothing matched that. Try fewer conditions.'
                : `${n} match${n === 1 ? '' : 'es'}${widened}`
              : a.intent === 'find_game' && n != null
                ? n === 0
                  ? 'No open games match yet.'
                  : `${n} open game${n === 1 ? '' : 's'}${widened}`
                : (a.intent === 'compare' || a.intent === 'question') && a.missing.length
                  ? `I couldn't find ${a.missing.map((m) => `"${m}"`).join(' or ')} in our listings.`
                  : null;
          return line ? (
            <ThemedText type="small" themeColor="textSecondary">
              {line}
            </ThemedText>
          ) : null;
        })()}
        {a.verdict ? (
          <ThemedText type="small" themeColor="textSecondary">
            {a.verdict}
          </ThemedText>
        ) : null}
        {a.needsLocation && needsAt ? (
          <Pressable onPress={onLocation} accessibilityRole="button" style={[styles.inline, styles.row, { backgroundColor: theme.primary }]}>
            <Icon name="compass" size={16} color="#fff" />
            <ThemedText style={styles.mineText}>Use my location</ThemedText>
          </Pressable>
        ) : null}
        {a.answer?.link ? (
          <Pressable onPress={() => onHref(a.answer!.link!.href)} accessibilityRole="link">
            <ThemedText type="smallBold" style={{ color: theme.link }}>{`${a.answer.link.label} ↗`}</ThemedText>
          </Pressable>
        ) : null}
      </View>

      {groups.map((g, gi) =>
        g.turfs.length ? (
          <View key={gi} style={styles.group}>
            {g.label ? <ThemedText type="smallBold">{g.label}</ThemedText> : null}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.cards}>
              {g.turfs.map((t, i) => (
                <TurfCard key={t.id} t={t} n={a.map ? a.turfs.indexOf(t) + 1 : undefined} first={gi === 0 && i < 2} onPress={() => onTurf(t)} />
              ))}
            </ScrollView>
          </View>
        ) : null,
      )}

      {a.prices ? <PriceChart p={a.prices} names={byId} /> : null}
      {a.compare ? <Compare venues={a.compare} names={byId} /> : null}
      {a.map ? <MiniMap m={a.map} /> : null}
      {a.views.map((v, i) => (
        <ViewCard key={i} v={v} />
      ))}

      {a.host ? (
        <View style={card}>
          <ThemedText type="smallBold">Host this game</ThemedText>
          {a.host.lines.map((l) => (
            <View key={l.label} style={styles.kv}>
              <ThemedText type="small" themeColor="textSecondary" style={styles.kvKey}>
                {l.label}
              </ThemedText>
              <ThemedText type="small" style={styles.flex}>
                {l.value}
              </ThemedText>
            </View>
          ))}
          {a.host.turf ? <ThemedText type="small">{`At ${a.host.turf.name}`}</ThemedText> : null}
          <Pressable onPress={onHost} accessibilityRole="button" style={[styles.inline, { backgroundColor: theme.primary }]}>
            <ThemedText style={styles.mineText}>Host a game</ThemedText>
          </Pressable>
        </View>
      ) : null}

      {a.owner ? (
        <View style={card}>
          {a.owner.steps.map((s, i) => (
            <View key={i} style={styles.step}>
              <View style={[styles.stepN, { backgroundColor: theme.primary }]}>
                <Text style={styles.stepNText}>{i + 1}</Text>
              </View>
              <ThemedText type="small" style={styles.flex}>
                {s}
              </ThemedText>
            </View>
          ))}
          {a.owner.notes.map((n, i) => (
            <ThemedText key={i} type="small" themeColor="textSecondary">
              {n}
            </ThemedText>
          ))}
          <View style={styles.chips}>
            {a.owner.links.map((l) => (
              <Pressable key={l.href} onPress={() => onHref(l.href)} accessibilityRole="link" style={[styles.inline, l.primary ? { backgroundColor: theme.primary } : { borderWidth: 1, borderColor: theme.border }]}>
                <ThemedText type="smallBold" style={l.primary ? { color: '#fff' } : undefined}>
                  {l.label}
                </ThemedText>
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}

      {a.games.length ? (
        <View style={styles.group}>
          {a.games.map((g) => (
            <Pressable
              key={g.id}
              onPress={() => onGame(g.id)}
              accessibilityRole="button"
              style={({ pressed }) => [styles.gameRow, { borderColor: theme.border, backgroundColor: theme.backgroundElement }, pressed && styles.pressed]}>
              <View style={[styles.gameDay, { backgroundColor: theme.primary }]}>
                <Text style={styles.gameDayText}>{g.date ? g.date.slice(8, 10) : '?'}</Text>
              </View>
              <View style={styles.flex}>
                <ThemedText type="smallBold" numberOfLines={1}>
                  {g.title || `${g.sport} game`}
                </ThemedText>
                <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                  {[g.date, g.start?.slice(0, 5), g.venue].filter(Boolean).join(' · ')}
                </ThemedText>
              </View>
              <ThemedText style={{ color: theme.link }}>›</ThemedText>
            </Pressable>
          ))}
        </View>
      ) : null}

      {a.tool ? (
        <Pressable onPress={() => onHref(a.tool!.href)} accessibilityRole="button" style={[styles.gameRow, { borderColor: theme.border, backgroundColor: theme.backgroundElement }]}>
          <View style={[styles.gameDay, { backgroundColor: Brand.lilac }]}>
            <Icon name="board" size={18} color={Brand.onAccent} />
          </View>
          <View style={styles.flex}>
            <ThemedText type="smallBold">{a.tool.name}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {a.tool.tagline}
            </ThemedText>
          </View>
          <ThemedText style={{ color: theme.link }}>›</ThemedText>
        </Pressable>
      ) : null}
    </View>
  );
}

/** The answer's headed rows over its cards, in order: each row takes the next `count` cards. */
function splitRows(turfs: AskTurf[], rows: AskAnswer['rows']) {
  const out: { label: string | null; turfs: AskTurf[] }[] = [];
  let i = 0;
  for (const r of rows) {
    out.push({ label: r.place ? `${r.label} in ${r.place}` : r.label, turfs: turfs.slice(i, i + r.count) });
    i += r.count;
  }
  if (i < turfs.length) out.push({ label: null, turfs: turfs.slice(i) });
  return out;
}

function TurfCard({ t, n, first, onPress }: { t: AskTurf; n?: number; first: boolean; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${t.name}${t.price ? `, ${t.price}` : ''}. Open`}
      style={({ pressed }) => [styles.tcard, { borderColor: theme.border, backgroundColor: theme.background }, pressed && styles.pressed]}>
      <View style={[styles.tphoto, { backgroundColor: theme.backgroundSelected }]}>
        {ownerPhoto(t.image) ? (
          <Image source={{ uri: ownerPhoto(t.image)! }} style={StyleSheet.absoluteFill} contentFit="cover" priority={first ? 'high' : 'normal'} />
        ) : (
          <Icon name="venue" size={28} color={theme.textSecondary} />
        )}
        {t.reviews > 0 && t.rating ? (
          <View style={styles.rating}>
            <Text style={styles.ratingText}>{`★ ${t.rating.toFixed(1)}`}</Text>
          </View>
        ) : null}
        {t.distanceKm != null ? (
          <View style={styles.km}>
            <Text style={styles.kmText}>{t.distanceKm < 10 ? `${t.distanceKm.toFixed(1)} km` : `${Math.round(t.distanceKm)} km`}</Text>
          </View>
        ) : null}
        {n ? (
          <View style={[styles.pinN, { backgroundColor: theme.primary }]}>
            <Text style={styles.pinNText}>{n}</Text>
          </View>
        ) : null}
      </View>
      <View style={styles.tbody}>
        <ThemedText type="smallBold" numberOfLines={1}>
          {t.name}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
          {t.area ?? t.address}
        </ThemedText>
        <ThemedText type="small" style={{ fontWeight: '700' }} numberOfLines={1}>
          {t.price ?? 'Prices not listed yet'}
        </ThemedText>
        {t.free ? (
          <ThemedText type="small" style={{ color: '#2E7D32', fontWeight: '700' }} numberOfLines={1}>
            {t.free}
          </ThemedText>
        ) : t.sports.length ? (
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
            {t.sports.slice(0, 3).join(' · ')}
          </ThemedText>
        ) : null}
      </View>
    </Pressable>
  );
}

function PriceChart({ p, names }: { p: NonNullable<AskAnswer['prices']>; names: Map<string, AskTurf> }) {
  const theme = useTheme();
  const max = Math.max(1, ...p.bars.map((b) => b.value));
  return (
    <View style={[styles.reply, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
      <ThemedText type="smallBold">{p.title}</ThemedText>
      {p.note ? (
        <ThemedText type="small" themeColor="textSecondary">
          {p.note}
        </ThemedText>
      ) : null}
      {p.bars.map((b, i) => (
        <View key={b.id} style={styles.barRow}>
          <ThemedText type="small" numberOfLines={1} style={styles.barName}>
            {names.get(b.id)?.name ?? 'Turf'}
          </ThemedText>
          <View style={[styles.barTrack, { backgroundColor: theme.border }]}>
            <View style={[styles.barFill, { width: `${Math.max(6, (b.value / max) * 100)}%`, backgroundColor: i === 0 ? '#2E7D32' : theme.primary }]} />
          </View>
          <ThemedText type="small" style={styles.barVal}>
            {b.display}
          </ThemedText>
        </View>
      ))}
    </View>
  );
}

function Compare({ venues, names }: { venues: NonNullable<AskAnswer['compare']>; names: Map<string, AskTurf> }) {
  const theme = useTheme();
  const rows: [string, (v: (typeof venues)[number]) => string | null][] = [
    ['Price', (v) => v.price ?? 'Not listed'],
    ['Google', (v) => v.google ?? 'Not listed'],
    ['Players', (v) => v.players ?? 'No reports yet'],
    ['Hours', (v) => v.hours ?? 'Not listed'],
    ['Distance', (v) => (v.km != null ? `${v.km.toFixed(1)} km` : null)],
    ['Sports', (v) => v.sports.join(', ') || null],
    ['Has', (v) => v.facilities.join(', ') || null],
    ['Owner', (v) => (v.claimed ? 'On TapTurf' : 'Not yet')],
  ];
  return (
    <View style={[styles.reply, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
      <ThemedText type="smallBold">Side by side</ThemedText>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <View>
          <View style={styles.cmpRow}>
            <View style={styles.cmpKey} />
            {venues.map((v) => (
              <ThemedText key={v.id} type="smallBold" numberOfLines={2} style={styles.cmpCell}>
                {names.get(v.id)?.name ?? 'Turf'}
              </ThemedText>
            ))}
          </View>
          {rows.map(([label, f]) =>
            venues.some((v) => f(v)) ? (
              <View key={label} style={[styles.cmpRow, { borderTopColor: theme.border }]}>
                <ThemedText type="small" themeColor="textSecondary" style={styles.cmpKey}>
                  {label}
                </ThemedText>
                {venues.map((v) => (
                  <ThemedText key={v.id} type="small" style={styles.cmpCell}>
                    {f(v) ?? '–'}
                  </ThemedText>
                ))}
              </View>
            ) : null,
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const MAP_ASPECT = 1.6;
function MiniMap({ m }: { m: NonNullable<AskAnswer['map']> }) {
  const theme = useTheme();
  return (
    <View style={[styles.reply, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
      <ThemedText type="smallBold">Where they are</ThemedText>
      <View style={[styles.map, { aspectRatio: MAP_ASPECT, backgroundColor: theme.backgroundSelected }]}>
        {m.areas.map((a) => (
          <Text key={a.name} style={[styles.mapArea, { left: `${a.x * 100}%`, top: `${a.y * 100}%`, color: theme.textSecondary }]}>
            {a.name}
          </Text>
        ))}
        {m.me ? <View style={[styles.mapMe, { left: `${m.me.x * 100}%`, top: `${m.me.y * 100}%` }]} /> : null}
        {m.pins.map((p) => (
          <View key={p.id} style={[styles.mapPin, { left: `${p.x * 100}%`, top: `${p.y * 100}%`, backgroundColor: theme.primary }]}>
            <Text style={styles.pinNText}>{p.n}</Text>
          </View>
        ))}
        <View style={[styles.scale, { width: `${m.scale.w * 100}%` }]}>
          <View style={[styles.scaleBar, { backgroundColor: theme.text }]} />
          <Text style={[styles.scaleText, { color: theme.text }]}>{`${m.scale.km} km`}</Text>
        </View>
      </View>
    </View>
  );
}

function ViewCard({ v }: { v: AskView }) {
  const theme = useTheme();
  return (
    <View style={[styles.reply, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
      <ThemedText type="smallBold">{v.title}</ThemedText>
      {v.kind === 'tiles' ? (
        <View style={styles.tiles}>
          {v.rows.map((r, i) => (
            <View key={i} style={[styles.tile, { backgroundColor: theme.background, borderColor: theme.border }]}>
              <ThemedText style={styles.tileN}>{r[1] ?? ''}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary" numberOfLines={2}>
                {r[0] ?? ''}
              </ThemedText>
            </View>
          ))}
        </View>
      ) : v.kind === 'bars' ? (
        v.rows.map((r, i) => (
          <View key={i} style={styles.barRow}>
            <ThemedText type="small" numberOfLines={1} style={styles.barName}>
              {r[0]}
            </ThemedText>
            <View style={[styles.barTrack, { backgroundColor: theme.border }]}>
              <View style={[styles.barFill, { width: `${Math.max(6, (v.bars?.[i] ?? 0) * 100)}%`, backgroundColor: i === 0 ? '#F5B700' : theme.primary }]} />
            </View>
            <ThemedText type="small" style={styles.barVal}>
              {r[r.length - 1]}
            </ThemedText>
          </View>
        ))
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View>
            <View style={styles.cmpRow}>
              {v.columns.map((c, i) => (
                <ThemedText key={i} type="small" themeColor="textSecondary" style={[i === 0 ? styles.tName : styles.tNum, c.num && styles.right]}>
                  {c.label}
                </ThemedText>
              ))}
            </View>
            {v.rows.map((r, ri) => (
              <View key={ri} style={[styles.cmpRow, { borderTopColor: theme.border }]}>
                {r.map((c, i) => (
                  <ThemedText key={i} type="small" style={[i === 0 ? styles.tName : styles.tNum, v.columns[i]?.num && styles.right, ri === 0 && styles.bold]} numberOfLines={1}>
                    {c}
                  </ThemedText>
                ))}
              </View>
            ))}
          </View>
        </ScrollView>
      )}
      {v.more > 0 ? <ThemedText type="small" themeColor="textSecondary">{`+${v.more} more`}</ThemedText> : null}
      {v.note ? (
        <ThemedText type="small" themeColor="textSecondary">
          {v.note}
        </ThemedText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  center: { textAlign: 'center' },
  right: { textAlign: 'right' },
  bold: { fontWeight: '700' },
  pressed: { opacity: 0.8 },
  dim: { opacity: 0.5 },
  btn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 48, borderRadius: Radius.pill, paddingHorizontal: Spacing.three },
  btnCompact: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, borderRadius: Radius.pill, paddingHorizontal: 14 },
  btnText: { fontSize: 15, fontWeight: '800' },
  head: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingHorizontal: Spacing.three, paddingVertical: Spacing.two, borderBottomWidth: StyleSheet.hairlineWidth, minHeight: 54 },
  spark: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  newChat: { borderWidth: 1, borderRadius: Radius.pill, paddingHorizontal: 12, minHeight: 34, justifyContent: 'center' },
  close: { padding: 4 },
  body: { padding: Spacing.three, gap: Spacing.three, paddingBottom: Spacing.four },
  welcome: { gap: Spacing.two, paddingVertical: Spacing.four, alignItems: 'center' },
  bigSpark: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center' },
  turn: { gap: Spacing.two },
  answer: { gap: Spacing.two },
  mine: { alignSelf: 'flex-end', maxWidth: '85%', borderRadius: 18, borderBottomRightRadius: 4, paddingHorizontal: 14, paddingVertical: 9 },
  mineText: { color: '#fff', fontSize: 15, fontWeight: '600' },
  reply: { alignSelf: 'stretch', borderRadius: 18, borderTopLeftRadius: 4, borderWidth: 1, padding: 14, gap: Spacing.two },
  thinking: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', borderRadius: 18, borderTopLeftRadius: 4, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 10 },
  liveTag: { alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  liveTagText: { color: '#fff', fontSize: 10, fontWeight: '900', letterSpacing: 0.8 },
  inline: { alignSelf: 'flex-start', borderRadius: Radius.pill, paddingHorizontal: 14, minHeight: 40, justifyContent: 'center' },
  group: { gap: Spacing.two },
  cards: { gap: Spacing.two, paddingRight: Spacing.three },
  tcard: { width: 200, borderWidth: 1, borderRadius: 16, overflow: 'hidden' },
  tphoto: { height: 120, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  tbody: { padding: 10, gap: 2 },
  rating: { position: 'absolute', left: 8, top: 8, backgroundColor: 'rgba(255,255,255,0.95)', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  ratingText: { color: '#1F2B23', fontSize: 12, fontWeight: '700' },
  km: { position: 'absolute', right: 8, top: 8, backgroundColor: 'rgba(22,33,26,0.85)', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  kmText: { color: '#fff', fontSize: 11, fontWeight: '600' },
  pinN: { position: 'absolute', left: 8, bottom: 8, width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  pinNText: { color: '#fff', fontSize: 11, fontWeight: '800' },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  barName: { width: 96 },
  barTrack: { flex: 1, height: 10, borderRadius: 5, overflow: 'hidden' },
  barFill: { height: 10, borderRadius: 5 },
  barVal: { minWidth: 56, textAlign: 'right', fontWeight: '700' },
  cmpRow: { flexDirection: 'row', paddingVertical: 6, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'transparent' },
  cmpKey: { width: 72 },
  cmpCell: { width: 130, paddingRight: 8 },
  map: { width: '100%', borderRadius: 12, overflow: 'hidden' },
  mapArea: { position: 'absolute', fontSize: 10, transform: [{ translateX: -20 }, { translateY: -6 }] },
  mapMe: { position: 'absolute', width: 14, height: 14, borderRadius: 7, backgroundColor: '#2F80ED', borderWidth: 3, borderColor: '#fff', transform: [{ translateX: -7 }, { translateY: -7 }] },
  mapPin: { position: 'absolute', width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#fff', transform: [{ translateX: -11 }, { translateY: -11 }] },
  scale: { position: 'absolute', left: 10, bottom: 8, gap: 2 },
  scaleBar: { height: 2 },
  scaleText: { fontSize: 9 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  tile: { width: '47%', borderWidth: 1, borderRadius: 12, padding: 10, gap: 2 },
  tileN: { fontSize: 20, fontWeight: '800' },
  tName: { width: 140, paddingRight: 8 },
  tNum: { width: 56 },
  kv: { flexDirection: 'row', gap: 8 },
  kvKey: { width: 70 },
  step: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  stepN: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  stepNText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  gameRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, borderWidth: 1, borderRadius: 14, padding: 10, minHeight: 56 },
  gameDay: { width: 38, height: 38, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  gameDayText: { color: '#fff', fontWeight: '800', fontSize: 15 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: Radius.pill, paddingHorizontal: 12, paddingVertical: 8, minHeight: 40 },
  note: { marginTop: Spacing.two },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, padding: Spacing.two, borderTopWidth: StyleSheet.hairlineWidth },
  input: { flex: 1, minHeight: 46, borderWidth: 1, borderRadius: Radius.pill, paddingHorizontal: 16, fontSize: 16 },
  send: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  consent: { borderWidth: 1, borderRadius: Radius.card, padding: Spacing.three, gap: Spacing.two, alignItems: 'stretch', marginBottom: Spacing.three },
  selfCenter: { alignSelf: 'center' },
  consentBtns: { flexDirection: 'row', gap: Spacing.two, marginTop: Spacing.one },
  consentBtn: { flex: 1, minHeight: 48, borderRadius: Radius.pill, alignItems: 'center', justifyContent: 'center', paddingHorizontal: Spacing.three },
});
