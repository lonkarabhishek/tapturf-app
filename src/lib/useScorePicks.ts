import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { boardShelf, cricketShelf } from '@/lib/matchShelf';
import { deviceZone, zoneInIndia } from '@/lib/region';
import { sportOrder, type ScoreOrder } from '@/lib/scorePicks';
import { readKey } from '@/lib/store';
import { deriveBoard, sanitizeBoard, SPORT_LIST } from '@/shared/board/index';
import { derive, restoreMatch } from '@/shared/cricket/scoring';

/** The match being scored on this phone, still going: the Score tab offers to carry on with it. */
export type Going = { sport: string; label: string; title: string; line: string };

const BOARD_KEY = 'tapturf_app_board_v1';
const MATCH_KEY = 'tapturf_app_match_v1';
const keyOfLabel = (label: string | undefined) => SPORT_LIST.find((s) => s.label === label)?.sport ?? null;
const lastAt = (events: readonly { at?: number }[], created: number) => events.reduce((m, e) => (typeof e.at === 'number' && e.at > m ? e.at : m), created);

/** What the Score tab knows about this person, from this phone only: the sports they scored and a match still going. */
async function readPicks(): Promise<{ order: ScoreOrder; going: Going | null }> {
  const seen: { key: string; at: number }[] = [];
  let going: (Going & { at: number }) | null = null;
  for (const e of await boardShelf.list().catch(() => [])) {
    const k = keyOfLabel(e.sport);
    if (k) seen.push({ key: k, at: e.updatedAt });
  }
  for (const e of await cricketShelf.list().catch(() => [])) seen.push({ key: 'cricket', at: e.updatedAt });
  try {
    const raw = await readKey(BOARD_KEY);
    const b = raw ? sanitizeBoard(JSON.parse(raw)) : null;
    if (b) {
      const v = deriveBoard(b);
      const at = lastAt(b.events as { at?: number }[], b.createdAt);
      seen.push({ key: b.sport, at });
      if (v.status !== 'done' && b.events.length) going = { sport: b.sport, label: v.sportName, title: `${v.teams.a.name} vs ${v.teams.b.name}`, line: v.headline, at };
    }
  } catch {
    /* nothing kept */
  }
  try {
    const raw = await readKey(MATCH_KEY);
    const m = raw ? restoreMatch(JSON.parse(raw)) : null;
    if (m) {
      const v = derive(m);
      const at = lastAt(m.events as { at?: number }[], m.createdAt);
      seen.push({ key: 'cricket', at });
      if (v.status !== 'done' && m.events.length && (!going || at > going.at)) going = { sport: 'cricket', label: 'Cricket', title: `${v.setup.teamA} vs ${v.setup.teamB}`, line: v.headline, at };
    }
  } catch {
    /* nothing kept */
  }
  const recent = seen.sort((x, y) => y.at - x.at).map((s) => s.key);
  // The Score tab is for phones outside India; an Indian zone gets here only by the site owner's test switch
  // (lib/regionTest.ts), and then it should look as it does abroad with no place known: Padel first.
  const zone = deviceZone();
  return { order: sportOrder({ zone: zoneInIndia(zone) ? null : zone, recent }), going: going ? { sport: going.sport, label: going.label, title: going.title, line: going.line } : null };
}

/** Read again each time the tab is shown, so a match just scored moves its sport to the top. */
export function useScorePicks(): { order: ScoreOrder; going: Going | null } | null {
  const [picks, setPicks] = useState<{ order: ScoreOrder; going: Going | null } | null>(null);
  useFocusEffect(
    useCallback(() => {
      let off = false;
      void readPicks().then((p) => !off && setPicks(p));
      return () => {
        off = true;
      };
    }, []),
  );
  return picks;
}
