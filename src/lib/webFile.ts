/**
 * A file made by a tapturf.in page inside the app's web view, handed to the app (the site owner, 28 Dec 2026: "lets
 * try to make the videos in the app itself"). The page makes the Mini as it does in a browser (its film, its sound,
 * its own fixes for iPhones); when its Share or Save video is tapped, SHIM (put in the page before it loads) sends
 * the file to the app in pieces instead, and the app opens the phone's share sheet with it (Save Video, WhatsApp,
 * Instagram). Nothing is changed on the website. Pure but for SHIM, which runs in the page.
 *
 * Messages: {t: 'file-start', id, name, type, size, n}, n x {t: 'file-part', id, i, data (base64)}, {t: 'file-end', id}.
 */

/** Bytes a piece: a multiple of 3, so the pieces' base64 joins with no padding inside. */
export const PIECE = 3 * 65536;
/** The largest file taken: a Mini is a few MB; this stops anything runaway. */
export const MAX_BYTES = 120 * 1024 * 1024;

export const SHIM = `(function () {
  if (window.__tapturfFile || !window.ReactNativeWebView) return;
  window.__tapturfFile = true;
  var PIECE = ${PIECE};
  function post(o) { window.ReactNativeWebView.postMessage(JSON.stringify(o)); }
  function b64(bytes) {
    var s = '';
    for (var i = 0; i < bytes.length; i += 8192) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
    return btoa(s);
  }
  function send(file) {
    return file.arrayBuffer().then(function (buf) {
      var bytes = new Uint8Array(buf);
      var id = Math.random().toString(36).slice(2, 10);
      var n = Math.max(1, Math.ceil(bytes.length / PIECE));
      post({ t: 'file-start', id: id, name: String(file.name || 'tapturf.mp4'), type: String(file.type || ''), size: bytes.length, n: n });
      for (var i = 0; i < n; i++) post({ t: 'file-part', id: id, i: i, data: b64(bytes.subarray(i * PIECE, (i + 1) * PIECE)) });
      post({ t: 'file-end', id: id });
    });
  }
  var share0 = navigator.share ? navigator.share.bind(navigator) : null;
  var can0 = navigator.canShare ? navigator.canShare.bind(navigator) : null;
  navigator.canShare = function (d) { return !!(d && d.files && d.files.length === 1) || (can0 ? can0(d) : false); };
  navigator.share = function (d) {
    if (d && d.files && d.files.length === 1) return send(d.files[0]);
    return share0 ? share0(d) : Promise.reject(new Error('share'));
  };
  var click0 = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    if (this.download && /^blob:/.test(this.href)) {
      var name = this.download;
      fetch(this.href).then(function (r) { return r.blob(); }).then(function (b) { return send(new File([b], name, { type: b.type })); });
      return;
    }
    return click0.apply(this, arguments);
  };
})(); true;`;

export type FileMsg = { t: 'file-start'; id: string; name: string; type: string; size: number; n: number } | { t: 'file-part'; id: string; i: number; data: string } | { t: 'file-end'; id: string };

const ID = /^[a-z0-9]{1,16}$/;
const B64 = /^[A-Za-z0-9+/]*={0,2}$/;

/** One message from the page, checked; null for anything else (another kind, a bad shape). */
export function parseFileMsg(raw: string): FileMsg | null {
  let o: Record<string, unknown>;
  try {
    o = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return null;
  }
  if (!o || typeof o !== 'object' || typeof o.id !== 'string' || !ID.test(o.id)) return null;
  if (o.t === 'file-start') {
    const size = o.size;
    const n = o.n;
    if (typeof o.name !== 'string' || typeof o.type !== 'string' || typeof size !== 'number' || typeof n !== 'number') return null;
    if (!Number.isInteger(size) || size < 1 || size > MAX_BYTES || !Number.isInteger(n) || n !== Math.max(1, Math.ceil(size / PIECE))) return null;
    return { t: 'file-start', id: o.id, name: safeName(o.name), type: o.type.slice(0, 60), size, n };
  }
  if (o.t === 'file-part') {
    if (typeof o.i !== 'number' || !Number.isInteger(o.i) || o.i < 0 || typeof o.data !== 'string' || !B64.test(o.data)) return null;
    return { t: 'file-part', id: o.id, i: o.i, data: o.data };
  }
  if (o.t === 'file-end') return { t: 'file-end', id: o.id };
  return null;
}

/** A file name the phone can keep: letters, digits, dot, dash, underscore; an .mp4 when it has no ending. */
export function safeName(name: string): string {
  const s = name
    .replace(/[^A-Za-z0-9._-]+/g, '-')
    .replace(/^[-.]+/, '')
    .slice(0, 80);
  return s ? (/\.[a-z0-9]{2,4}$/i.test(s) ? s : `${s}.mp4`) : 'tapturf.mp4';
}

const B64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const LOOKUP = (() => {
  const t = new Uint8Array(128);
  for (let i = 0; i < B64_CHARS.length; i++) t[B64_CHARS.charCodeAt(i)] = i;
  return t;
})();

/** base64 to bytes, with no atob (the phone's engine has one, the tests' may not). */
export function b64Bytes(s: string): Uint8Array {
  const clean = s.replace(/=+$/, '');
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let o = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const a = LOOKUP[clean.charCodeAt(i)];
    const b = LOOKUP[clean.charCodeAt(i + 1)];
    const c = i + 2 < clean.length ? LOOKUP[clean.charCodeAt(i + 2)] : 0;
    const d = i + 3 < clean.length ? LOOKUP[clean.charCodeAt(i + 3)] : 0;
    const v = (a << 18) | (b << 12) | (c << 6) | d;
    out[o++] = (v >> 16) & 255;
    if (i + 2 < clean.length) out[o++] = (v >> 8) & 255;
    if (i + 3 < clean.length) out[o++] = v & 255;
  }
  return out;
}

export type Sink = { open(name: string): void; write(bytes: Uint8Array): void; close(): void; abort(): void };
export type Step = { at: 'none' } | { at: 'receiving'; part: number; of: number } | { at: 'done'; name: string; type: string; size: number } | { at: 'failed' };

/**
 * Puts a file's pieces together in order, writing each to the sink as it comes. One file at a time: a new start
 * drops one half done. A piece out of order, a wrong id or a size that does not add up fails it.
 */
export function collector(sink: Sink) {
  let cur: { id: string; name: string; type: string; size: number; n: number; next: number; got: number } | null = null;
  const fail = (): Step => {
    if (cur) sink.abort();
    cur = null;
    return { at: 'failed' };
  };
  return (m: FileMsg): Step => {
    if (m.t === 'file-start') {
      if (cur) sink.abort();
      cur = { id: m.id, name: m.name, type: m.type, size: m.size, n: m.n, next: 0, got: 0 };
      sink.open(m.name);
      return { at: 'receiving', part: 0, of: m.n };
    }
    if (!cur || m.id !== cur.id) return { at: 'none' };
    if (m.t === 'file-part') {
      if (m.i !== cur.next) return fail();
      const bytes = b64Bytes(m.data);
      cur.got += bytes.length;
      if (cur.got > cur.size) return fail();
      sink.write(bytes);
      cur.next++;
      return { at: 'receiving', part: cur.next, of: cur.n };
    }
    if (cur.next !== cur.n || cur.got !== cur.size) return fail();
    sink.close();
    const done: Step = { at: 'done', name: cur.name, type: cur.type, size: cur.size };
    cur = null;
    return done;
  };
}
