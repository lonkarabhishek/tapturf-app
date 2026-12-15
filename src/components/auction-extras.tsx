import * as Clipboard from 'expo-clipboard';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useRef, useState, type ComponentRef } from 'react';
import { Linking, Modal, Platform, Pressable, ScrollView, Share, StyleSheet, View } from 'react-native';
import { Text } from '@/components/app-text';
import { captureRef } from 'react-native-view-shot';

import { Photo, playerOf, teamOf } from '@/components/auction';
import { AuctionLogo } from '@/components/auction-cards';
import { Amount, AU, Ink, Label, Panel, TeamMark } from '@/components/auction-arena';
import { Icon } from '@/components/icons';
import { readHistory } from '@/lib/auctionApi';
import { haptic } from '@/lib/haptics';
import { toCsv } from '@/shared/auction/csv';
import { fileBase, historyLine, reportSheets, squadText, stamp } from '@/shared/auction/report';
import { money, squadOf, teamMoney } from '@/shared/auction/rules';
import { ROLE_LABEL, type Auction, type HistoryItem, type Player, type Team, type Who } from '@/shared/auction/types';
import { writeXlsx } from '@/shared/auction/xlsx';

/**
 * The website's results extras, on the phone (components/auction/Feed.tsx
 * RecentSales, results/HistoryList, results/Downloads, results/Posters,
 * Copy squad, the big screen link). Files are built on the phone from the
 * same rows the website uses (shared/auction/report.ts) and handed to the
 * phone's share sheet, where Save to Files, WhatsApp or Drive take them.
 */

const SITE = 'https://www.tapturf.in';

/* ------------------------------------------------------------------ */
/* Recent sales                                                        */
/* ------------------------------------------------------------------ */

/** The newest sales, pre-selections and unsold calls (website RecentSales), 40 at most. */
export function RecentSales({ a, onOpen, max = 40 }: { a: Auction; onOpen?: (p: Player) => void; max?: number }) {
  const rows = a.feed.filter((f) => f.k === 'sold' || f.k === 'unsold' || f.k === 'retain').slice(0, max);
  if (!rows.length) return null;
  return (
    <Panel>
      <View style={styles.pad}>
        <Label>{`Recent sales · ${rows.length}`}</Label>
        {rows.map((f) => {
          const p = playerOf(a, f.player);
          const t = teamOf(a, f.team);
          if (!p) return null;
          return (
            <Pressable key={f.id} onPress={onOpen ? () => onOpen(p) : undefined} style={styles.row} accessibilityRole={onOpen ? 'button' : undefined}>
              <Photo a={a} p={p} size={36} radius={12} />
              <View style={styles.flex}>
                <Ink style={styles.name} lines={1}>
                  {p.name}
                </Ink>
                {f.k === 'unsold' ? (
                  <Text style={styles.small}>Unsold</Text>
                ) : t ? (
                  <View style={styles.teamLine}>
                    <TeamMark code={a.code} team={t} size={16} />
                    <Text style={styles.small} numberOfLines={1}>
                      {f.k === 'retain' ? `Pre-selected · ${t.name}` : t.name}
                    </Text>
                  </View>
                ) : null}
              </View>
              {f.k === 'unsold' ? (
                <View style={styles.unsoldChip}>
                  <Text style={styles.unsoldText}>UNSOLD</Text>
                </View>
              ) : (
                <Amount value={f.amount} unit={a.settings.unit} style={styles.gold} />
              )}
            </Pressable>
          );
        })}
      </View>
    </Panel>
  );
}

/* ------------------------------------------------------------------ */
/* The history, read when asked for                                    */
/* ------------------------------------------------------------------ */

/** The whole trail, read once per auction rev (website useHistory). */
export function useHistory(code: string, rev: number) {
  const [got, setGot] = useState<{ rev: number; items: HistoryItem[] } | null>(null);
  const [state, setState] = useState<'idle' | 'loading' | 'ready' | 'failed'>('idle');
  const have = useRef<{ rev: number; items: HistoryItem[] } | null>(null);
  const load = useCallback(async (): Promise<HistoryItem[] | null> => {
    if (have.current && have.current.rev === rev) return have.current.items;
    setState('loading');
    const items = await readHistory(code);
    if (items) {
      have.current = { rev, items };
      setGot(have.current);
      setState('ready');
    } else {
      setState(have.current ? 'ready' : 'failed');
    }
    return items ?? have.current?.items ?? null;
  }, [code, rev]);
  return { items: got?.items ?? null, state, load };
}
type History = ReturnType<typeof useHistory>;

const WHO: Record<Who, string> = { auctioneer: 'Desk', owner: "Owner's phone", timer: 'Clock' };
const PAGE = 100;

/** Every bid, sale, pause and undo with its India time (website HistoryList), closed until opened. */
export function HistoryList({ a, history }: { a: Auction; history: History }) {
  const [open, setOpen] = useState(false);
  const [oldest, setOldest] = useState(false);
  const [shown, setShown] = useState(PAGE);
  const items = history.items;
  const list = items ? (oldest ? items : [...items].reverse()) : [];
  return (
    <Panel>
      <Pressable
        onPress={() => {
          haptic.select();
          const next = !open;
          setOpen(next);
          if (next) void history.load();
        }}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        style={styles.foldHead}>
        <View style={styles.iconCircle}>
          <Icon name="undo" size={18} color={AU.ink} />
        </View>
        <View style={styles.flex}>
          <Text style={styles.title}>The whole history</Text>
          <Text style={styles.small}>Every bid, sale and undo, with its time</Text>
        </View>
        <Text style={styles.chev}>{open ? '⌃' : '⌄'}</Text>
      </Pressable>
      {open ? (
        <View style={styles.pad}>
          {!items ? (
            history.state === 'failed' ? (
              <Pressable onPress={() => void history.load()} style={styles.btn} accessibilityRole="button">
                <Text style={styles.btnText}>{"Couldn't read it. Try again"}</Text>
              </Pressable>
            ) : (
              <Text style={styles.small}>Reading the history...</Text>
            )
          ) : !items.length ? (
            <Text style={styles.small}>Nothing has happened yet.</Text>
          ) : (
            <>
              <View style={styles.between}>
                <Text style={styles.small}>{`${items.length} ${items.length === 1 ? 'entry' : 'entries'} · India time`}</Text>
                <Pressable onPress={() => setOldest((v) => !v)} style={[styles.chip, oldest && styles.chipOn]} accessibilityRole="button" accessibilityState={{ selected: oldest }}>
                  <Text style={[styles.chipText, oldest && styles.chipTextOn]}>Oldest first</Text>
                </Pressable>
              </View>
              {list.slice(0, shown).map((e) => {
                const big = e.k === 'sold' || e.k === 'retain';
                return (
                  <View key={e.id} style={styles.histRow}>
                    <View style={styles.flex}>
                      <Text style={[styles.histLine, big && styles.histBig, e.undone && styles.struck]}>{historyLine(a, e)}</Text>
                      <Text style={styles.small}>
                        {`${stamp(e.at)} · ${WHO[e.who]}`}
                        {e.undone ? '  ·  REVERSED' : ''}
                      </Text>
                    </View>
                    {e.k !== 'extend' && e.amount !== null ? <Text style={[styles.histAmt, big && styles.gold, e.undone && styles.struck]}>{money(e.amount, a.settings.unit)}</Text> : null}
                  </View>
                );
              })}
              {list.length > shown ? (
                <Pressable onPress={() => setShown((n) => n + PAGE)} style={styles.btn} accessibilityRole="button">
                  <Text style={styles.btnText}>{`Show more (${list.length - shown} left)`}</Text>
                </Pressable>
              ) : null}
            </>
          )}
        </View>
      ) : null}
    </Panel>
  );
}

/* ------------------------------------------------------------------ */
/* Downloads                                                           */
/* ------------------------------------------------------------------ */

const CSV_SHEETS = ['Summary', 'Squads', 'Players', 'Top buys', 'Unsold', 'History'] as const;
type CsvSheet = (typeof CSV_SHEETS)[number];
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-');

/** Writes a file in the app's cache and opens the share sheet with it (Save to Files, WhatsApp, Drive...). */
async function handOver(name: string, content: string | Uint8Array, mimeType: string, UTI: string): Promise<boolean> {
  try {
    const file = new File(Paths.cache, name);
    if (file.exists) file.delete();
    file.create();
    file.write(content);
    await Sharing.shareAsync(file.uri, { mimeType, UTI, dialogTitle: name });
    return true;
  } catch {
    return false;
  }
}

/** The reports as files (website Downloads): one Excel file with every sheet, or one sheet as CSV. */
export function Downloads({ a, history }: { a: Auction; history: History }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<{ text: string; warn: boolean } | null>(null);
  const base = fileBase(a.name);

  const excel = async () => {
    if (busy) return;
    setBusy('xlsx');
    setNote(null);
    const trail = await history.load();
    const ok = await handOver(`${base}.xlsx`, new Uint8Array(writeXlsx(reportSheets(a, trail))), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'org.openxmlformats.spreadsheetml.sheet');
    setNote(ok ? (trail ? null : { text: "Made without the History sheet: the history couldn't be read just now.", warn: true }) : { text: "The Excel file couldn't be made. Try again.", warn: true });
    setBusy(null);
  };
  const csv = async (sheet: CsvSheet) => {
    if (busy) return;
    setNote(null);
    setBusy(sheet);
    const trail = sheet === 'History' ? await history.load() : null;
    if (sheet === 'History' && !trail) {
      setBusy(null);
      setNote({ text: "The history couldn't be read just now. Try again.", warn: true });
      return;
    }
    const rows = reportSheets(a, trail).find((s) => s.name === sheet)?.rows;
    // The mark at the start tells Excel the file is UTF-8, so names in any script read right.
    const ok = rows ? await handOver(`${base}-${slug(sheet)}.csv`, `﻿${toCsv(rows)}`, 'text/csv', 'public.comma-separated-values-text') : false;
    if (!ok) setNote({ text: "That file couldn't be made. Try again.", warn: true });
    setBusy(null);
  };

  return (
    <Panel>
      <View style={styles.pad}>
        <Text style={styles.title}>Download the reports</Text>
        <Text style={styles.small}>{`Every squad, every player and what they went for, ${a.status === 'done' ? 'ready' : 'as it stands now,'} for Excel or Google Sheets.`}</Text>
        <Pressable onPress={() => void excel()} disabled={!!busy} style={[styles.goldBtn, busy && styles.dim]} accessibilityRole="button">
          <Text style={styles.goldBtnText}>{busy === 'xlsx' ? 'Getting it ready...' : 'Excel file'}</Text>
        </Pressable>
        <Label>One sheet as a CSV file</Label>
        <View style={styles.chips}>
          {CSV_SHEETS.map((s) => (
            <Pressable key={s} onPress={() => void csv(s)} disabled={!!busy} style={[styles.chip, busy && styles.dim]} accessibilityRole="button" accessibilityLabel={`${s} as a CSV file`}>
              <Text style={styles.chipText}>{busy === s ? 'Reading...' : s}</Text>
            </Pressable>
          ))}
        </View>
        {note ? <Text style={[styles.small, note.warn && { color: AU.warn }]}>{note.text}</Text> : null}
      </View>
    </Panel>
  );
}

/* ------------------------------------------------------------------ */
/* Copy squad                                                          */
/* ------------------------------------------------------------------ */

/** The website's squad text ("Titans - Sunday Premier League!\n1. Imran (All-rounder) - 1,500 pts ..."), copied. */
export function CopySquad({ a, team, ownerPlays }: { a: Auction; team: Team; ownerPlays: boolean }) {
  const [copied, setCopied] = useState<'yes' | 'no' | null>(null);
  const copy = async () => {
    try {
      await Clipboard.setStringAsync(squadText(a, team, (n) => money(n, a.settings.unit), ownerPlays));
      setCopied('yes');
      haptic.success();
    } catch {
      setCopied('no');
    }
  };
  return (
    <Pressable onPress={() => void copy()} style={styles.btn} accessibilityRole="button" accessibilityLabel={`Copy ${team.name}'s squad`}>
      <Text style={styles.btnText}>{copied === 'yes' ? 'Copied' : copied === 'no' ? "Couldn't copy" : 'Copy squad'}</Text>
    </Pressable>
  );
}

/* ------------------------------------------------------------------ */
/* Posters                                                             */
/* ------------------------------------------------------------------ */

const POSTER_W = 360;
const POSTER_H = 450;

/** One team's squad, or every team (website Posters): drawn as a view, saved as a 1080 x 1350 picture to share. */
export function PosterSheet({ a, pick, onPick, onClose }: { a: Auction; pick: number | 'all'; onPick: (p: number | 'all') => void; onClose: () => void }) {
  const ref = useRef<ComponentRef<typeof View>>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const team = pick === 'all' ? null : (a.teams.find((t) => t.id === pick) ?? null);
  const share = async () => {
    if (busy) return;
    setBusy(true);
    setNote('');
    try {
      const uri = await captureRef(ref, { format: 'png', quality: 1, width: 1080, height: 1350 });
      await Sharing.shareAsync(uri, { mimeType: 'image/png', UTI: 'public.png', dialogTitle: team ? `${team.name} squad` : 'All teams' });
    } catch {
      setNote("The picture couldn't be made. Try again.");
    }
    setBusy(false);
  };
  return (
    <Modal transparent animationType="slide" visible onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close" />
      <View style={styles.sheet}>
        <Text style={styles.sheetTitle}>{team ? `${team.name} squad poster` : 'All teams poster'}</Text>
        <Text style={styles.small}>A picture to post on WhatsApp or Instagram.</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          <Pressable onPress={() => onPick('all')} style={[styles.chip, pick === 'all' && styles.chipOn]} accessibilityRole="radio" accessibilityState={{ selected: pick === 'all' }}>
            <Text style={[styles.chipText, pick === 'all' && styles.chipTextOn]}>All teams</Text>
          </Pressable>
          {a.teams.map((t) => (
            <Pressable key={t.id} onPress={() => onPick(t.id)} style={[styles.chip, styles.chipRow, pick === t.id && styles.chipOn]} accessibilityRole="radio" accessibilityState={{ selected: pick === t.id }}>
              <TeamMark code={a.code} team={t} size={20} />
              <Text style={[styles.chipText, pick === t.id && styles.chipTextOn]} numberOfLines={1}>
                {t.name}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
        <View style={styles.posterBox}>
          <View ref={ref} collapsable={false} style={styles.poster}>
            {team ? <SquadPoster a={a} team={team} /> : <TeamsPoster a={a} />}
          </View>
        </View>
        <Pressable onPress={() => void share()} style={[styles.goldBtn, busy && styles.dim]} accessibilityRole="button">
          <Text style={styles.goldBtnText}>{busy ? 'Getting it ready...' : 'Share or save the picture'}</Text>
        </Pressable>
        {note ? <Text style={[styles.small, { color: AU.warn }]}>{note}</Text> : null}
      </View>
    </Modal>
  );
}

function PosterHead({ a, kicker }: { a: Auction; kicker: string }) {
  return (
    <View style={styles.pHead}>
      <AuctionLogo c={{ code: a.code, logo: a.logo ?? 0, name: a.name }} size={34} />
      <View style={styles.flex}>
        <Text style={styles.pKicker}>{kicker}</Text>
        <Text style={styles.pTitle} numberOfLines={2}>
          {a.name}
        </Text>
      </View>
    </View>
  );
}

function SquadPoster({ a, team }: { a: Auction; team: Team }) {
  const squad = squadOf(a, team.id);
  const m = teamMoney(team, a.players, a.settings);
  const unit = a.settings.unit;
  const rows = squad.slice(0, squad.length > 10 ? 9 : 10);
  return (
    <View style={[styles.pFill, { borderColor: team.color }]}>
      <PosterHead a={a} kicker="SQUAD" />
      <View style={styles.pTeam}>
        <TeamMark code={a.code} team={team} size={40} />
        <Text style={styles.pTeamName} numberOfLines={1}>
          {team.name}
        </Text>
      </View>
      <View style={styles.pList}>
        {rows.map((p, i) => (
          <View key={p.id} style={styles.pRow}>
            <Text style={styles.pNum}>{i + 1}</Text>
            <Text style={styles.pName} numberOfLines={1}>
              {p.name}
              {p.role ? <Text style={styles.pRole}>{` ${ROLE_LABEL[p.role]}`}</Text> : null}
              {p.retained ? <Text style={styles.pRole}> · Pre-selected</Text> : null}
            </Text>
            <Text style={styles.pPrice}>{money(p.price, unit)}</Text>
          </View>
        ))}
        {squad.length > rows.length ? <Text style={styles.pRole}>{`+${squad.length - rows.length} more`}</Text> : null}
        {!squad.length ? <Text style={styles.pRole}>No players yet.</Text> : null}
      </View>
      <View style={styles.pFoot}>
        <Text style={styles.pFootText}>{`Spent ${money(m.spent, unit)} · ${money(m.left, unit)} left`}</Text>
        <Text style={styles.pAddr}>{`tapturf.in/auction/${a.code}`}</Text>
      </View>
    </View>
  );
}

function TeamsPoster({ a }: { a: Auction }) {
  const unit = a.settings.unit;
  return (
    <View style={styles.pFill}>
      <PosterHead a={a} kicker="ALL TEAMS" />
      <View style={styles.pGrid}>
        {a.teams.map((t) => {
          const squad = squadOf(a, t.id);
          const m = teamMoney(t, a.players, a.settings);
          const top = [...squad].sort((x, y) => (y.price ?? 0) - (x.price ?? 0))[0];
          return (
            <View key={t.id} style={[styles.pCell, { borderColor: `${t.color}aa`, width: a.teams.length > 4 ? '48%' : '100%' }]}>
              <View style={styles.pTeamSmall}>
                <TeamMark code={a.code} team={t} size={22} />
                <Text style={styles.pCellName} numberOfLines={1}>
                  {t.name}
                </Text>
              </View>
              <Text style={styles.pRole} numberOfLines={1}>{`${squad.length} players · ${money(m.spent, unit)} spent`}</Text>
              {top && a.teams.length <= 6 ? (
                <Text style={styles.pRole} numberOfLines={1}>
                  {`Top: ${top.name} ${money(top.price, unit)}`}
                </Text>
              ) : null}
            </View>
          );
        })}
      </View>
      <View style={styles.pFoot}>
        <Text style={styles.pAddr}>{`tapturf.in/auction/${a.code}`}</Text>
      </View>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* The block of extras under the results                               */
/* ------------------------------------------------------------------ */

/**
 * The auction on a TV or projector: the website's big screen page
 * (/auction/<code>/screen), two ways. Cast: it opens in the phone's own
 * browser, from where the phone mirrors or casts it (the app itself can't
 * cast: Expo Go has no casting module). Share the link: for a laptop or
 * smart TV browser to open; it keeps itself up to date.
 */
export function BigScreenSheet({ a, onClose }: { a: Auction; onClose: () => void }) {
  const url = `${SITE}/auction/${a.code}/screen`;
  const [copied, setCopied] = useState(false);
  const cast = () => void Linking.openURL(url).catch(() => WebBrowser.openBrowserAsync(url).catch(() => {}));
  return (
    <Modal transparent animationType="slide" visible onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close" />
      <View style={styles.sheet}>
        <Text style={styles.sheetTitle}>Show it on a big screen</Text>
        <Text style={styles.small}>The player on the block, the bid, the clock and every team, made for a TV or projector. It updates by itself.</Text>

        <View style={styles.bigOption}>
          <View style={styles.optionHead}>
            <View style={styles.iconCircle}>
              <Icon name="live" size={18} color={AU.ink} />
            </View>
            <View style={styles.flex}>
              <Text style={styles.title}>Cast to a TV</Text>
              <Text style={styles.small}>
                {Platform.OS === 'ios'
                  ? 'Opens in Safari. Then swipe down from the top right, tap Screen Mirroring and pick your TV (Apple TV or an AirPlay TV). Turn the phone sideways.'
                  : 'Opens in Chrome. Then tap the three dots, Cast, and pick your TV (Chromecast or a Google TV). Or use Smart View / Screen Cast from the quick settings.'}
              </Text>
            </View>
          </View>
          <Pressable onPress={cast} style={styles.goldBtn} accessibilityRole="button">
            <Text style={styles.goldBtnText}>Open the big screen</Text>
          </Pressable>
        </View>

        <View style={styles.bigOption}>
          <View style={styles.optionHead}>
            <View style={styles.iconCircle}>
              <Icon name="share" size={18} color={AU.ink} />
            </View>
            <View style={styles.flex}>
              <Text style={styles.title}>Share the big screen link</Text>
              <Text style={styles.small}>{"Open it on a laptop connected to a projector, or a smart TV's browser."}</Text>
              <Text style={styles.urlText} selectable numberOfLines={1}>
                {url.replace('https://', '')}
              </Text>
            </View>
          </View>
          <View style={styles.actionsRow}>
            <Pressable
              onPress={async () => {
                await Clipboard.setStringAsync(url);
                setCopied(true);
                haptic.success();
              }}
              style={[styles.btn, styles.flex]}
              accessibilityRole="button">
              <Text style={styles.btnText}>{copied ? 'Copied' : 'Copy link'}</Text>
            </Pressable>
            <Pressable onPress={() => void Share.share({ message: `${a.name} on the big screen: ${url}` }).catch(() => {})} style={[styles.btn, styles.flex]} accessibilityRole="button">
              <Text style={styles.btnText}>Share</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

/** Posters, downloads, the whole history and the big screen, as the website has them under its results. */
export function AuctionExtras({ a }: { a: Auction }) {
  const history = useHistory(a.code, a.rev);
  const [poster, setPoster] = useState<number | 'all' | null>(null);
  const [big, setBig] = useState(false);
  return (
    <>
      <View style={styles.actionsRow}>
        <Pressable onPress={() => setPoster('all')} style={[styles.btn, styles.flex]} accessibilityRole="button">
          <Text style={styles.btnText}>Posters</Text>
        </Pressable>
        <Pressable onPress={() => setBig(true)} style={[styles.btn, styles.flex]} accessibilityRole="button" accessibilityLabel="Show this auction on a big screen: cast it, or share the big screen link">
          <Text style={styles.btnText}>Big screen</Text>
        </Pressable>
      </View>
      {big ? <BigScreenSheet a={a} onClose={() => setBig(false)} /> : null}
      <Downloads a={a} history={history} />
      <HistoryList a={a} history={history} />
      {poster !== null ? <PosterSheet a={a} pick={poster} onPick={setPoster} onClose={() => setPoster(null)} /> : null}
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  bigOption: { borderWidth: 1, borderColor: AU.line, borderRadius: 18, padding: 14, gap: 10, backgroundColor: 'rgba(255,255,255,0.04)' },
  optionHead: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  urlText: { color: AU.lilacLight, fontSize: 12, marginTop: 4 },
  pad: { padding: 14, gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6 },
  name: { fontSize: 15, fontWeight: '700' },
  small: { color: AU.dim, fontSize: 12, lineHeight: 17 },
  teamLine: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  gold: { color: AU.goldLight, fontWeight: '800' },
  unsoldChip: { borderRadius: 999, borderWidth: 1, borderColor: AU.line, paddingHorizontal: 8, paddingVertical: 2 },
  unsoldText: { color: AU.dim, fontSize: 10, fontWeight: '900', letterSpacing: 1 },
  foldHead: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, minHeight: 60 },
  iconCircle: { width: 38, height: 38, borderRadius: 19, backgroundColor: 'rgba(255,255,255,0.1)', alignItems: 'center', justifyContent: 'center' },
  title: { color: AU.ink, fontSize: 17, fontWeight: '800' },
  chev: { color: AU.dim, fontSize: 22 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  histRow: { flexDirection: 'row', gap: 10, paddingVertical: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: AU.line },
  histLine: { color: AU.soft, fontSize: 14, lineHeight: 19 },
  histBig: { color: AU.ink, fontWeight: '700' },
  histAmt: { color: AU.soft, fontSize: 14, fontWeight: '700' },
  struck: { textDecorationLine: 'line-through', opacity: 0.55 },
  btn: { minHeight: 46, borderRadius: 999, borderWidth: 1, borderColor: AU.line, backgroundColor: 'rgba(255,255,255,0.06)', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  btnText: { color: AU.ink, fontSize: 15, fontWeight: '700' },
  goldBtn: { minHeight: 48, borderRadius: 999, backgroundColor: AU.gold, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, marginVertical: 4 },
  goldBtnText: { color: '#1a1206', fontSize: 15, fontWeight: '800' },
  dim: { opacity: 0.6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: 40, borderRadius: 999, borderWidth: 1, borderColor: AU.line, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center' },
  chipRow: { flexDirection: 'row', gap: 6, maxWidth: 200 },
  chipOn: { backgroundColor: AU.ink, borderColor: AU.ink },
  chipText: { color: AU.ink, fontSize: 13, fontWeight: '700' },
  chipTextOn: { color: AU.bg },
  actionsRow: { flexDirection: 'row', gap: 10 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)' },
  sheet: { backgroundColor: AU.bg, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 18, paddingBottom: 32, gap: 10 },
  sheetTitle: { color: AU.ink, fontSize: 19, fontWeight: '800' },
  posterBox: { alignItems: 'center' },
  poster: { width: POSTER_W * 0.8, height: POSTER_H * 0.8, backgroundColor: '#16211A', borderRadius: 14, overflow: 'hidden' },
  pFill: { flex: 1, padding: 14, gap: 10, borderWidth: 3, borderColor: 'transparent', borderRadius: 14 },
  pHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  pKicker: { color: AU.gold, fontSize: 9, fontWeight: '900', letterSpacing: 2 },
  pTitle: { color: '#fff', fontSize: 15, fontWeight: '900', lineHeight: 18 },
  pTeam: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  pTeamName: { color: '#fff', fontSize: 20, fontWeight: '900', flex: 1 },
  pList: { flex: 1, gap: 2, overflow: 'hidden' },
  pRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  pNum: { color: AU.dim, fontSize: 10, width: 14, textAlign: 'right' },
  pName: { color: '#fff', fontSize: 11, fontWeight: '700', flex: 1 },
  pRole: { color: AU.dim, fontSize: 9, fontWeight: '500' },
  pPrice: { color: AU.goldLight, fontSize: 11, fontWeight: '800' },
  pFoot: { gap: 2 },
  pFootText: { color: '#fff', fontSize: 11, fontWeight: '700' },
  pAddr: { color: AU.dim, fontSize: 9 },
  pGrid: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignContent: 'flex-start', overflow: 'hidden' },
  pCell: { borderWidth: 1, borderRadius: 10, padding: 6, gap: 1 },
  pTeamSmall: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  pCellName: { color: '#fff', fontSize: 11, fontWeight: '800', flex: 1 },
});
