import AsyncStorage from '@react-native-async-storage/async-storage';
import { router, type Href } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';

import type { IconName } from '@/components/icons';

/**
 * Every working tool in the app, grouped by what someone is doing
 * (docs/roadmap.md, Tools), and the ones this phone has starred or
 * opened lately. Only tools that work are listed: nothing half built.
 * Favourites and recents are kept on the phone only.
 */

export type SportToolId = 'football' | 'basketball' | 'volleyball' | 'badminton' | 'pickleball' | 'tennis' | 'tabletennis' | 'padel' | 'othersport';
export type ToolId = 'scorer' | 'toss' | 'teams' | 'umpire' | 'boards' | 'scorecard' | 'tournament' | 'auctions' | 'live' | 'nrr' | 'expenses' | SportToolId;
export type Tint = 'sage' | 'lilac' | 'oat' | 'sky' | 'peach';
export type Tool = { id: ToolId; title: string; body: string; icon: IconName; href: Href; offline?: boolean; tint: Tint };

export const TOOLS: Record<ToolId, Tool> = {
  scorer: { id: 'scorer', title: 'Cricket scorer', body: 'Ball by ball, live on tapturf.in', icon: 'bat', href: '/tools/cricket-scorer', tint: 'sage' },
  toss: { id: 'toss', title: 'Cricket toss', body: 'Heads or tails', icon: 'coin', href: '/tools/cricket-toss', offline: true, tint: 'oat' },
  teams: { id: 'teams', title: 'Team generator', body: 'Fair teams in a tap', icon: 'people', href: '/tools/team-generator', offline: true, tint: 'lilac' },
  umpire: { id: 'umpire', title: 'Umpire counter', body: 'Balls, overs, wickets', icon: 'counter', href: '/tools/umpire-counter', offline: true, tint: 'sky' },
  boards: { id: 'boards', title: 'Scoreboards', body: 'Football, badminton and more', icon: 'board', href: '/tools/sport-scoreboard', offline: true, tint: 'peach' },
  scorecard: { id: 'scorecard', title: 'Scorecard maker', body: 'A result card to share', icon: 'image', href: '/tools/scorecard-maker', offline: true, tint: 'sage' },
  tournament: { id: 'tournament', title: 'Host a tournament', body: 'League, playoffs or a series, live', icon: 'trophy', href: '/tournament/new', tint: 'lilac' },
  auctions: { id: 'auctions', title: 'Player auctions', body: 'Run one, bid, or follow live', icon: 'gavel', href: '/auctions', tint: 'peach' },
  live: { id: 'live', title: 'Live', body: 'Scores, tournaments and auctions now', icon: 'live', href: '/live', tint: 'sky' },
  nrr: { id: 'nrr', title: 'NRR calculator', body: 'Net run rate', icon: 'chart', href: '/tools/nrr-calculator', offline: true, tint: 'oat' },
  expenses: { id: 'expenses', title: 'Expense splitter', body: 'Who pays whom', icon: 'rupee', href: '/tools/expense-splitter', offline: true, tint: 'sage' },
  ...sportTools(),
};

/** One tile per sport, each opening the scoreboard set to that sport (the website has a page per sport). */
function sportTools(): Record<SportToolId, Tool> {
  const s = (id: SportToolId, sport: string, title: string, body: string, icon: IconName, tint: Tint): [SportToolId, Tool] => [
    id,
    { id, title, body: `${body} · live link`, icon, href: { pathname: '/tools/sport-scoreboard', params: { sport } }, tint },
  ];
  return Object.fromEntries([
    s('football', 'football', 'Football', 'Goals and the clock', 'football', 'sage'),
    s('basketball', 'basketball', 'Basketball', 'Points and quarters', 'basketball', 'peach'),
    s('volleyball', 'volleyball', 'Volleyball', 'Points and sets', 'volleyball', 'sky'),
    s('badminton', 'badminton', 'Badminton', 'Points and games', 'shuttle', 'lilac'),
    s('pickleball', 'pickleball', 'Pickleball', 'Points and games', 'paddle', 'oat'),
    s('tennis', 'tennis', 'Tennis', 'Games and sets', 'racket', 'sage'),
    s('tabletennis', 'table-tennis', 'Table tennis', 'Points and games', 'paddle', 'sky'),
    s('padel', 'padel', 'Padel', 'Games and sets', 'racket', 'peach'),
    s('othersport', 'other', 'Other sport', 'Any game with a score', 'board', 'oat'),
  ]) as Record<SportToolId, Tool>;
}

export const TOOL_GROUPS: { title: string; blurb: string; ids: ToolId[] }[] = [
  {
    title: 'Live scoring',
    blurb: 'Score any sport on this phone and share a live link',
    ids: ['scorer', 'football', 'basketball', 'volleyball', 'badminton', 'pickleball', 'tennis', 'tabletennis', 'padel', 'othersport'],
  },
  { title: 'Match day', blurb: 'On the ground, before and during the game', ids: ['toss', 'teams', 'umpire', 'scorecard'] },
  { title: 'Tournaments and auctions', blurb: 'Run the whole event', ids: ['tournament', 'auctions', 'live'] },
  { title: 'Calculators', blurb: 'Sort out the numbers', ids: ['nrr', 'expenses'] },
];

/** For someone who has starred and opened nothing yet. */
export const POPULAR: ToolId[] = ['scorer', 'toss', 'teams', 'auctions'];

const FAVS_KEY = 'tapturf_app_tool_favs_v1';
const RECENT_KEY = 'tapturf_app_tool_recent_v1';
const RECENT_MAX = 6;

const isId = (x: unknown): x is ToolId => typeof x === 'string' && x in TOOLS;

async function readIds(key: string): Promise<ToolId[]> {
  try {
    const raw = await AsyncStorage.getItem(key);
    const list = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(list) ? list.filter(isId) : [];
  } catch {
    return [];
  }
}

/** Every screen showing tools hears a change made on another. */
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((f) => f());

export async function toggleFavourite(id: ToolId) {
  const now = await readIds(FAVS_KEY);
  const next = now.includes(id) ? now.filter((x) => x !== id) : [...now, id];
  await AsyncStorage.setItem(FAVS_KEY, JSON.stringify(next)).catch(() => {});
  changed();
}

/** Opens a tool and notes it as recently used. */
export function openTool(id: ToolId) {
  router.push(TOOLS[id].href);
  void readIds(RECENT_KEY).then(async (now) => {
    const next = [id, ...now.filter((x) => x !== id)].slice(0, RECENT_MAX);
    await AsyncStorage.setItem(RECENT_KEY, JSON.stringify(next)).catch(() => {});
    changed();
  });
}

export function useToolLists(): { favs: ToolId[]; recent: ToolId[]; ready: boolean } {
  const [state, setState] = useState<{ favs: ToolId[]; recent: ToolId[]; ready: boolean }>({ favs: [], recent: [], ready: false });
  const load = useCallback(() => {
    void Promise.all([readIds(FAVS_KEY), readIds(RECENT_KEY)]).then(([favs, recent]) => setState({ favs, recent, ready: true }));
  }, []);
  useEffect(() => {
    const t = setTimeout(load, 0);
    listeners.add(load);
    return () => {
      clearTimeout(t);
      listeners.delete(load);
    };
  }, [load]);
  return state;
}
