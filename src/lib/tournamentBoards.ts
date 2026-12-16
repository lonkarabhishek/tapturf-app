import { useEffect, useState } from 'react';

import { fetchFollowed, isLiveBoard } from '@/lib/follow';
import { withSquads, type Squads } from '@/lib/squadLinks';
import { derive, type Match, type MatchView } from '@/shared/cricket/scoring';
import { fielderOf } from '@/shared/tournament/awards';

/**
 * A tournament's stats leaderboards while it runs (the site owner, 16 Dec 2026: "when a tournament is Running (and a
 * tournament can last days) show Awards leaderboards. And also show other stats leaderboard as well"). Worked out on
 * the phone from the tournament's own scorecards (each fixture scored live, GET /api/live/<code>, the CDN's shared
 * copy), the same ones the awards are counted from: most runs, wickets, sixes, fours, highest score, best bowling,
 * strike rate, economy and catches. A player is one name on one team; the scorer's placeholders ("Batter 1") are
 * nobody. A profile tag comes from the scorecard, or from the tournament's auction (squadLinks).
 */

export type Tally = {
  key: string;
  name: string;
  team: string;
  tag: string | null;
  matches: number;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  innings: number;
  /** Best innings: runs, balls, not out. */
  high: { runs: number; balls: number; notOut: boolean } | null;
  wickets: number;
  bowled: number;
  conceded: number;
  /** Best figures: wickets, runs. */
  best: { wickets: number; runs: number } | null;
  catches: number;
};

export type BoardRow = { key: string; name: string; team: string; tag: string | null; value: string; sub: string | null; lines: string[] };
export type Board = { id: string; title: string; rows: BoardRow[] };

const PLACEHOLDER = /^(batter|bowler|fielder|player) \d+$/i;
const plain = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');
const real = (name: string) => !!name.trim() && !PLACEHOLDER.test(name.trim());
const overs = (balls: number) => `${Math.floor(balls / 6)}${balls % 6 ? `.${balls % 6}` : ''}`;

/** Every named player's numbers across the scorecards. */
export function tallyPlayers(views: MatchView[]): Tally[] {
  const all = new Map<string, Tally>();
  const at = (name: string, team: string, tag: string | null | undefined, match: string, seen: Map<string, Set<string>>): Tally => {
    const key = `${plain(name)}|${plain(team)}`;
    let t = all.get(key);
    if (!t) {
      t = { key, name: name.trim(), team, tag: null, matches: 0, runs: 0, balls: 0, fours: 0, sixes: 0, innings: 0, high: null, wickets: 0, bowled: 0, conceded: 0, best: null, catches: 0 };
      all.set(key, t);
    }
    if (tag && !t.tag) t.tag = tag;
    const s = seen.get(key) ?? new Set<string>();
    if (!s.has(match)) {
      s.add(match);
      seen.set(key, s);
      t.matches += 1;
    }
    return t;
  };
  const seen = new Map<string, Set<string>>();
  views.forEach((v, mi) => {
    const match = `${mi}:${v.id}`;
    for (const inn of v.innings) {
      for (const b of inn.batters) {
        if (!real(b.name)) continue;
        const t = at(b.name, inn.battingName, b.tag?.u, match, seen);
        if (b.balls > 0 || b.status !== 'batting' || b.runs > 0) {
          t.innings += 1;
          t.runs += b.runs;
          t.balls += b.balls;
          t.fours += b.fours;
          t.sixes += b.sixes;
          const notOut = b.status !== 'out';
          if (!t.high || b.runs > t.high.runs || (b.runs === t.high.runs && b.balls < t.high.balls)) t.high = { runs: b.runs, balls: b.balls, notOut };
        }
        const f = b.status === 'out' ? fielderOf(b.howOut) : null;
        if (f && f.kind === 'c' && real(f.name)) at(f.name, inn.bowlingName, null, match, seen).catches += 1;
      }
      for (const w of inn.bowlers) {
        if (!real(w.name) || w.balls === 0) continue;
        const t = at(w.name, inn.bowlingName, w.tag?.u, match, seen);
        t.wickets += w.wickets;
        t.bowled += w.balls;
        t.conceded += w.runs;
        if (!t.best || w.wickets > t.best.wickets || (w.wickets === t.best.wickets && w.runs < t.best.runs)) t.best = { wickets: w.wickets, runs: w.runs };
      }
    }
  });
  return [...all.values()];
}

/** How many rows each board shows. */
export const BOARD_ROWS = 5;
/** A strike rate needs this many balls faced, an economy this many bowled, so one lucky hit does not top it. */
export const MIN_BALLS_SR = 12;
export const MIN_BALLS_ECON = 12;

const lineOf = (t: Tally): string[] =>
  [
    t.innings ? `Batting: ${t.runs} runs off ${t.balls} balls in ${t.innings} ${t.innings === 1 ? 'innings' : 'innings'}${t.sixes ? `, ${t.sixes} sixes` : ''}` : '',
    t.bowled ? `Bowling: ${t.wickets} ${t.wickets === 1 ? 'wicket' : 'wickets'} for ${t.conceded} in ${overs(t.bowled)} overs` : '',
    t.catches ? `Fielding: ${t.catches} ${t.catches === 1 ? 'catch' : 'catches'}` : '',
  ].filter(Boolean);

/** The boards, each its top BOARD_ROWS; a board with nobody on it is left out. */
export function boardsOf(tallies: Tally[]): Board[] {
  const row = (t: Tally, value: string, sub: string | null): BoardRow => ({ key: t.key, name: t.name, team: t.team, tag: t.tag, value, sub, lines: lineOf(t) });
  const top = (list: Tally[], cmp: (a: Tally, b: Tally) => number) => [...list].sort((a, b) => cmp(a, b) || a.name.localeCompare(b.name)).slice(0, BOARD_ROWS);
  const sr = (t: Tally) => (t.balls ? (t.runs * 100) / t.balls : 0);
  const econ = (t: Tally) => (t.bowled ? (t.conceded * 6) / t.bowled : 99);
  const boards: Board[] = [
    {
      id: 'runs',
      title: 'Most runs',
      rows: top(
        tallies.filter((t) => t.runs > 0),
        (a, b) => b.runs - a.runs || sr(b) - sr(a),
      ).map((t) => row(t, String(t.runs), `${t.innings} inn · SR ${sr(t).toFixed(0)}`)),
    },
    {
      id: 'wickets',
      title: 'Most wickets',
      rows: top(
        tallies.filter((t) => t.wickets > 0),
        (a, b) => b.wickets - a.wickets || econ(a) - econ(b),
      ).map((t) => row(t, String(t.wickets), `${overs(t.bowled)} ov · ${t.conceded} runs`)),
    },
    {
      id: 'high',
      title: 'Highest score',
      rows: top(
        tallies.filter((t) => t.high && t.high.runs > 0),
        (a, b) => b.high!.runs - a.high!.runs || a.high!.balls - b.high!.balls,
      ).map((t) => row(t, `${t.high!.runs}${t.high!.notOut ? '*' : ''}`, `${t.high!.balls} balls`)),
    },
    {
      id: 'best',
      title: 'Best bowling',
      rows: top(
        tallies.filter((t) => t.best && t.best.wickets > 0),
        (a, b) => b.best!.wickets - a.best!.wickets || a.best!.runs - b.best!.runs,
      ).map((t) => row(t, `${t.best!.wickets}/${t.best!.runs}`, null)),
    },
    {
      id: 'sixes',
      title: 'Most sixes',
      rows: top(
        tallies.filter((t) => t.sixes > 0),
        (a, b) => b.sixes - a.sixes,
      ).map((t) => row(t, String(t.sixes), null)),
    },
    {
      id: 'fours',
      title: 'Most fours',
      rows: top(
        tallies.filter((t) => t.fours > 0),
        (a, b) => b.fours - a.fours,
      ).map((t) => row(t, String(t.fours), null)),
    },
    {
      id: 'sr',
      title: `Best strike rate (${MIN_BALLS_SR}+ balls)`,
      rows: top(
        tallies.filter((t) => t.balls >= MIN_BALLS_SR),
        (a, b) => sr(b) - sr(a),
      ).map((t) => row(t, sr(t).toFixed(1), `${t.runs} off ${t.balls}`)),
    },
    {
      id: 'econ',
      title: `Best economy (${MIN_BALLS_ECON}+ balls)`,
      rows: top(
        tallies.filter((t) => t.bowled >= MIN_BALLS_ECON),
        (a, b) => econ(a) - econ(b),
      ).map((t) => row(t, econ(t).toFixed(2), `${overs(t.bowled)} ov`)),
    },
    {
      id: 'catches',
      title: 'Most catches',
      rows: top(
        tallies.filter((t) => t.catches > 0),
        (a, b) => b.catches - a.catches,
      ).map((t) => row(t, String(t.catches), null)),
    },
  ];
  return boards.filter((b) => b.rows.length);
}

const cache = new Map<string, MatchView | null>();
async function viewOf(code: string, squads: Squads | null): Promise<MatchView | null> {
  const k = `${code}|${squads ? 'sq' : ''}`;
  if (cache.has(k)) return cache.get(k) ?? null;
  const r = await fetchFollowed(code);
  let v: MatchView | null = null;
  if (r.ok && r.value.match && !isLiveBoard(r.value.match)) {
    try {
      v = derive(withSquads(r.value.match as Match, squads));
    } catch {
      v = null;
    }
  }
  // A finished match is kept for the app's run; one still being played is read again next time.
  if (v && v.status === 'done') cache.set(k, v);
  return v;
}

/** The boards for a tournament's scorecards (live codes), four read at a time. null while reading. `tick` reads again. */
export function useTournamentBoards(codes: string[], squads: Squads | null, tick = 0): Board[] | null {
  const [boards, setBoards] = useState<Board[] | null>(null);
  const key = codes.join(',');
  useEffect(() => {
    let live = true;
    const list = key ? key.split(',') : [];
    void (async () => {
      const views: MatchView[] = [];
      for (let i = 0; i < list.length; i += 4) {
        const got = await Promise.all(list.slice(i, i + 4).map((c) => viewOf(c, squads)));
        for (const v of got) if (v) views.push(v);
      }
      if (live) setBoards(boardsOf(tallyPlayers(views)));
    })();
    return () => {
      live = false;
    };
  }, [key, squads, tick]);
  return boards;
}
