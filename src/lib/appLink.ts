/**
 * tapturf.in links that open the app (universal links on iPhone, App Links on Android; app.json
 * associatedDomains and android.intentFilters, the website's /.well-known files). Expo Router opens most of
 * them by their path as it is: /turf/<slug>, /game/<words>-<code>, /u/<username>, /live/<code>,
 * /tournament/<code>, /auction/<code> and its register and manage pages each have a screen of the same name.
 *
 * Three website pages have no screen of that name. The iPhone file on the website leaves them in the browser;
 * Android cannot leave one page out of a path it claims, so they are turned into the nearest screen here:
 *   /game/create             -> /game/new (the app's own Host a game)
 *   /auction/<code>/screen   -> /auction/<code> (the big screen is for a TV; the phone gets the auction)
 *   /auction/<code>/bid#t=x  -> /auction/<code>/bid?t=x (the owner's room reads its token from the query)
 * Anything else, and any link that is not tapturf.in, goes on unchanged. Pure.
 */

const URL_RE = /^https?:\/\/([^/?#]+)([^?#]*)(\?[^#]*)?(#.*)?$/i;
const OUR_HOST = /^(www\.)?tapturf\.in$/i;

/** The path, query and fragment of a tapturf.in link or of a bare path; null for anything else. */
export function splitLink(raw: string): { path: string; query: string; hash: string } | null {
  const m = URL_RE.exec(raw);
  if (m) return OUR_HOST.test(m[1]) ? { path: m[2] || '/', query: m[3] ?? '', hash: m[4] ?? '' } : null;
  if (!raw.startsWith('/')) return null;
  const h = raw.indexOf('#');
  const beforeHash = h >= 0 ? raw.slice(0, h) : raw;
  const q = beforeHash.indexOf('?');
  return { path: q >= 0 ? beforeHash.slice(0, q) : beforeHash, query: q >= 0 ? beforeHash.slice(q) : '', hash: h >= 0 ? raw.slice(h) : '' };
}

/** The app path a link should open, or the link unchanged. */
export function appPathFor(raw: string): string {
  const s = splitLink(raw);
  if (!s) return raw;
  const path = s.path.replace(/\/+$/, '') || '/';
  if (path === '/game/create') return '/game/new';
  const screen = /^\/auction\/([a-z0-9]+)\/screen$/i.exec(path);
  if (screen) return `/auction/${screen[1]}`;
  const bid = /^\/auction\/([a-z0-9]+)\/bid$/i.exec(path);
  if (bid) {
    const token = /(?:^#|[#&])t=([^&]+)/.exec(s.hash)?.[1] ?? /(?:^\?|&)t=([^&]+)/.exec(s.query)?.[1];
    return token ? `/auction/${bid[1]}/bid?t=${token}` : `/auction/${bid[1]}`;
  }
  return raw;
}
