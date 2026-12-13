/**
 * The website's Ask answer, read whole for the app's chat (components/ask/
 * AskProvider.tsx AskResponse on the website): the reply and every picture
 * the website draws under it (turf cards with photos, prices and free
 * hours, headed rows, a price chart, a comparison, a small map, a game
 * draft, tournament tiles, bars and tables, an owner's steps). Anything
 * missing or misshapen is left out. Never reads owner names or numbers.
 */

export type AskTurf = {
  id: string;
  slug: string | null;
  name: string;
  address: string;
  area: string | null;
  sports: string[];
  rating: number | null;
  reviews: number;
  distanceKm: number | null;
  image: string | null;
  /** "from ₹1,200/hr", or the answer's own card price for the sport asked; null when none is listed. */
  price: string | null;
  /** "Free today: 6 PM, 7 PM" when the owner marked free hours. */
  free: string | null;
};
export type AskGame = { id: string; title: string; sport: string; date: string; start: string | null; venue: string | null };
export type AskPrices = { title: string; note: string; bars: { id: string; value: number; display: string }[] };
export type AskCompareVenue = { id: string; price: string | null; google: string | null; players: string | null; hours: string | null; km: number | null; sports: string[]; facilities: string[]; claimed: boolean };
export type AskMap = { pins: { id: string; n: number; x: number; y: number }[]; me: { x: number; y: number } | null; areas: { name: string; x: number; y: number }[]; scale: { km: number; w: number } };
export type AskHost = { lines: { label: string; value: string }[]; turf: { id: string; name: string } | null };
export type AskView = { title: string; kind: 'tiles' | 'bars' | 'table'; columns: { label: string; num: boolean }[]; rows: string[][]; bars: number[] | null; more: number; note: string | null };
export type AskOwner = { steps: string[]; notes: string[]; links: { label: string; href: string; primary: boolean }[] };

export type AskAnswer = {
  reply: string;
  followups: string[];
  intent: string;
  turfs: AskTurf[];
  rows: { label: string; place: string | null; count: number }[];
  games: AskGame[];
  answer: { text: string; link: { label: string; href: string } | null } | null;
  tool: { name: string; tagline: string; href: string } | null;
  prices: AskPrices | null;
  compare: AskCompareVenue[] | null;
  verdict: string | null;
  map: AskMap | null;
  host: AskHost | null;
  views: AskView[];
  owner: AskOwner | null;
  needsLocation: boolean;
  freeLeft: number | null;
  memo: Record<string, unknown>;
  /** How many matched (find_turf, find_game), what was widened to get there, and venues named that we don't list. */
  total: number | null;
  relaxed: string[];
  missing: string[];
  asOf: string | null;
};

const str = (x: unknown, max = 400) => (typeof x === 'string' ? x.slice(0, max) : '');
const arr = (x: unknown): unknown[] => (Array.isArray(x) ? x : []);
const obj = (x: unknown): Record<string, unknown> => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Record<string, unknown>) : {});
const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : null);
const strs = (x: unknown, max = 60) =>
  arr(x)
    .map((v) => str(v, max))
    .filter(Boolean);

const rupees = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;
const PRICE_KEYS = ['morning_price', 'afternoon_price', 'evening_price', 'weekend_morning_price', 'weekend_afternoon_price', 'weekend_evening_price'];
function priceOf(x: Record<string, unknown>, cardPrices: Record<string, unknown> | null, id: string): string | null {
  if (cardPrices && id in cardPrices) {
    const g = obj(cardPrices[id]);
    return typeof g.label === 'string' ? g.label : null;
  }
  const ps = PRICE_KEYS.map((k) => num(x[k])).filter((v): v is number => v !== null && v > 0);
  return ps.length ? `from ${rupees(Math.min(...ps))}/hr` : null;
}

const IST = 330 * 60_000;
const istDay = (ms: number) => new Date(ms + IST).toISOString().slice(0, 10);
const keyMs = (k: string) => Date.parse(`${k}:00+05:30`);
const keyLabel = (k: string) => {
  const h = Number(k.slice(11, 13));
  const m = k.slice(14, 16);
  return `${h % 12 || 12}${m === '00' ? '' : `:${m}`} ${h >= 12 ? 'PM' : 'AM'}`;
};
/** The website's freeLine, simply: the owner's marked hours still to come, on the first day that has some. */
function freeOf(card: unknown, now: number): string | null {
  for (const d of arr(obj(card).days)) {
    const keys = arr(obj(d).keys)
      .filter((k): k is string => typeof k === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(k))
      .filter((k) => keyMs(k) > now);
    if (!keys.length) continue;
    const day = istDay(keyMs(keys[0]));
    const word = day === istDay(now) ? 'today' : day === istDay(now + 86_400_000) ? 'tomorrow' : day;
    return `Free ${word}: ${keys.slice(0, 4).map(keyLabel).join(', ')}${keys.length > 4 ? ` +${keys.length - 4}` : ''}`;
  }
  return null;
}

function readVisuals(v: unknown) {
  const o = obj(v);
  const show = strs(o.show, 20);
  const pick = (k: string) => (show.includes(k) && o[k] ? obj(o[k]) : null);
  const p = pick('prices');
  const c = pick('compare');
  const m = pick('map');
  const h = pick('host');
  const prices: AskPrices | null =
    p && arr(p.bars).length
      ? {
          title: str(p.title, 100),
          note: str(p.note, 120),
          bars: arr(p.bars)
            .map((b) => ({ id: str(obj(b).id, 60), value: num(obj(b).value) ?? 0, display: str(obj(b).display, 30) }))
            .filter((b) => b.id),
        }
      : null;
  const compare: AskCompareVenue[] | null =
    c && arr(c.venues).length >= 2
      ? arr(c.venues).map((x) => {
          const e = obj(x);
          const g = e.google ? obj(e.google) : null;
          const pl = e.players ? obj(e.players) : null;
          return {
            id: str(e.id, 60),
            price: e.price ? str(obj(e.price).label, 40) || null : null,
            google: g ? `★ ${str(g.rating, 6)}${g.reviews ? ` (${str(g.reviews, 10)})` : ''} on Google` : null,
            players: pl ? `★ ${str(pl.average, 6)} from ${num(pl.count) ?? 0} players` : null,
            hours: str(e.hours, 60) || null,
            km: num(e.km),
            sports: strs(e.sports, 30).slice(0, 4),
            facilities: strs(e.facilities, 30).slice(0, 5),
            claimed: e.claimed === true,
          };
        })
      : null;
  const map: AskMap | null =
    m && arr(m.pins).length >= 2
      ? {
          pins: arr(m.pins).map((x) => ({ id: str(obj(x).id, 60), n: num(obj(x).n) ?? 0, x: num(obj(x).x) ?? 0, y: num(obj(x).y) ?? 0 })),
          me: m.me ? { x: num(obj(m.me).x) ?? 0, y: num(obj(m.me).y) ?? 0 } : null,
          areas: arr(m.areas).map((x) => ({ name: str(obj(x).name, 40), x: num(obj(x).x) ?? 0, y: num(obj(x).y) ?? 0 })),
          scale: { km: num(obj(m.scale).km) ?? 1, w: num(obj(m.scale).w) ?? 0.2 },
        }
      : null;
  const host: AskHost | null = h
    ? { lines: arr(h.lines).map((x) => ({ label: str(obj(x).label, 20), value: str(obj(x).value, 60) })), turf: h.turf ? { id: str(obj(h.turf).id, 60), name: str(obj(h.turf).name, 80) } : null }
    : null;
  return { prices, compare, map, host };
}

function readView(v: unknown): AskView | null {
  const x = obj(v);
  const kind = x.kind === 'tiles' || x.kind === 'bars' || x.kind === 'table' ? x.kind : null;
  if (!kind) return null;
  return {
    title: str(x.title, 80),
    kind,
    columns: arr(x.columns).map((c) => ({ label: str(obj(c).label, 30), num: obj(c).num === true })),
    rows: arr(x.rows)
      .slice(0, 30)
      .map((r) => arr(r).map((c) => str(c, 60))),
    bars: Array.isArray(x.bars) ? x.bars.map((n) => num(n) ?? 0) : null,
    more: num(x.more) ?? 0,
    note: str(x.note, 160) || null,
  };
}

export function readAnswer(b: unknown, now: number = Date.now()): AskAnswer | null {
  const o = obj(b);
  if (o.failed === true || typeof o.reply !== 'string') return null;
  const ans = o.answer ? obj(o.answer) : null;
  const link = ans?.link ? obj(ans.link) : null;
  const tool = o.tool ? obj(o.tool) : null;
  const cardPrices = o.cardPrices ? obj(o.cardPrices) : null;
  const freeSlots = o.freeSlots ? obj(o.freeSlots) : null;
  const owner = o.owner ? obj(o.owner) : null;
  const compareModel = o.compare ? obj(o.compare) : null;
  return {
    reply: str(o.reply, 2000),
    followups: strs(o.followups, 120).slice(0, 3),
    intent: str(o.intent, 20),
    turfs: arr(o.turfs)
      .map((t) => {
        const x = obj(t);
        const id = str(x.id, 60);
        const images = [str(x.cover_image, 500), ...strs(x.images, 500)].filter((u) => u.startsWith('https://'));
        return {
          id,
          slug: str(x.slug, 120) || null,
          name: str(x.name, 80),
          address: str(x.address, 160),
          area: str(x.area, 60) || null,
          sports: strs(x.sports, 30),
          rating: num(x.rating),
          reviews: num(x.total_reviews) ?? 0,
          distanceKm: num(x.distanceKm),
          image: images[0] ?? null,
          price: priceOf(x, cardPrices, id),
          free: freeSlots && id in freeSlots ? freeOf(freeSlots[id], now) : null,
        };
      })
      .filter((t) => t.id && t.name)
      .slice(0, 12),
    rows: arr(o.rows)
      .map((r) => ({ label: str(obj(r).label, 60), place: str(obj(r).place, 60) || null, count: num(obj(r).count) ?? 0 }))
      .filter((r) => r.label && r.count > 0),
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
    ...readVisuals(o.visuals),
    verdict: compareModel ? str(compareModel.verdict, 600) || null : null,
    views: arr(o.views)
      .slice(0, 4)
      .map(readView)
      .filter((v): v is AskView => !!v),
    owner: owner
      ? {
          steps: strs(owner.steps, 300),
          notes: strs(owner.notes, 300),
          links: arr(owner.links)
            .map((l) => ({ label: str(obj(l).label, 60), href: str(obj(l).href, 300), primary: obj(l).primary === true }))
            .filter((l) => l.href),
        }
      : null,
    needsLocation: o.needsLocation === true,
    freeLeft: num(o.freeLeft),
    memo: obj(o.memo),
    total: num(o.total),
    relaxed: strs(o.relaxed, 40).slice(0, 4),
    missing: strs(o.missing, 80).slice(0, 3),
    asOf: o.live ? str(obj(o.live).asOf, 20) || null : null,
  };
}
