// Parts of the website repo lonkarabhishek/turfer, tapturf-next/lib/my/photoMath.ts at 0423709 (the limits, sizes and
// words; not the photo grid, which reads links with the website's lib/utils/images.ts). Keep in step with it.
import type { OwnerPhotoList } from "./photoTypes";

const CONTACT_EMAIL = "info@tapturf.in"; // the website's lib/contact.ts

export const PHOTO = {
  /** Per batch; owner_photo_start refuses more. */
  maxBatch: 10,
  /** Live owner photos per turf. */
  maxLive: 20,
  /** We don't open a file bigger than this. */
  maxRawBytes: 30 * 1024 * 1024,
  /** Shortest side, in pixels, of a photo worth showing. */
  minSide: 600,
  /** Long side of the full photo and of its card. */
  full: 1600,
  card: 640,
  /** Encoder quality: WebP, and JPEG where the browser can't make WebP (older Safari). */
  qFull: 0.8,
  qCard: 0.78,
  qJpg: 0.82,
  qJpgCard: 0.74,
  /** A card that came out no smaller than its photo (a photo already card-sized) is made again at this. */
  qRetryCard: 0.6,
} as const;


/** w x h scaled to fit max on its long side; never enlarged. */
export function fitWithin(w: number, h: number, max: number): { w: number; h: number } {
  const s = Math.min(1, max / Math.max(w, h));
  return { w: Math.max(1, Math.round(w * s)), h: Math.max(1, Math.round(h * s)) };
}


export type FileProblem = "not_photo" | "too_big" | "too_small" | "unreadable";


/** A file name for a message: no folder, no extension, not too long. */
export function photoLabel(name: string | undefined, keepExt = false): string {
  let n = (name ?? "").split(/[\\/]/).pop()?.trim() || "This file";
  if (!keepExt) n = n.replace(/\.[a-z0-9]{2,5}$/i, "") || n;
  return n.length > 40 ? `${n.slice(0, 37)}…` : n;
}


/** What to tell the owner for an RPC error or a FileProblem. */
export function ownerPhotoMessage(err: string, name?: string, left?: number): string {
  switch (err) {
    case "batch":
      return `Pick up to ${PHOTO.maxBatch} photos at a time.`;
    case "too_big":
      return `“${photoLabel(name)}” is too big to open (over 30 MB). Try another photo.`;
    case "too_small":
      return `“${photoLabel(name)}” is too small to look good. Pick the original from your camera, not a forwarded copy.`;
    case "unreadable":
      return `We couldn’t open “${photoLabel(name)}”. If it’s an HEIC photo, share it as JPG from your gallery and try again.`;
    case "not_photo":
      return `“${photoLabel(name, true)}” isn’t a photo.`;
    case "duplicate":
      return "You’ve already added this photo.";
    case "too_many":
      return left && left > 0
        ? `You can add ${left} more ${left === 1 ? "photo" : "photos"} (${PHOTO.maxLive} at most). Pick fewer and try again.`
        : `You’ve added ${PHOTO.maxLive} photos, the most for now. Remove one to add another.`;
    case "daily_limit":
      return left && left > 0
        ? `You can add ${left} more ${left === 1 ? "photo" : "photos"} today. Pick fewer, or try again tomorrow.`
        : "You’ve added a lot of photos today. Try again tomorrow.";
    case "forbidden":
      return "Sign in again to change photos.";
    case "paused":
      return `Photo uploads are paused for a bit. Email them to ${CONTACT_EMAIL}.`;
    case "hidden":
      return "That photo is hidden from your page, so it can’t be the cover.";
    case "not_found":
      return "That photo isn’t there any more. Reload the page to see the latest.";
    case "bad_request":
      return "Something went wrong there. Reload the page and try again.";
    case "network":
    default:
      return "Some photos didn’t upload. Check your connection and tap Try again.";
  }
}


/** Photos of their own a turf's owners should add: below this, myTapturf asks for more (ownerPhotoNudge). */
export const OWNER_PHOTOS_WANTED = 3;

/** Photos the turf's owners added that are on the page or on their way (being checked); held ones don't show, so don't count. */
export function ownerPhotoCount(list: OwnerPhotoList): number {
  return list.mine.filter((m) => m.status === "live" || m.status === "checking").length;
}

/**
 * The card at the top of /my/turf/<id> while a turf has fewer than
 * OWNER_PHOTOS_WANTED photos its owners added, or null. Only those can
 * show on Google: tapturf.in serves owners' photos where Google may index
 * them, not the ones TapTurf copied from public listings
 * (lib/utils/images.ts sitePhotoUrl). "Can": nothing here promises Google
 * shows them.
 */
export function ownerPhotoNudge(mine: number): { title: string; body: string; progress: string | null } | null {
  if (!Number.isFinite(mine) || mine >= OWNER_PHOTOS_WANTED) return null;
  return {
    title: "Add your own photos",
    body: "Turfs with real photos get more calls, and your photos can show on Google.",
    progress: mine > 0 ? `You’ve added ${mine} so far.` : null,
  };
}

/** "6 photos on your page · 2 added by you" */
export function photoCountLine(visible: number, mine: number): string {
  if (visible === 0) return "No photos on your page yet.";
  const base = `${visible} ${visible === 1 ? "photo" : "photos"} on your page`;
  return mine > 0 ? `${base} · ${mine} added by you` : base;
}
