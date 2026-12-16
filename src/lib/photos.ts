import * as Crypto from 'expo-crypto';
import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { Platform } from 'react-native';

import { ownerRpc } from '@/lib/owner';
import { supabase } from '@/lib/supabase';
import { PHOTO, fitWithin, type FileProblem } from '@/shared/my/photoMath';
import { toPhotoList, type AddResult, type CoverResult, type FinishResult, type OwnerPhotoList, type RemoveResult, type StartResult } from '@/shared/my/photoTypes';

/**
 * Owner photos in the app: the website's lib/my/photos.ts (at 0423709) with the phone's own image tools in place of
 * a canvas. Each photo is shrunk here (1600 on the long side plus a 640 card, re-encoded so the location details are
 * left behind), uploaded to the public turf-photos bucket under a path the database issued for this sign-in, and
 * handed to owner_photo_finish. The database decides everything: who may add (owner_photo_start checks the sign-in
 * manages the turf), where a file may go (storage only takes a file at an open ticket's path), and whether the files
 * are the ones promised (finish checks owner, type and size). TapTurf's check then puts each photo on the page or
 * keeps it off; its minute job does that for photos the app hands over, so the app does not call the website's
 * /api/my/photos/check (it takes website sign-ins only).
 *
 * Always JPEG: every phone can write it; the database takes 'jpg' as well as 'webp'.
 */

const BUCKET = 'turf-photos';
const TYPE = 'image/jpeg';

export type Picked = { uri: string; name: string; width: number; height: number; size?: number | null };

export class PhotoError extends Error {
  constructor(readonly reason: FileProblem) {
    super(reason);
  }
}

async function readBytes(uri: string): Promise<ArrayBuffer> {
  if (Platform.OS === 'web') return (await fetch(uri)).arrayBuffer();
  return new File(uri).arrayBuffer();
}

type Encoded = { uri: string; bytes: ArrayBuffer };

async function encode(uri: string, width: number, compress: number): Promise<Encoded> {
  const ref = await ImageManipulator.manipulate(uri).resize({ width }).renderAsync();
  const out = await ref.saveAsync({ compress, format: SaveFormat.JPEG });
  return { uri: out.uri, bytes: await readBytes(out.uri) };
}

export type Compressed = { full: ArrayBuffer; card: ArrayBuffer; cardUri: string };

/** The full photo and its card. The picker's size is the photo upright. */
export async function compressPhoto(p: Picked): Promise<Compressed> {
  if (!p.width || !p.height) throw new PhotoError('unreadable');
  if (Math.min(p.width, p.height) < PHOTO.minSide) throw new PhotoError('too_small');
  if (p.size && p.size > PHOTO.maxRawBytes) throw new PhotoError('too_big');
  try {
    const f = fitWithin(p.width, p.height, PHOTO.full);
    const full = await encode(p.uri, f.w, PHOTO.qJpg);
    const c = fitWithin(f.w, f.h, PHOTO.card);
    let card = await encode(full.uri, c.w, PHOTO.qJpgCard);
    if (card.bytes.byteLength >= full.bytes.byteLength) card = await encode(full.uri, c.w, PHOTO.qRetryCard);
    if (card.bytes.byteLength >= full.bytes.byteLength) throw new PhotoError('unreadable');
    return { full: full.bytes, card: card.bytes, cardUri: card.uri };
  } catch (e) {
    throw e instanceof PhotoError ? e : new PhotoError('unreadable');
  }
}

/** The start of a SHA-256 of the original file (the same photo twice), or ''. */
export async function hashPhoto(uri: string): Promise<string> {
  try {
    const d = await Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, await readBytes(uri));
    return Array.from(new Uint8Array(d).slice(0, 16), (b) => b.toString(16).padStart(2, '0')).join('');
  } catch {
    return '';
  }
}

type Put = 'ok' | 'expired' | 'failed';

async function put(path: string, body: ArrayBuffer): Promise<Put> {
  try {
    const { error } = await supabase().storage.from(BUCKET).upload(path, body, { contentType: TYPE, cacheControl: '31536000', upsert: false });
    if (!error) return 'ok';
    const e = error as { status?: number; statusCode?: string; message?: string };
    const code = String(e.statusCode ?? e.status ?? '');
    const msg = e.message ?? '';
    if (code === '409' || /already exists|duplicate/i.test(msg)) return 'failed';
    if (code === '403' || code === '401' || /row-level security|unauthori[sz]ed/i.test(msg)) return 'expired';
    return 'failed';
  } catch {
    return 'failed';
  }
}

export type FileState = 'preparing' | 'uploading' | 'done' | 'duplicate' | 'failed';
export type AddStep = { index: number; state: FileState; preview?: string; reason?: string };

type Prepared = { index: number; full: ArrayBuffer; card: ArrayBuffer; hash: string };

async function finishOne(turfId: string, id: string, sizes: [number, number]): Promise<'ok' | string> {
  try {
    const f = await ownerRpc<FinishResult>('owner_photo_finish', { p_turf_id: turfId, p_ids: [id], p_sizes: sizes });
    if (!f || 'error' in f) return f?.error ?? 'network';
    return Array.isArray(f.checking) && f.checking.includes(id) ? 'ok' : 'network';
  } catch {
    return 'network';
  }
}

/**
 * Add photos: shrink each one at a time (phones run out of memory on several big photos at once), ask for tickets,
 * upload the full photo and its card side by side, and hand each to the check. A ticket that ran out (401/403 on
 * upload) is asked for once more, as on the website.
 */
export async function addOwnerPhotos(turfId: string, files: Picked[], onStep: (s: AddStep) => void = () => {}): Promise<AddResult> {
  const out: AddResult = { added: 0, live: 0, held: 0, waiting: 0, duplicates: 0, failed: [] };
  if (files.length === 0) return out;
  if (files.length > PHOTO.maxBatch) return { ...out, error: 'batch' };
  const fail = (index: number, reason: string) => {
    out.failed.push({ name: files[index]?.name ?? '', reason });
    onStep({ index, state: 'failed', reason });
  };

  const ready: Prepared[] = [];
  for (let i = 0; i < files.length; i++) {
    onStep({ index: i, state: 'preparing' });
    try {
      const c = await compressPhoto(files[i]);
      ready.push({ index: i, full: c.full, card: c.card, hash: await hashPhoto(files[i].uri) });
      onStep({ index: i, state: 'preparing', preview: c.cardUri });
    } catch (e) {
      fail(i, e instanceof PhotoError ? e.reason : 'unreadable');
    }
  }
  if (ready.length === 0) return out;

  let todo = ready;
  for (let round = 0; round < 2 && todo.length > 0; round++) {
    let start: StartResult;
    try {
      start = await ownerRpc<StartResult>('owner_photo_start', { p_turf_id: turfId, p_count: todo.length, p_ext: 'jpg', p_hashes: todo.map((p) => p.hash) });
    } catch {
      start = { error: 'network' };
    }
    if (!start || 'error' in start) {
      const error = start?.error ?? 'network';
      for (const p of todo) fail(p.index, error);
      if (out.added === 0) {
        out.error = error;
        const left = start && 'left' in start ? start.left : undefined;
        if (typeof left === 'number') out.left = left;
      }
      break;
    }
    const items = Array.isArray(start.items) ? start.items : [];
    const retry: Prepared[] = [];
    for (let i = 0; i < todo.length; i++) {
      const p = todo[i];
      const item = items[i];
      if (!item) {
        fail(p.index, 'network');
        continue;
      }
      if ('duplicate' in item) {
        out.duplicates++;
        onStep({ index: p.index, state: 'duplicate', reason: 'duplicate' });
        continue;
      }
      onStep({ index: p.index, state: 'uploading' });
      const [a, b] = await Promise.all([put(item.path, p.full), put(item.card_path, p.card)]);
      if (a === 'ok' && b === 'ok') {
        const f = await finishOne(turfId, item.id, [p.full.byteLength, p.card.byteLength]);
        if (f === 'ok') {
          out.added++;
          out.waiting++;
          onStep({ index: p.index, state: 'done' });
        } else fail(p.index, f);
      } else if ((a === 'expired' || b === 'expired') && round === 0) {
        retry.push(p);
      } else {
        fail(p.index, 'network');
      }
    }
    todo = retry;
  }
  return out;
}

/** What the Photos screen shows. */
/** How many of the caller's own photos here, added before the photo terms (16 Dec 2026), wait for their confirmation (the website's 20270122). null: unknown. */
export async function loadPhotoRights(turfId: string): Promise<number | null> {
  try {
    const r = await ownerRpc<{ waiting?: unknown }>('owner_photo_rights', { p_turf_id: turfId });
    return typeof r?.waiting === 'number' ? r.waiting : null;
  } catch {
    return null;
  }
}

/** Confirm the caller's own waiting photos here: they took them or may share them (terms, For venue owners). */
export async function confirmPhotoRights(turfId: string): Promise<boolean> {
  try {
    const r = await ownerRpc<{ ok?: unknown }>('owner_photo_rights_confirm', { p_turf_id: turfId });
    return r?.ok === true;
  } catch {
    return false;
  }
}

export async function loadOwnerPhotos(turfId: string): Promise<OwnerPhotoList | { error: string }> {
  try {
    return toPhotoList(await ownerRpc<unknown>('owner_photos', { p_turf_id: turfId }));
  } catch {
    return { error: 'network' };
  }
}

/** Take a photo the owner added off the page, then remove its files (best effort: the minute job removes anything left). */
export async function removeOwnerPhoto(turfId: string, id: string): Promise<{ ok: true } | { error: string }> {
  let r: RemoveResult;
  try {
    r = await ownerRpc<RemoveResult>('owner_photo_remove', { p_turf_id: turfId, p_id: id });
  } catch {
    return { error: 'network' };
  }
  if (!r || 'error' in r) return { error: r?.error ?? 'network' };
  try {
    if (Array.isArray(r.paths) && r.paths.length) await supabase().storage.from(BUCKET).remove(r.paths);
  } catch {
    /* see above */
  }
  return { ok: true };
}

/** Make a photo the cover: first on cards and in the gallery. url as stored in turfs.images. */
export async function makeCover(turfId: string, url: string): Promise<CoverResult> {
  try {
    const r = await ownerRpc<CoverResult>('owner_photo_cover', { p_turf_id: turfId, p_url: url });
    return r && !('error' in r) ? { ok: true } : { error: r?.error ?? 'network' };
  } catch {
    return { error: 'network' };
  }
}
