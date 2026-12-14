import * as Clipboard from 'expo-clipboard';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, Share, StyleSheet, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';

import { Button } from '@/components/button';
import { Icon, type IconName } from '@/components/icons';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { haptic } from '@/lib/haptics';
import { atLabel, atState } from '@/shared/auction/when';
import type { Auction as AuctionView } from '@/shared/auction/types';

/**
 * The organiser's desk, laid out as the website's (components/auction/desk/Desk.tsx SetupCard and ShareTab):
 * "Before you start" with what is ready and what is not, and the Share tab's link cards. The words are the website's,
 * plus the site owner's own line on the registration link (14 Dec 2026): "Share it responsibly, anyone who has the
 * link can apply".
 */
export type DeskTab = 'live' | 'players' | 'teams' | 'settings' | 'share';
export const REGISTER_WARNING = 'Share it responsibly: anyone who has the link can apply.';
export const site = (code: string, page = '') => `https://www.tapturf.in/auction/${code}${page}`;

type Row = { key: string; state: 'ok' | 'todo' | 'tip'; title: string; hint: string; tab: DeskTab };

export function SetupCard({ a, waiting, now, busy, go, onStart }: { a: AuctionView; waiting: number; now: number; busy: boolean; go: (t: DeskTab) => void; onStart: () => void }) {
  const theme = useTheme();
  const teams = a.teams.length;
  const players = a.players.filter((p) => p.status === 'upcoming').length;
  const reason = teams < 2 ? 'Add at least 2 teams to start.' : players < 1 ? 'Add at least 1 player to start.' : null;
  const at = a.settings.at;
  const day = at ? `Auction day: ${atLabel(at, now)}` : null;
  const rows: Row[] = [
    { key: 'teams', state: teams >= 2 ? 'ok' : 'todo', title: `${teams} ${teams === 1 ? 'team' : 'teams'}`, hint: teams >= 2 ? 'Names, purses and owners are on Teams.' : 'An auction needs 2 or more.', tab: 'teams' },
    {
      key: 'players',
      state: players >= 1 ? 'ok' : 'todo',
      title: players === 0 ? 'No players on the list yet' : `${players} ${players === 1 ? 'player' : 'players'} on the list`,
      hint: players >= 1 ? 'Add more by hand, or let players register.' : 'It needs 1 or more to start.',
      tab: 'players',
    },
    ...(waiting > 0
      ? [{ key: 'waiting', state: 'todo' as const, title: `${waiting} ${waiting === 1 ? 'registration' : 'registrations'} waiting`, hint: 'They join the list only after your yes.', tab: 'players' as const }]
      : []),
    ...(!at
      ? [{ key: 'day', state: 'tip' as const, title: 'Say when the auction is', hint: "Optional. Players and team owners see the day on the auction's pages.", tab: 'settings' as const }]
      : atState(at, now) === 'past'
        ? [{ key: 'day', state: 'todo' as const, title: day ?? '', hint: 'That day has passed. Change it or clear it on Settings.', tab: 'settings' as const }]
        : []),
    {
      key: 'register',
      state: 'tip',
      title: 'Send players the registration link',
      hint: a.settings.registration ? 'On Share. They show after your yes.' : 'Turn registration on in Settings first.',
      tab: a.settings.registration ? 'share' : 'settings',
    },
    { key: 'links', state: 'tip', title: 'Send each owner their link', hint: 'Every team has its own, on Teams.', tab: 'teams' },
    { key: 'screen', state: 'tip', title: 'Put up the big screen', hint: 'Open it on the laptop at the projector or TV.', tab: 'share' },
  ];
  return (
    <View style={[styles.setup, { borderColor: theme.border, backgroundColor: theme.backgroundElement }]}>
      <View style={styles.setupBody}>
        <ThemedText accessibilityRole="header" style={styles.h}>
          Before you start
        </ThemedText>
        {rows.map((r) => (
          <Pressable
            key={r.key}
            onPress={() => {
              haptic.select();
              go(r.tab);
            }}
            accessibilityRole="button"
            accessibilityLabel={`${r.title}${r.state === 'ok' ? ', done' : r.state === 'todo' ? ', needs doing' : ''}. ${r.hint}`}
            style={({ pressed }) => [styles.checkRow, { borderColor: theme.border, backgroundColor: theme.background }, pressed && styles.pressed]}>
            <View style={[styles.mark, r.state === 'ok' ? { backgroundColor: theme.primary } : r.state === 'todo' ? { backgroundColor: '#F2B53A' } : { borderWidth: 2, borderColor: theme.tileBorder }]}>
              {r.state === 'ok' ? <Icon name="check" size={15} color="#F6F1E7" strokeWidth={2.6} /> : r.state === 'todo' ? <ThemedText style={styles.bang}>!</ThemedText> : null}
            </View>
            <View style={styles.flex}>
              <ThemedText type="smallBold">{r.title}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {r.hint}
              </ThemedText>
            </View>
            <ThemedText themeColor="textSecondary">›</ThemedText>
          </Pressable>
        ))}
      </View>
      <View style={styles.dark}>
        <ThemedText type="small" style={styles.darkText}>
          Starting opens the room on every screen. It doesn&apos;t put anyone on the block yet: you bring up the first player from the Live tab.
        </ThemedText>
        <Pressable
          onPress={onStart}
          disabled={!!reason || busy}
          accessibilityRole="button"
          accessibilityState={{ disabled: !!reason || busy }}
          style={({ pressed }) => [styles.start, (reason || busy) && { opacity: 0.4 }, pressed && styles.pressed]}>
          <Icon name="gavel" size={20} color="#1F1A0A" />
          <ThemedText style={styles.startText}>Start the auction</ThemedText>
        </Pressable>
        {reason ? <ThemedText style={styles.reason}>{reason}</ThemedText> : null}
      </View>
    </View>
  );
}

/** One link to hand out: what it is, the address with Open, then Copy link, Share and a QR code on a tap. */
export function LinkCard({ icon, title, blurb, url, shareText, qrNote, extra }: { icon: IconName; title: string; blurb: string; url: string; shareText: string; qrNote?: string; extra?: ReactNode }) {
  const theme = useTheme();
  const [copied, setCopied] = useState(false);
  const [qr, setQr] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);
  const copy = async () => {
    try {
      await Clipboard.setStringAsync(url);
      haptic.tap();
      setCopied(true);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 2200);
    } catch {
      /* the QR code is there instead */
    }
  };
  return (
    <View style={[styles.card, { borderColor: theme.border, backgroundColor: theme.backgroundElement }]}>
      <View style={styles.cardHead}>
        <View style={[styles.cardIcon, { backgroundColor: theme.backgroundSelected }]}>
          <Icon name={icon} size={20} color={theme.text} />
        </View>
        <View style={styles.flex}>
          <ThemedText accessibilityRole="header" style={styles.cardTitle}>
            {title}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {blurb}
          </ThemedText>
        </View>
      </View>
      {extra}
      <View style={[styles.urlRow, { backgroundColor: theme.background }]}>
        <ThemedText type="small" themeColor="textSecondary" numberOfLines={1} style={styles.flex}>
          {url.replace(/^https?:\/\//, '')}
        </ThemedText>
        <Pressable onPress={() => void WebBrowser.openBrowserAsync(url).catch(() => {})} accessibilityRole="link" accessibilityLabel={`Open the ${title.toLowerCase()}`} style={styles.open}>
          <ThemedText type="smallBold" style={{ color: theme.link }}>
            Open ↗
          </ThemedText>
        </Pressable>
      </View>
      <View style={styles.actions}>
        <Pressable onPress={() => void copy()} accessibilityRole="button" accessibilityLabel={`Copy the ${title.toLowerCase()} link`} style={[styles.pill, { backgroundColor: theme.primary }]}>
          <Icon name={copied ? 'check' : 'note'} size={16} color="#F6F1E7" />
          <ThemedText type="smallBold" style={styles.pillOnText} accessibilityLiveRegion="polite">
            {copied ? 'Copied' : 'Copy link'}
          </ThemedText>
        </Pressable>
        <Pressable
          onPress={() => void Share.share({ message: `${shareText}: ${url}` }).catch(() => {})}
          accessibilityRole="button"
          accessibilityLabel={`Share the ${title.toLowerCase()} link`}
          style={[styles.pill, styles.quiet, { borderColor: theme.border, backgroundColor: theme.background }]}>
          <Icon name="share" size={16} color={theme.text} />
          <ThemedText type="smallBold">Share</ThemedText>
        </Pressable>
        <Pressable
          onPress={() => setQr((v) => !v)}
          accessibilityRole="button"
          accessibilityState={{ expanded: qr }}
          accessibilityLabel={`${qr ? 'Hide' : 'Show'} the QR code for the ${title.toLowerCase()}`}
          style={[styles.pill, styles.quiet, { borderColor: qr ? theme.text : theme.border, backgroundColor: qr ? theme.backgroundSelected : theme.background }]}>
          <Icon name="grid" size={16} color={theme.text} />
          <ThemedText type="smallBold">{qr ? 'Hide QR' : 'QR code'}</ThemedText>
        </Pressable>
      </View>
      {qr ? (
        <View style={[styles.qrBox, { borderColor: theme.border, backgroundColor: theme.background }]}>
          <View style={styles.qrWhite}>
            <QRCode value={url} size={128} />
          </View>
          <ThemedText type="small" themeColor="textSecondary" style={styles.flex}>
            {qrNote ?? "Point a phone's camera at this to open the link."}
          </ThemedText>
        </View>
      ) : null}
    </View>
  );
}

/** The Share tab: Public or Private (passed in), the three links, and the way to the owners' links on Teams. */
export function ShareTab({ a, code, waiting, go, listed }: { a: AuctionView; code: string; waiting: number; go: (t: DeskTab) => void; listed: ReactNode }) {
  const theme = useTheme();
  const open = a.settings.registration && a.status !== 'done';
  const base = site(code);
  return (
    <View style={styles.share}>
      <ThemedText accessibilityRole="header" style={styles.h2}>
        Links to share
      </ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        Copy a link, send it from your phone, or show its QR code for people to scan.
      </ThemedText>
      {listed}
      <LinkCard icon="live" title="Watch page" blurb="For everyone following along: the player on the block, every bid, every squad. No account needed." url={base} shareText={`Follow the ${a.name} auction live`} />
      <LinkCard
        icon="board"
        title="Big screen"
        blurb="Open it on the laptop plugged into the projector or TV, then press Full screen."
        url={`${base}/screen`}
        shareText={`The big screen for the ${a.name} auction`}
        qrNote="Scan this with the laptop's camera app, or just copy the link over to it."
      />
      <LinkCard
        icon="note"
        title="Player registration"
        blurb="Players sign in and put their own names in. They show only after you approve them on Players."
        url={`${base}/register`}
        shareText={`Put your name in for the ${a.name} auction`}
        extra={
          <View style={styles.extra}>
            <View style={[styles.banner, { backgroundColor: open ? 'rgba(74,140,98,0.16)' : 'rgba(242,181,58,0.2)' }]}>
              <ThemedText type="smallBold">{open ? 'Open now: players can put their names in.' : a.status === 'done' ? 'Closed: the auction is finished.' : 'Closed now: the link takes no new names.'}</ThemedText>
              {a.status !== 'done' ? (
                <Pressable onPress={() => go('settings')} accessibilityRole="button" hitSlop={6}>
                  <ThemedText type="smallBold" style={[styles.under, { color: theme.link }]}>
                    {open ? 'Close it in Settings' : 'Open it in Settings'}
                  </ThemedText>
                </Pressable>
              ) : null}
              {waiting > 0 ? (
                <Pressable onPress={() => go('players')} accessibilityRole="button" hitSlop={6}>
                  <ThemedText type="smallBold" style={[styles.under, { color: theme.link }]}>
                    {waiting} waiting for your yes
                  </ThemedText>
                </Pressable>
              ) : null}
            </View>
            <View style={[styles.warn, { borderColor: '#F2B53A' }]}>
              <Icon name="warning" size={18} color={theme.warning} />
              <ThemedText type="smallBold" style={[styles.flex, { color: theme.warning }]}>
                {REGISTER_WARNING}
              </ThemedText>
            </View>
          </View>
        }
      />
      <Pressable
        onPress={() => go('teams')}
        accessibilityRole="button"
        style={({ pressed }) => [styles.card, styles.ownersRow, { borderColor: theme.border, backgroundColor: theme.backgroundElement }, pressed && styles.pressed]}>
        <View style={[styles.cardIcon, { backgroundColor: theme.backgroundSelected }]}>
          <Icon name="shield" size={20} color={theme.text} />
        </View>
        <View style={styles.flex}>
          <ThemedText type="smallBold">Team owners&apos; links</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            Each owner has their own link to follow and bid for their team. They are on Teams.
          </ThemedText>
        </View>
        <ThemedText themeColor="textSecondary">›</ThemedText>
      </Pressable>
    </View>
  );
}

/** "Updates connected" while the desk hears changes as they happen, else "Checking every few seconds". */
export function ConnPill({ joined, offline }: { joined: boolean; offline: boolean }) {
  const theme = useTheme();
  const color = offline ? theme.danger : joined ? theme.link : theme.textSecondary;
  return (
    <View style={[styles.conn, { borderColor: theme.border }]} accessibilityRole="text" accessibilityLabel={offline ? 'Offline' : joined ? 'Updates connected' : 'Updates every few seconds'}>
      <View style={[styles.connDot, { backgroundColor: color }]} />
      <ThemedText type="small" style={{ color }}>
        {offline ? 'Offline' : joined ? 'Updates connected' : 'Updates every few seconds'}
      </ThemedText>
    </View>
  );
}

export function DeskButtons({ code }: { code: string }) {
  return (
    <View style={styles.deskBtns}>
      <View style={styles.flex}>
        <Button label="Watch page" variant="secondary" onPress={() => void WebBrowser.openBrowserAsync(site(code)).catch(() => {})} />
      </View>
      <View style={styles.flex}>
        <Button label="Big screen" variant="secondary" onPress={() => void WebBrowser.openBrowserAsync(site(code, '/screen')).catch(() => {})} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  setup: { borderRadius: 24, borderWidth: 1, overflow: 'hidden' },
  setupBody: { padding: Spacing.three, gap: Spacing.two },
  h: { fontSize: 18, lineHeight: 24, fontWeight: 800 },
  h2: { fontSize: 20, lineHeight: 26, fontWeight: 800 },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, borderWidth: 1, borderRadius: Radius.card, paddingHorizontal: Spacing.three, paddingVertical: 10, minHeight: 52 },
  mark: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  bang: { color: '#3A2A00', fontSize: 15, lineHeight: 18, fontWeight: 900 },
  dark: { backgroundColor: '#0B0F1A', padding: Spacing.three, gap: Spacing.two },
  darkText: { color: 'rgba(255,255,255,0.75)' },
  start: { minHeight: 56, borderRadius: 999, backgroundColor: '#E8C15A', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Spacing.two },
  startText: { color: '#1F1A0A', fontSize: 17, lineHeight: 22, fontWeight: 800 },
  reason: { color: '#F7C948', textAlign: 'center', fontSize: 13, lineHeight: 18, fontWeight: 700 },
  share: { gap: Spacing.three },
  card: { borderRadius: Radius.card, borderWidth: 1, padding: Spacing.three, gap: Spacing.two },
  cardHead: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.three },
  cardIcon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  cardTitle: { fontSize: 17, lineHeight: 22, fontWeight: 800 },
  urlRow: { flexDirection: 'row', alignItems: 'center', borderRadius: 12, paddingLeft: Spacing.three },
  open: { minHeight: 44, justifyContent: 'center', paddingHorizontal: Spacing.three },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, borderRadius: 999, paddingHorizontal: 14 },
  quiet: { borderWidth: 1 },
  pillOnText: { color: '#F6F1E7' },
  qrBox: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, borderWidth: 1, borderRadius: Radius.card, padding: Spacing.three },
  qrWhite: { backgroundColor: '#fff', padding: 8, borderRadius: 8 },
  extra: { gap: Spacing.two },
  banner: { borderRadius: 12, paddingHorizontal: Spacing.three, paddingVertical: Spacing.two, gap: 4 },
  under: { textDecorationLine: 'underline', minHeight: 28 },
  warn: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, borderWidth: 1.5, borderRadius: 12, paddingHorizontal: Spacing.three, paddingVertical: Spacing.two },
  ownersRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, minHeight: 64 },
  conn: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  connDot: { width: 8, height: 8, borderRadius: 4 },
  deskBtns: { flexDirection: 'row', gap: Spacing.two },
  pressed: { opacity: 0.7 },
  flex: { flex: 1 },
});
