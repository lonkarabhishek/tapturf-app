import { useEffect, useState } from 'react';

import { cap, Fold, Line, LIVE_RED, Section } from '@/components/me-parts';
import { useSession } from '@/lib/auth';
import { ago, fetchHome, type Home, type HomeLive } from '@/lib/me';

/**
 * "Yours" inside a tool, as Player auctions has (his ask, 15 Dec 2026: "Just like player auctions can we have your
 * tournaments, your scores, etc inside those tiles as well"). Read from the same GET /api/me/home the Me tab uses, so
 * signed-in only; nothing shows for a guest or while it loads, and a failed read just leaves it out.
 */
function useHome(): Home | null {
  const session = useSession();
  const [home, setHome] = useState<Home | null>(null);
  const uid = session?.user.id ?? null;
  useEffect(() => {
    let live = true;
    if (!uid) return;
    void fetchHome().then((r) => live && r.ok && setHome(r.data));
    return () => {
      live = false;
    };
  }, [uid]);
  return uid ? home : null;
}

/** Tournaments grouped by state (the same groups as the Me tab): the ones that can still change open, finished folded. */
type TournamentGroup = 'live' | 'on' | 'soon' | 'done';
export const TOURNAMENT_GROUPS: { key: TournamentGroup; label: string; open: boolean }[] = [
  { key: 'live', label: 'Live now', open: true },
  { key: 'on', label: 'In progress', open: true },
  { key: 'soon', label: 'Not started', open: true },
  { key: 'done', label: 'Finished', open: false },
];
export function tournamentGroup(t: { played: number; fixtures: number; liveNow: number }): TournamentGroup {
  if (t.liveNow > 0) return 'live';
  if (t.fixtures > 0 && t.played >= t.fixtures) return 'done';
  return t.played > 0 ? 'on' : 'soon';
}

/** Your tournaments, on Host a tournament. */
export function YourTournaments() {
  const h = useHome();
  if (!h?.tournaments.length) return null;
  return (
    <Section title="Your tournaments" right={String(h.tournaments.length)}>
      {TOURNAMENT_GROUPS.map((g) => {
        const rows = h.tournaments.filter((t) => tournamentGroup(t) === g.key);
        return (
          <Fold key={g.key} label={g.label} count={rows.length} open={g.open}>
            {rows.map((t) => (
              <Line
                key={t.code}
                icon="trophy"
                title={t.name}
                body={`${t.played} of ${t.fixtures} ${t.fixtures === 1 ? 'match' : 'matches'} played`}
                tag={t.liveNow ? `${t.liveNow} live` : undefined}
                tagColor={t.liveNow ? LIVE_RED : undefined}
                href={`/tournament/${t.code}`}
              />
            ))}
          </Fold>
        );
      })}
    </Section>
  );
}

/** A cricket match (the scorer) or another sport's (the scoreboards). */
const isCricket = (l: HomeLive) => l.tool === 'cricket' || (!l.sport && l.tool !== 'scoreboard') || l.sport === 'cricket';

/** Your scores, in the cricket scorer or the scoreboards: matches you score, live ones open, finished ones folded. */
export function YourScores({ kind }: { kind: 'cricket' | 'boards' }) {
  const h = useHome();
  const [now] = useState(() => Date.now());
  if (!h) return null;
  const mine = h.live.filter((l) => (kind === 'cricket' ? isCricket(l) : !isCricket(l)));
  if (!mine.length) return null;
  const row = (l: HomeLive) => (
    <Line
      key={l.code}
      icon={l.status === 'live' ? 'live' : 'chart'}
      title={l.title}
      body={`${l.sport ? `${cap(l.sport)} · ` : ''}${l.updatedAt ? `updated ${ago(l.updatedAt, now)}` : ''}`}
      tag={l.status === 'live' ? 'Live' : 'Done'}
      tagColor={l.status === 'live' ? LIVE_RED : undefined}
      href={`/live/${l.code}`}
    />
  );
  const live = mine.filter((l) => l.status === 'live');
  const done = mine.filter((l) => l.status !== 'live');
  return (
    <Section title="Your scores" right={String(mine.length)}>
      <Fold label="Live now" count={live.length} open>
        {live.map(row)}
      </Fold>
      <Fold label="Finished" count={done.length} open={!live.length && done.length <= 3}>
        {done.map(row)}
      </Fold>
    </Section>
  );
}
