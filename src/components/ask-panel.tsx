import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Icon } from '@/components/icons';
import { askSignIn } from '@/components/live-panel';
import { ThemedText } from '@/components/themed-text';
import { Brand, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { askChips, askTapTurf, type AskAnswer, type AskContext, type AskTurn } from '@/lib/ask';
import { haptic } from '@/lib/haptics';
import { whereAmI } from '@/lib/location';

/**
 * Ask TapTurf in the app: a button that opens the chat, on the screens
 * where a question has a real answer (a turf, a live score, a tournament,
 * finding turfs). The answers come from the website's own AI, with the
 * same rules (lib/ask.ts).
 */

type Msg = { id: number; q: string; a: AskAnswer | null; error: { why: string; text: string } | null; at: { lat: number; lng: number } | null };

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

function AskSheet({ ctx, title, city, onClose }: { ctx?: AskContext; title: string; city: string | null; onClose: () => void }) {
  const theme = useTheme();
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [chips, setChips] = useState<string[]>([]);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const nextId = useRef(1);

  useEffect(() => {
    let live = true;
    void askChips(ctx, city).then((c) => live && setChips(c));
    return () => {
      live = false;
    };
  }, [ctx, city]);

  const send = async (q: string, at: { lat: number; lng: number } | null = null) => {
    const question = q.trim();
    if (!question || busy) return;
    setText('');
    setBusy(true);
    const id = nextId.current++;
    setMsgs((m) => [...m, { id, q: question, a: null, error: null, at }]);
    const history: AskTurn[] = msgs.filter((m) => m.a).map((m) => ({ user: m.q, reply: m.a!.reply, filters: m.a!.memo }));
    const r = await askTapTurf(question, { ctx, history, city, at });
    setMsgs((m) => m.map((x) => (x.id === id ? { ...x, a: r.ok ? r.answer : null, error: r.ok ? null : { why: r.why, text: r.text } } : x)));
    setBusy(false);
    setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 100);
  };

  const withLocation = async (q: string) => {
    const at = await whereAmI(true);
    if (at && at !== 'denied') void send(q, at);
  };

  const openTurf = (id: string) => {
    onClose();
    router.push({ pathname: '/turf/[id]', params: { id } });
  };
  const openHref = (href: string) => {
    const tool = /^\/tools\/([a-z-]+)$/.exec(href)?.[1];
    if (tool && APP_TOOLS.has(tool)) {
      onClose();
      router.push(`/tools/${tool}` as never);
      return;
    }
    void WebBrowser.openBrowserAsync(href.startsWith('http') ? href : `https://www.tapturf.in${href}`).catch(() => {});
  };

  return (
    <Modal visible animationType="slide" presentationStyle={Platform.OS === 'ios' ? 'pageSheet' : undefined} onRequestClose={onClose}>
      <SafeAreaView style={[styles.flex, { backgroundColor: theme.background }]} edges={['top', 'bottom']}>
        <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={[styles.head, { borderBottomColor: theme.border }]}>
            <Icon name="sparkle" size={20} color={theme.primary} />
            <ThemedText type="smallBold" style={styles.flex} numberOfLines={1}>
              {title}
            </ThemedText>
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" hitSlop={10} style={styles.close}>
              <Icon name="close" size={22} color={theme.text} />
            </Pressable>
          </View>

          <ScrollView ref={scroll} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
            {!msgs.length ? (
              <View style={styles.welcome}>
                <ThemedText type="subtitle">{ctx?.live ? 'Ask about this match' : ctx?.tournament ? 'Ask about this tournament' : ctx?.turf ? `Ask about ${ctx.turf}` : 'What are you playing today?'}</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  {ctx?.live || ctx?.tournament ? 'Answers come from the scorecards on TapTurf. Sign in to ask.' : 'Answers come from TapTurf’s turfs, games and reviews.'}
                </ThemedText>
              </View>
            ) : null}

            {msgs.map((m) => (
              <View key={m.id} style={styles.turn}>
                <View style={[styles.mine, { backgroundColor: theme.primary }]}>
                  <ThemedText style={styles.mineText}>{m.q}</ThemedText>
                </View>
                {!m.a && !m.error ? (
                  <ThemedText type="small" themeColor="textSecondary">
                    Thinking...
                  </ThemedText>
                ) : null}
                {m.error ? (
                  <View style={[styles.reply, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
                    <ThemedText type="small">{m.error.text}</ThemedText>
                    {m.error.why === 'sign_in' || m.error.why === 'sign_in_live' ? (
                      <Pressable
                        onPress={async () => {
                          if (await askSignIn()) void send(m.q);
                        }}
                        accessibilityRole="button"
                        style={[styles.inline, { backgroundColor: theme.primary }]}>
                        <ThemedText style={styles.mineText}>Continue with Google</ThemedText>
                      </Pressable>
                    ) : m.error.why === 'down' ? (
                      <Pressable onPress={() => void send(m.q)} accessibilityRole="button" style={[styles.inline, { borderColor: theme.border, borderWidth: 1 }]}>
                        <ThemedText type="smallBold">Try again</ThemedText>
                      </Pressable>
                    ) : null}
                  </View>
                ) : null}
                {m.a ? (
                  <View style={[styles.reply, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
                    <ThemedText>{m.a.reply}</ThemedText>
                    {m.a.answer && m.a.answer.text !== m.a.reply ? <ThemedText type="small">{m.a.answer.text}</ThemedText> : null}
                    {m.a.asOf ? (
                      <ThemedText type="small" themeColor="textSecondary">
                        {`Score as of ${m.a.asOf}`}
                      </ThemedText>
                    ) : null}
                    {m.a.needsLocation && !m.at ? (
                      <Pressable onPress={() => void withLocation(m.q)} accessibilityRole="button" style={[styles.inline, { backgroundColor: theme.primary }]}>
                        <ThemedText style={styles.mineText}>Use my location</ThemedText>
                      </Pressable>
                    ) : null}
                    {m.a.turfs.map((t) => (
                      <Pressable
                        key={t.id}
                        onPress={() => openTurf(t.id)}
                        accessibilityRole="button"
                        style={({ pressed }) => [styles.card, { borderColor: theme.border, backgroundColor: theme.background }, pressed && styles.pressed]}>
                        <View style={styles.flex}>
                          <ThemedText type="smallBold" numberOfLines={1}>
                            {t.name}
                          </ThemedText>
                          <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                            {[
                              t.distanceKm != null ? `${t.distanceKm < 10 ? t.distanceKm.toFixed(1) : Math.round(t.distanceKm)} km` : null,
                              t.rating ? `★ ${t.rating.toFixed(1)}` : null,
                              t.sports.slice(0, 3).join(', ') || null,
                              t.address || null,
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </ThemedText>
                        </View>
                        <ThemedText style={{ color: theme.primary }}>›</ThemedText>
                      </Pressable>
                    ))}
                    {m.a.games.map((g) => (
                      <Pressable
                        key={g.id}
                        onPress={() => {
                          onClose();
                          router.push({ pathname: '/game/[id]', params: { id: g.id } });
                        }}
                        accessibilityRole="button"
                        style={({ pressed }) => [styles.card, { borderColor: theme.border, backgroundColor: theme.background }, pressed && styles.pressed]}>
                        <View style={styles.flex}>
                          <ThemedText type="smallBold" numberOfLines={1}>
                            {g.title || `${g.sport} game`}
                          </ThemedText>
                          <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                            {[g.date, g.start?.slice(0, 5), g.venue].filter(Boolean).join(' · ')}
                          </ThemedText>
                        </View>
                        <ThemedText style={{ color: theme.primary }}>›</ThemedText>
                      </Pressable>
                    ))}
                    {m.a.tool ? (
                      <Pressable onPress={() => openHref(m.a!.tool!.href)} accessibilityRole="button" style={[styles.card, { borderColor: theme.border, backgroundColor: theme.background }]}>
                        <View style={styles.flex}>
                          <ThemedText type="smallBold">{m.a.tool.name}</ThemedText>
                          <ThemedText type="small" themeColor="textSecondary">
                            {m.a.tool.tagline}
                          </ThemedText>
                        </View>
                        <ThemedText style={{ color: theme.primary }}>›</ThemedText>
                      </Pressable>
                    ) : null}
                    {m.a.answer?.link ? (
                      <Pressable onPress={() => openHref(m.a!.answer!.link!.href)} accessibilityRole="link">
                        <ThemedText type="smallBold" style={{ color: theme.primary }}>{`${m.a.answer.link.label} ↗`}</ThemedText>
                      </Pressable>
                    ) : null}
                  </View>
                ) : null}
              </View>
            ))}

            {/* What to ask next: the page's first questions, then each answer's follow-ups. */}
            <View style={styles.chips}>
              {(msgs.length && msgs[msgs.length - 1].a ? msgs[msgs.length - 1].a!.followups : msgs.length ? [] : chips).map((c) => (
                <Pressable
                  key={c}
                  onPress={() => void send(c)}
                  disabled={busy}
                  accessibilityRole="button"
                  style={({ pressed }) => [styles.chip, { borderColor: theme.border, backgroundColor: theme.backgroundElement }, pressed && styles.pressed]}>
                  <ThemedText type="small">{c}</ThemedText>
                </Pressable>
              ))}
            </View>
            <ThemedText type="small" themeColor="textSecondary" style={styles.note}>
              Answers are written by AI from what is on TapTurf, and can be wrong. Check with the turf before you go.
            </ThemedText>
          </ScrollView>

          <View style={[styles.inputRow, { borderTopColor: theme.border }]}>
            <TextInput
              value={text}
              onChangeText={setText}
              placeholder="Ask a question"
              placeholderTextColor={theme.textSecondary}
              maxLength={160}
              returnKeyType="send"
              onSubmitEditing={() => void send(text)}
              accessibilityLabel="Your question"
              style={[styles.input, { color: theme.text, backgroundColor: theme.backgroundElement, borderColor: theme.border }]}
            />
            <Pressable
              onPress={() => void send(text)}
              disabled={busy || text.trim().length < 2}
              accessibilityRole="button"
              accessibilityLabel="Send"
              style={[styles.send, { backgroundColor: theme.primary }, (busy || text.trim().length < 2) && styles.dim]}>
              <Icon name="sparkle" size={18} color="#fff" />
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.8 },
  dim: { opacity: 0.5 },
  btn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 48, borderRadius: Radius.pill, paddingHorizontal: Spacing.three },
  btnCompact: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, borderRadius: Radius.pill, paddingHorizontal: 14 },
  btnText: { fontSize: 15, fontWeight: '800' },
  head: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingHorizontal: Spacing.three, paddingVertical: Spacing.two, borderBottomWidth: StyleSheet.hairlineWidth, minHeight: 52 },
  close: { padding: 4 },
  body: { padding: Spacing.three, gap: Spacing.three },
  welcome: { gap: Spacing.one, paddingVertical: Spacing.two },
  turn: { gap: Spacing.two },
  mine: { alignSelf: 'flex-end', maxWidth: '85%', borderRadius: 18, borderBottomRightRadius: 4, paddingHorizontal: 14, paddingVertical: 9 },
  mineText: { color: '#fff', fontSize: 15, fontWeight: '600' },
  reply: { alignSelf: 'stretch', borderRadius: 18, borderTopLeftRadius: 4, borderWidth: 1, padding: 14, gap: Spacing.two },
  inline: { alignSelf: 'flex-start', borderRadius: Radius.pill, paddingHorizontal: 14, minHeight: 40, justifyContent: 'center' },
  card: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, borderWidth: 1, borderRadius: 14, padding: 10, minHeight: 52 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  chip: { borderWidth: 1, borderRadius: Radius.pill, paddingHorizontal: 12, paddingVertical: 8, minHeight: 40, justifyContent: 'center' },
  note: { marginTop: Spacing.two },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, padding: Spacing.two, borderTopWidth: StyleSheet.hairlineWidth },
  input: { flex: 1, minHeight: 46, borderWidth: 1, borderRadius: Radius.pill, paddingHorizontal: 16, fontSize: 16 },
  send: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
});
