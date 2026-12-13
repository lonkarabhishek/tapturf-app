import * as Crypto from 'expo-crypto';

import { api } from '@/lib/api';
import { fetchProfile } from '@/lib/me';
import { readKey, writeKey } from '@/lib/store';
import { supabase } from '@/lib/supabase';

/**
 * Ask TapTurf, the website's AI (GET /api/ask on tapturf.in, the same call
 * the website's chat makes: components/ask/AskProvider.tsx). One JSON answer,
 * not streamed. Who is asking goes as uid (the TapTurf account's id) when
 * signed in, else aid, a random id kept on this phone (3 free answers a day
 * on the website's rules). Live scores and tournaments need a sign-in. The
 * page it is asked on goes as ctx: a turf, a live score or a tournament.
 * Nothing here is shown that the website's chat would not show; owner
 * names and numbers in the turf rows are never read.
 */

export type AskContext = { turf?: string; turfId?: string; city?: string | null; live?: string; tournament?: string };

export type AskTurf = { id: string; name: string; address: string; sports: string[]; rating: number | null; distanceKm: number | null };
export type AskGame = { id: string; title: string; sport: string; date: string; start: string | null; venue: string | null };

export type AskAnswer = {
  reply: string;
  followups: string[];
  intent: string;
  turfs: AskTurf[];
  games: AskGame[];
  /** A direct answer (a question about a turf), and its link. */
  answer: { text: string; link: { label: string; href: string } | null } | null;
  /** The free tool that fits. */
  tool: { name: string; tagline: string; href: string } | null;
  needsLocation: boolean;
  freeLeft: number | null;
  /** Sent back with the next question so follow-ups make sense. */
  memo: Record<string, unknown>;
  /** "Live: as of 7:41 pm" for a live score answer. */
  asOf: string | null;
};

export type AskResult = { ok: true; answer: AskAnswer } | { ok: false; why: 'sign_in' | 'sign_in_live' | 'limit' | 'bad' | 'down'; text: string };

/** One past turn, as the website sends it back: what was asked, what was said, and the answer's memo. */
export type AskTurn = { user: string; reply: string; filters: Record<string, unknown> };

const ANON_KEY = 'tapturf_ask_anon_v1';
let uidFor: { user: string; uid: string } | null = null;

async function who(): Promise<{ uid: string } | { aid: string }> {
  const { data } = await supabase().auth.getSession();
  const user = data.session?.user.id;
  if (user) {
    if (uidFor?.user === user) return { uid: uidFor.uid };
    const p = await fetchProfile();
    if (p.ok) {
      uidFor = { user, uid: p.data.id };
      return { uid: p.data.id };
    }
  }
  let aid = await readKey(ANON_KEY);
  if (!aid || !/^[0-9a-f-]{36}$/i.test(aid)) {
    aid = Crypto.randomUUID();
    await writeKey(ANON_KEY, aid);
  }
  return { aid };
}

const str = (x: unknown, max = 400) => (typeof x === 'string' ? x.slice(0, max) : '');
const arr = (x: unknown): unknown[] => (Array.isArray(x) ? x : []);
const obj = (x: unknown): Record<string, unknown> => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Record<string, unknown>) : {});
const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : null);

function readAnswer(b: unknown): AskAnswer | null {
  const o = obj(b);
  if (o.failed === true || typeof o.reply !== 'string') return null;
  const ans = o.answer ? obj(o.answer) : null;
  const link = ans?.link ? obj(ans.link) : null;
  const tool = o.tool ? obj(o.tool) : null;
  return {
    reply: str(o.reply, 2000),
    followups: arr(o.followups)
      .map((x) => str(x, 120))
      .filter(Boolean)
      .slice(0, 3),
    intent: str(o.intent, 20),
    turfs: arr(o.turfs)
      .map((t) => {
        const x = obj(t);
        // Only what a card shows: never owner_name, owner_phone or contact numbers.
        return {
          id: str(x.id, 60),
          name: str(x.name, 80),
          address: str(x.address, 160),
          sports: arr(x.sports)
            .map((s) => str(s, 30))
            .filter(Boolean),
          rating: num(x.rating),
          distanceKm: num(x.distanceKm),
        };
      })
      .filter((t) => t.id && t.name)
      .slice(0, 10),
    games: arr(o.games)
      .map((g) => {
        const x = obj(g);
        return { id: str(x.id, 60), title: str(x.title, 80), sport: str(x.sport, 30), date: str(x.date, 10), start: str(x.start_time, 8) || null, venue: str(x.venue_name, 80) || null };
      })
      .filter((g) => g.id)
      .slice(0, 10),
    answer:
      ans && typeof ans.answer === 'string' && ans.answer.trim() ? { text: str(ans.answer, 2000), link: link && typeof link.href === 'string' ? { label: str(link.label, 60), href: str(link.href, 300) } : null } : null,
    tool: tool && typeof tool.href === 'string' ? { name: str(tool.name, 60), tagline: str(tool.tagline, 160), href: str(tool.href, 200) } : null,
    needsLocation: o.needsLocation === true,
    freeLeft: num(o.freeLeft),
    memo: obj(o.memo),
    asOf: o.live ? str(obj(o.live).asOf, 20) || null : null,
  };
}

/** Ask one question. history: the past turns of this chat, newest last (the last 3 are sent). */
export async function askTapTurf(q: string, o: { ctx?: AskContext; history?: AskTurn[]; city?: string | null; at?: { lat: number; lng: number } | null } = {}): Promise<AskResult> {
  const question = q.replace(/\s+/g, ' ').trim().slice(0, 160);
  if (question.length < 2) return { ok: false, why: 'bad', text: 'Type a question first.' };
  const id = await who();
  const p = new URLSearchParams({ q: question, ...id });
  const city = o.city ?? o.ctx?.city ?? null;
  if (city) p.set('city', city);
  if (o.at) {
    p.set('lat', o.at.lat.toFixed(4));
    p.set('lng', o.at.lng.toFixed(4));
  }
  if (o.history?.length) p.set('h', JSON.stringify(o.history.slice(-3).map((t) => ({ user: t.user.slice(0, 160), reply: t.reply.slice(0, 200), filters: t.filters }))));
  if (o.ctx)
    p.set(
      'ctx',
      JSON.stringify({
        turf: o.ctx.turf ?? null,
        turfId: o.ctx.turfId ?? null,
        city: o.ctx.city ?? null,
        blog: null,
        ...(o.ctx.live ? { live: o.ctx.live } : {}),
        ...(o.ctx.tournament ? { tournament: o.ctx.tournament } : {}),
      }),
    );
  // The website's chat waits 25 s for an answer.
  const r = await api<unknown>(`/api/ask?${p.toString()}`, { timeoutMs: 25_000 });
  if (r.ok) {
    const a = readAnswer(r.body);
    return a ? { ok: true, answer: a } : { ok: false, why: 'down', text: 'TapTurf could not answer that just now. Try again.' };
  }
  // A 401 on a live score or tournament means sign in to ask about it; elsewhere, the day's free answers are used up.
  if (r.status === 401)
    return o.ctx?.live || o.ctx?.tournament ? { ok: false, why: 'sign_in_live', text: 'Sign in to ask about this.' } : { ok: false, why: 'sign_in', text: "That's today's free answers. Sign in to keep asking." };
  if (r.status === 429) return { ok: false, why: 'limit', text: 'Too many questions from this network. Try again in a few minutes.' };
  if (r.status === 400) return { ok: false, why: 'bad', text: 'Ask it another way.' };
  return { ok: false, why: 'down', text: 'TapTurf could not answer that just now. Try again.' };
}

/** The first questions to offer (the website's chips): for a page, or the city's set from GET /api/ask/chips. */
export async function askChips(ctx: AskContext | undefined, city: string | null): Promise<string[]> {
  if (ctx?.live) return ["What's the score?", "Who's batting?", "Who's bowling?", "What's the run rate?"];
  if (ctx?.tournament) return ["Who's leading the table?", "Who's the top scorer?", 'Most wickets?', "When's the next match?"];
  if (ctx?.turfId || ctx?.turf) return ['What do players say about it?', 'Is there parking?', 'What are the prices?', 'Which sports can I play here?'];
  const r = await api<{ chips?: unknown }>(`/api/ask/chips${city ? `?city=${encodeURIComponent(city)}` : ''}`);
  const chips = r.ok
    ? arr(obj(r.body).chips)
        .map((x) => str(x, 80))
        .filter(Boolean)
    : [];
  return chips.length ? chips.slice(0, 6) : ['Box cricket near me tonight', 'Cheapest football turf near me', 'Open games this weekend'];
}
