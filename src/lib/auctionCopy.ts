import { act } from '@/lib/auctionApi';
import { emptyForm, type Form } from '@/shared/auction/draft';
import type { Auction, PlayerInput } from '@/shared/auction/types';

/**
 * "Start another with these players" (the site owner, 15 Dec 2026: "an option to use same auction players to start
 * another one, so that everything is prefilled and the user can just do few changes"). The create form filled from an
 * auction: its name with " 2", every setting, the teams with their colours and owner names, but not the day (a new
 * auction is a new day). After it is made, its players are added through the desk's own players_add, all unsold: no
 * sale, price, pre-selection or photo comes across, and the first auction is not touched.
 */
export function formFromAuction(a: Auction): Form {
  const s = a.settings;
  const base = emptyForm();
  const next = /\s(\d+)$/.exec(a.name);
  const name = (next ? a.name.replace(/\s\d+$/, ` ${Number(next[1]) + 1}`) : `${a.name} 2`).slice(0, 80);
  return {
    ...base,
    name,
    teams: a.teams.map((t) => ({ name: t.name, color: t.color, owner: t.owner ?? '' })),
    purse: String(s.purse),
    unit: s.unit,
    minSquad: s.minSquad,
    maxSquad: s.maxSquad,
    basePrice: String(s.basePrice),
    mode: s.mode,
    steps: s.steps.map((x) => ({ upTo: x.upTo === null ? '' : String(x.upTo), by: String(x.by) })),
    timer: String(s.timer),
    bidTimer: String(s.bidTimer),
    autoSell: s.autoSell,
    autoNext: s.autoNext,
    registration: s.registration,
    tournament: null,
  };
}

/** The players to bring across: everyone in the first auction's list, as they were entered. */
export function playersFrom(a: Auction): PlayerInput[] {
  return a.players.map((p) => ({ name: p.name, role: p.role, set: p.set, base: p.base === a.settings.basePrice ? null : p.base, stats: p.stats, username: null }));
}

const CHUNK = 100;

/** Adds the players to the new auction, 100 at a time. Answers how many went in. */
export async function addPlayers(code: string, secret: string, players: PlayerInput[]): Promise<{ added: number; error: string | null }> {
  let added = 0;
  for (let i = 0; i < players.length; i += CHUNK) {
    const part = players.slice(i, i + CHUNK);
    const r = await act(code, secret, { op: 'players_add', players: part });
    if (!r.ok) return { added, error: r.error };
    added += part.length;
  }
  return { added, error: null };
}
