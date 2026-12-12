import * as Linking from 'expo-linking';
import { Platform } from 'react-native';

import { api } from '@/lib/api';
import { addDaysIST, fetchOpenGames, fetchPastGames, ownTitle, PAST_DAYS, todayIST, type GameRow } from '@/lib/games';
import { fetchGamesByIds, fetchHome, fetchMyGames, fetchMyRequests, fetchProfile, gameOver, type MyGame } from '@/lib/me';
import { fetchLiveBrowse } from '@/lib/live';
import { fetchTournament } from '@/lib/tournament';
import { readAuctionBrowse } from '@/shared/auction/browse';
import { atParts } from '@/shared/auction/when';
import { filterNonExpiredGames } from '@/shared/games/expiry';
import { fixtureTitle } from '@/shared/tournament/format';
import { resolve } from '@/shared/tournament/standings';

/**
 * Everything coming up on TapTurf in one list, for the Calendar tab: open
 * games, tournament matches with a day, auctions with an auction day, and
 * matches live right now. All from public reads the other tabs already
 * make, from a year back (Show earlier) on. Days and times are India's (TapTurf's own), turned into instants
 * with +05:30 so a phone set to another zone still shows the right moment.
 */

export type Kind = 'game' | 'tournament' | 'auction' | 'live';
export type CalEvent = {
  key: string;
  kind: Kind;
  title: string;
  /** YYYY-MM-DD, India's calendar. */
  day: string;
  /** Instants (ms); null start: a whole-day item (no time given). */
  start: number | null;
  end: number | null;
  place: string | null;
  note: string | null;
  /** Happening now (a live match or auction): shown as "Live now", not a time. */
  liveNow?: boolean;
  /** Before today: shown under Show earlier, dimmed. Set for every item by sortEvents. */
  past?: boolean;
  /** A game's sport, for its icon. */
  sport?: string | null;
  /** Where tapping it goes in the app. */
  href: { pathname: string; params: Record<string, string> };
  /** The page on tapturf.in, for the calendar entry. */
  url: string;
};

const SITE = 'https://www.tapturf.in';
const ist = (day: string, time: string) => Date.parse(`${day}T${time.slice(0, 5)}:00+05:30`);
const HOUR = 3_600_000;
const cap = (s: string | null | undefined) => (s ? s.replace(/_/g, ' ')[0].toUpperCase() + s.replace(/_/g, ' ').slice(1) : '');
/** India's day an instant falls on. */
const dayOfMs = (ms: number) => new Date(ms + 5.5 * HOUR).toISOString().slice(0, 10);

/** One game as a calendar entry (the calendar page and the game page's Add to calendar). */
export function gameEvent(g: GameRow): CalEvent {
  const start = g.start_time ? ist(g.date, g.start_time) : null;
  const end = g.end_time && start != null ? ist(g.date, g.end_time) : start != null ? start + 2 * HOUR : null;
  const venue = g.turf?.name ?? g.venue_name ?? null;
  const area = g.turf?.area ?? g.venue_area ?? g.turf?.city ?? g.venue_city ?? null;
  const left = g.max_players != null ? Math.max(0, g.max_players - (g.current_players ?? 0)) : null;
  return {
    key: `g:${g.id}`,
    kind: 'game',
    sport: g.sport,
    title: ownTitle(g.title, g.sport) ?? (cap(g.sport) || 'Game'),
    day: g.date,
    start,
    end: end != null && start != null && end <= start ? end + 24 * HOUR : end,
    place: [venue, area].filter(Boolean).join(', ') || null,
    note: [cap(g.sport), left != null ? (left ? `${left} spots left` : 'Full') : null, g.price_per_player ? `₹${g.price_per_player} each` : null].filter(Boolean).join(' · ') || null,
    href: { pathname: '/game/[id]', params: { id: String(g.id) } },
    url: `${SITE}/game/${g.id}`,
  };
}

export async function loadCalendar(): Promise<{ events: CalEvent[]; failed: string[] }> {
  const failed: string[] = [];
  const today = todayIST();
  const from = addDaysIST(today, -PAST_DAYS);
  const [open, pastGames, live, auctions] = await Promise.all([fetchOpenGames(), fetchPastGames(), fetchLiveBrowse(), api<unknown>('/api/auction/browse')]);
  const games = { data: [...pastGames.data, ...filterNonExpiredGames(open.data)], error: open.error };
  if (pastGames.error) failed.push('past games');
  const events: CalEvent[] = [];

  if (games.error) failed.push('games');
  for (const g of games.data) events.push(gameEvent(g));

  if (!live.ok) failed.push('live');
  else {
    for (const m of live.body.live) {
      const at = Date.parse(m.startedAt);
      events.push({
        key: `l:${m.code}`,
        kind: 'live',
        title: `${m.teamA} vs ${m.teamB}`,
        day: today,
        start: Number.isFinite(at) ? at : null,
        end: Number.isFinite(at) ? Math.max(at + HOUR, Date.now()) : null,
        liveNow: true,
        place: null,
        note: [m.tournament?.name ?? null, m.line].filter(Boolean).join(' · ') || null,
        href: { pathname: '/live/[code]', params: { code: m.code } },
        url: `${SITE}/live/${m.code}`,
      });
    }
    const t = await tournamentEvents(live.body.tournaments.slice(0, 8), from);
    events.push(...t.events);
    failed.push(...t.failed);
  }

  const list = auctions.ok ? readAuctionBrowse(auctions.body)?.list : null;
  if (!list) failed.push('auctions');
  for (const a of list ?? []) {
    const at = a.at ? atParts(a.at) : null;
    // Running now: today, as "Live now". Finished: on its auction day, or the day it last changed. Paused or not started: on its auction day.
    const running = a.status === 'live' && !a.paused;
    const day = running ? today : a.status === 'done' ? (at?.day ?? dayOfMs(a.updated)) : at?.day;
    if (!day || day < from || (a.status !== 'done' && !running && day < today)) continue;
    const start = running ? null : at?.time ? ist(at.day, at.time) : null;
    events.push({
      key: `a:${a.code}`,
      kind: 'auction',
      title: /auction/i.test(a.name) ? a.name : `${a.name} auction`,
      day,
      start,
      end: start != null ? start + 3 * HOUR : null,
      liveNow: running,
      place: null,
      note: [a.status === 'live' && a.paused ? 'Paused' : a.status === 'done' ? 'Finished' : null, `${a.teams} teams · ${a.players} ${a.players === 1 ? 'player' : 'players'}`, a.host ? `by ${a.host.name}` : null]
        .filter(Boolean)
        .join(' · '),
      href: { pathname: '/auction/[code]', params: { code: a.code } },
      url: `${SITE}/auction/${a.code}`,
    });
  }

  sortEvents(events);
  return { events, failed };
}

/** Each tournament's matches with a day from `from` on (played ones with their result) (its own read, as its page makes it). */
export async function tournamentEvents(list: readonly { code: string; name: string }[], from: string): Promise<{ events: CalEvent[]; failed: string[] }> {
  const events: CalEvent[] = [];
  const failed: string[] = [];
  const reads = await Promise.all(list.map((t) => fetchTournament(t.code)));
  reads.forEach((r, i) => {
    const bt = list[i];
    if (!r.ok) {
      failed.push(`tournament ${bt.name}`);
      return;
    }
    const t = r.body.tournament;
    let res: ReturnType<typeof resolve> | null = null;
    try {
      res = resolve(t, r.body.live);
    } catch {
      res = null;
    }
    if (!res) return;
    const venue = t.settings.venue ? [t.settings.venue.name, t.settings.venue.area].filter(Boolean).join(', ') : null;
    for (const x of res.fixtures) {
      const f = x.fixture;
      if (!f.day || f.day < from) continue;
      const start = f.time ? ist(f.day, f.time) : null;
      const overs = t.settings.overs ?? 10;
      events.push({
        key: `t:${t.code}:${f.id}`,
        kind: 'tournament',
        title: `${x.homeName ?? x.homeLabel} vs ${x.awayName ?? x.awayLabel}`,
        day: f.day,
        start,
        end: start != null ? start + Math.max(1, Math.round((overs * 2 * 4) / 60)) * HOUR : null,
        place: venue,
        liveNow: x.state === 'live',
        note: [t.name, fixtureTitle(f, t.fixtures, t.settings.playoffs), x.state === 'done' ? (x.text ?? 'Played') : null].filter(Boolean).join(' · '),
        href: { pathname: '/tournament/[code]', params: { code: t.code } },
        url: `${SITE}/tournament/${t.code}`,
      });
    }
  });
  return { events, failed };
}

/** By day; on a day, what is live now first, then whole-day items, then by time. */
function sortEvents(events: CalEvent[]) {
  const today = todayIST();
  for (const e of events) e.past = e.day < today;
  const rank = (e: CalEvent) => (e.liveNow ? -2 : (e.start ?? -1));
  events.sort((x, y) => (x.day < y.day ? -1 : x.day > y.day ? 1 : rank(x) - rank(y) || x.title.localeCompare(y.title)));
}

function myGameEvent(g: MyGame, note: string): CalEvent {
  const start = g.start_time ? ist(g.date, g.start_time) : null;
  const end = g.end_time && start != null ? ist(g.date, g.end_time) : start != null ? start + 2 * HOUR : null;
  return {
    key: `g:${g.id}`,
    kind: 'game',
    sport: g.sport,
    title: ownTitle(g.title, g.sport) ?? `${cap(g.sport) || 'Game'}`,
    day: g.date,
    start,
    end: end != null && start != null && end <= start ? end + 24 * HOUR : end,
    place: g.venue,
    note: [note, ownTitle(g.title, g.sport) ? cap(g.sport) : null, g.max_players ? `${g.current_players ?? 0}/${g.max_players} players` : null].filter(Boolean).join(' · '),
    href: { pathname: '/game/[id]', params: { id: String(g.id) } },
    url: `${SITE}/game/${g.id}`,
  };
}

export type MyCalendar = { login: true } | { login: false; events: CalEvent[]; failed: string[] };

/**
 * The signed-in person's own calendar: games they host or play in, games
 * they asked to join (still waiting), auctions they run, own a team in or
 * play in, matches of the tournaments they run, and matches they score or
 * are tagged in that are live now. The same reads as the Me screen.
 */
export async function loadMyCalendar(): Promise<MyCalendar> {
  const profile = await fetchProfile();
  if (!profile.ok) {
    if (profile.login) return { login: true };
    return { login: false, events: [], failed: ['your account'] };
  }
  const today = todayIST();
  const failed: string[] = [];
  const events: CalEvent[] = [];
  const [games, home, mine] = await Promise.all([fetchMyGames(profile.data.id), fetchHome(), fetchMyRequests()]);

  if (games.error) failed.push('your games');
  const have = new Set(games.data.map((g) => g.id));
  const from = addDaysIST(today, -PAST_DAYS);
  for (const g of games.data) {
    if (g.date < from) continue;
    if (!gameOver(g)) events.push(myGameEvent(g, g.hosting ? 'Hosting' : 'Playing'));
    else events.push(myGameEvent(g, g.status === 'cancelled' ? 'Cancelled' : g.hosting ? 'You hosted' : 'You played'));
  }

  if (!mine.ok) failed.push('your requests');
  const waiting = mine.ok ? [...new Set(mine.data.filter((r) => r.status === 'pending' && !have.has(r.game_id)).map((r) => r.game_id))] : [];
  for (const g of await fetchGamesByIds(waiting)) if (!gameOver(g)) events.push(myGameEvent(g, 'Request sent, waiting for the host'));

  if (!home.ok) failed.push('your auctions, tournaments and live matches');
  else {
    const h = home.data;
    for (const a of h.auctions) {
      const at = a.at ? atParts(a.at) : null;
      const running = a.status === 'live' && !a.paused;
      const day = running ? today : a.status === 'done' ? (at?.day ?? (a.updatedAt ? dayOfMs(a.updatedAt) : null)) : at?.day;
      if (!day || day < from || (a.status !== 'done' && !running && day < today)) continue;
      const start = running ? null : at?.time ? ist(at.day, at.time) : null;
      const role = [a.organiser ? 'You run it' : null, a.owner ? `${a.owner.team} owner` : null, a.player ? 'You are a player' : null].filter(Boolean).join(', ');
      events.push({
        key: `a:${a.code}`,
        kind: 'auction',
        title: /auction/i.test(a.name) ? a.name : `${a.name} auction`,
        day,
        start,
        end: start != null ? start + 3 * HOUR : null,
        liveNow: running,
        place: null,
        note: [a.status === 'live' && a.paused ? 'Paused' : a.status === 'done' ? 'Finished' : null, role, `${a.teams} teams · ${a.players} ${a.players === 1 ? 'player' : 'players'}`].filter(Boolean).join(' · '),
        href: { pathname: '/auction/[code]', params: { code: a.code } },
        url: `${SITE}/auction/${a.code}`,
      });
    }
    const t = await tournamentEvents(h.tournaments.slice(0, 8), from);
    events.push(...t.events);
    failed.push(...t.failed);
    const seen = new Set<string>();
    for (const [l, why] of [...h.live.map((l) => [l, l.status === 'live' ? 'You are scoring' : 'You scored'] as const), ...h.tagged.map((l) => [l, l.status === 'live' ? 'You are tagged' : 'You were tagged'] as const)]) {
      if (seen.has(l.code)) continue;
      const live = l.status === 'live';
      const day = live ? today : l.updatedAt ? dayOfMs(l.updatedAt) : null;
      if (!day || day < from) continue;
      seen.add(l.code);
      events.push({
        key: `l:${l.code}`,
        kind: 'live',
        title: l.title,
        day,
        start: live ? null : l.updatedAt,
        end: null,
        liveNow: live,
        place: null,
        note: [why, cap(l.sport)].filter(Boolean).join(' · '),
        href: { pathname: '/live/[code]', params: { code: l.code } },
        url: `${SITE}/live/${l.code}`,
      });
    }
  }
  sortEvents(events);
  return { login: false, events, failed };
}

/* ------------------------------------------------------------------ */
/* Adding to a calendar                                                 */
/* ------------------------------------------------------------------ */

const utcStamp = (ms: number) =>
  new Date(ms)
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '');
const dayStamp = (day: string) => day.replace(/-/g, '');
const nextDay = (day: string) => {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
};

/** Google Calendar's "new event" page, filled in. Opens the app or the site; nothing is sent until the person saves. */
export function googleCalendarUrl(e: CalEvent): string {
  const dates = e.start != null ? `${utcStamp(e.start)}/${utcStamp(e.end ?? e.start + HOUR)}` : `${dayStamp(e.day)}/${dayStamp(nextDay(e.day))}`;
  const q = new URLSearchParams({ action: 'TEMPLATE', text: e.title, dates, details: [e.note, `On TapTurf: ${e.url}`].filter(Boolean).join('\n'), ctz: 'Asia/Kolkata' });
  if (e.place) q.set('location', e.place);
  return `https://calendar.google.com/calendar/render?${q.toString()}`;
}

export async function addToGoogle(e: CalEvent) {
  await Linking.openURL(googleCalendarUrl(e));
}

/** The phone's own "new event" screen, filled in: the person checks it and saves (nothing is saved without them). */
export async function addToPhone(e: CalEvent): Promise<'saved' | 'canceled' | 'done' | 'unavailable'> {
  if (Platform.OS === 'web') return 'unavailable';
  try {
    const Calendar = await import('expo-calendar/legacy');
    const start = e.start != null ? new Date(e.start) : new Date(`${e.day}T00:00:00+05:30`);
    const end = e.start != null ? new Date(e.end ?? e.start + HOUR) : new Date(`${nextDay(e.day)}T00:00:00+05:30`);
    const r = await Calendar.createEventInCalendarAsync({
      title: e.title,
      startDate: start,
      endDate: end,
      allDay: e.start == null,
      location: e.place ?? undefined,
      notes: [e.note, `On TapTurf: ${e.url}`].filter(Boolean).join('\n'),
      url: e.url,
      timeZone: 'Asia/Kolkata',
    });
    return r.action === 'saved' ? 'saved' : r.action === 'canceled' ? 'canceled' : 'done';
  } catch {
    return 'unavailable';
  }
}
