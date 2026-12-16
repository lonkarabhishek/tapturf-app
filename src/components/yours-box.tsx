import { useEffect, useState } from 'react';

import { cap, Fold, Line, LIVE_RED, Section } from '@/components/me-parts';
import { useDeleteItem } from '@/components/delete-sheet';
import { useSession } from '@/lib/auth';
import { ago, fetchHome, type Home, type HomeLive, type HomeTournament } from '@/lib/me';
import { fetchTournament } from '@/lib/tournament';
import { activityLines } from '@/shared/tournament/activity';
import { resolve } from '@/shared/tournament/standings';

/**
 * "Yours" inside a tool, as Player auctions has (his ask, 15 Dec 2026: "Just like player auctions can we have your
 * tournaments, your scores, etc inside those tiles as well"). Read from the same GET /api/me/home the Me tab uses, so
 * signed-in only; nothing shows for a guest or while it loads, and a failed read just leaves it out.
 */
let shared: { uid: string; at: number; read: Promise<Home | null> } | null = null;
/** One read for every box on a screen (a tool screen asks twice: its list and whether to show its form). */
function readHome(uid: string): Promise<Home | null> {
  if (!shared || shared.uid !== uid || Date.now() - shared.at > 15_000) {
    shared = { uid, at: Date.now(), read: fetchHome().then((r) => (r.ok ? r.data : null)) };
  }
  return shared.read;
}

export function useHome(): Home | null {
  const session = useSession();
  const [home, setHome] = useState<Home | null>(null);
  const uid = session?.user.id ?? null;
  useEffect(() => {
    let live = true;
    if (!uid) return;
    void readHome(uid).then((d) => live && d && setHome(d));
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
  // Delete on the same first screen (the site owner, 16 Dec 2026), only on the ones you run; the server checks it is yours.
  const del = useDeleteItem();
  const run = (h?.tournaments ?? []).filter((t) => !del.gone.includes(t.code));
  const played = (h?.playedIn ?? []).filter((p) => !h?.tournaments.some((t) => t.code === p.code));
  if (!h || (!run.length && !played.length)) return del.sheet;
  return (
    <Section title="Your tournaments" right={String(run.length + played.length)}>
      {TOURNAMENT_GROUPS.map((g) => {
        const rows = run.filter((t) => tournamentGroup(t) === g.key);
        return (
          <Fold key={g.key} label={g.label} count={rows.length} open={g.open}>
            {rows.map((t) => (
              <TournamentRow key={t.code} t={t} onDelete={() => del.start('tournament', t.code)} />
            ))}
          </Fold>
        );
      })}
      {/* Tournaments played in (tagged in a match of it scored live), not run (the site owner, 16 Dec 2026: "Do both"). */}
      <Fold label="You played in" count={played.length} open={!h.tournaments.length}>
        {played.map((t) => (
          <TournamentRow key={t.code} t={t} />
        ))}
      </Fold>
      {del.sheet}
    </Section>
  );
}

/** What one tournament's own page says (GET /api/tournament/<code>): who started it and its newest change. */
type About = { by: string | null; latest: { text: string; at: number } | null };
function useAbout(code: string): About | null {
  const [about, setAbout] = useState<About | null>(null);
  useEffect(() => {
    let live = true;
    void fetchTournament(code).then((r) => {
      if (!live || !r.ok) return;
      try {
        const b = r.body;
        const host = b.host ?? null;
        const lines = activityLines({ tournament: b.tournament, res: resolve(b.tournament, b.live), host, log: b.activity?.log, total: b.activity?.total });
        const top = lines[0];
        setAbout({ by: host?.name ?? null, latest: top ? { text: top.text, at: top.at } : null });
      } catch {
        setAbout({ by: r.body.host?.name ?? null, latest: null });
      }
    });
    return () => {
      live = false;
    };
  }, [code]);
  return about;
}

/**
 * One of your tournaments (his ask, 15 Dec 2026: "write who created the tournament and its updates details"): who
 * created it, how far it has got, and its newest update with when. The page's own read fills in once it answers.
 */
export function TournamentRow({ t, onDelete }: { t: HomeTournament; onDelete?: () => void }) {
  const about = useAbout(t.code);
  const [now] = useState(() => Date.now());
  const played = `${t.played} of ${t.fixtures} ${t.fixtures === 1 ? 'match' : 'matches'} played`;
  const body = [[about?.by ? `Created by ${about.by}` : null, played].filter(Boolean).join(' · '), about?.latest ? `${about.latest.at ? `Updated ${ago(about.latest.at, now)}` : 'Latest'}: ${about.latest.text}` : null]
    .filter(Boolean)
    .join('\n');
  return <Line icon="trophy" title={t.name} body={body} bodyLines={4} tag={t.liveNow ? `${t.liveNow} live` : undefined} tagColor={t.liveNow ? LIVE_RED : undefined} href={`/tournament/${t.code}`} onDelete={onDelete} />;
}

/** A cricket match (the scorer) or another sport's (the scoreboards). */
const isCricket = (l: HomeLive) => l.tool === 'cricket' || (!l.sport && l.tool !== 'scoreboard') || l.sport === 'cricket';

/** Whether Your scores would show anything (matches scored or played in), for a tool's mine-first screen. */
export function useHasScores(kind: 'cricket' | 'boards'): boolean {
  const h = useHome();
  if (!h) return false;
  const pick = (l: HomeLive) => (kind === 'cricket' ? isCricket(l) : !isCricket(l));
  return h.live.some(pick) || h.tagged.some(pick);
}

/** Your scores, in the cricket scorer or the scoreboards: matches you score, live ones open, finished ones folded. */
export function YourScores({ kind }: { kind: 'cricket' | 'boards' }) {
  const h = useHome();
  const [now] = useState(() => Date.now());
  const del = useDeleteItem();
  if (!h) return del.sheet;
  const mine = h.live.filter((l) => (kind === 'cricket' ? isCricket(l) : !isCricket(l)) && !del.gone.includes(l.code));
  // Matches they were tagged in, scored by someone else (the site owner, 16 Dec 2026: show "scores the user has").
  const own = new Set(mine.map((l) => l.code));
  const played = h.tagged.filter((l) => !own.has(l.code) && (kind === 'cricket' ? isCricket(l) : !isCricket(l)));
  if (!mine.length && !played.length) return del.sheet;
  const row = (l: HomeLive, own = true) => (
    <Line
      key={l.code}
      icon={l.status === 'live' ? 'live' : 'chart'}
      title={l.title}
      body={`${l.sport ? `${cap(l.sport)} · ` : ''}${l.updatedAt ? `updated ${ago(l.updatedAt, now)}` : ''}`}
      tag={l.status === 'live' ? 'Live' : 'Done'}
      tagColor={l.status === 'live' ? LIVE_RED : undefined}
      href={`/live/${l.code}`}
      onDelete={own ? () => del.start('match', l.code) : undefined}
    />
  );
  const live = mine.filter((l) => l.status === 'live');
  const done = mine.filter((l) => l.status !== 'live');
  return (
    <Section title="Your scores" right={String(mine.length + played.length)}>
      <Fold label="Live now" count={live.length} open>
        {live.map((l) => row(l))}
      </Fold>
      <Fold label="Finished" count={done.length} open={!live.length && done.length <= 3}>
        {done.map((l) => row(l))}
      </Fold>
      <Fold label="You played in" count={played.length} open={!mine.length && played.length <= 3}>
        {played.map((l) => row(l, false))}
      </Fold>
      {del.sheet}
    </Section>
  );
}
