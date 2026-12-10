import { fetchTournament } from '@/lib/tournament';
import { awardName, END_AWARDS } from '@/shared/tournament/awards';

/**
 * Tournament awards for Home: the winners organisers have named (Player of
 * the series, Best batter, their own awards) and each match's player of the
 * match, read from each tournament's own page data. TapTurf keeps winners
 * as typed names, not accounts, so "you" means the name matches your
 * profile name exactly (case aside); a different spelling is not counted.
 */

export type AwardItem = { key: string; code: string; tournament: string; award: string; winner: string; team: string | null; you: boolean };

const same = (a: string, b: string | null) => !!b && a.trim().toLowerCase() === b.trim().toLowerCase();

export async function loadAwards(list: readonly { code: string; name: string }[], myName: string | null): Promise<{ items: AwardItem[]; potm: number }> {
  const reads = await Promise.all(list.slice(0, 8).map((t) => fetchTournament(t.code)));
  const items: AwardItem[] = [];
  let potm = 0;
  for (const r of reads) {
    if (!r.ok) continue;
    const t = r.body.tournament;
    const a = t.settings.awards;
    const teamName = (id: number | null) => (id == null ? null : (t.teams.find((x) => x.id === id)?.name ?? null));
    for (const k of END_AWARDS) {
      const w = a?.won?.[k];
      if (!w?.name || !a?.has.includes(k)) continue;
      items.push({ key: `${t.code}:${k}`, code: t.code, tournament: t.name, award: awardName(a, k, t.settings.format), winner: w.name, team: teamName(w.team), you: same(w.name, myName) });
    }
    (a?.more ?? []).forEach((m, i) => {
      if (!m.won?.name) return;
      items.push({ key: `${t.code}:more${i}`, code: t.code, tournament: t.name, award: m.name, winner: m.won.name, team: teamName(m.won.team), you: same(m.won.name, myName) });
    });
    for (const f of t.fixtures) {
      const name = f.result?.potm;
      if (!name || !same(name, myName)) continue;
      potm += 1;
      items.push({ key: `${t.code}:potm:${f.id}`, code: t.code, tournament: t.name, award: 'Player of the match', winner: name, team: null, you: true });
    }
  }
  // Yours first.
  items.sort((x, y) => Number(y.you) - Number(x.you));
  return { items, potm };
}
