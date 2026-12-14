import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { File } from "expo-file-system";
import { Platform } from "react-native";

import { api } from "@/lib/api";
import { toProfile, type Profile } from "@/lib/me";

/**
 * Editing your own profile in the app, through the website's own account
 * routes as the signed-in person (no website or database change):
 *   PATCH /api/account/me        { name?, username?, taggable? }   -> { profile }
 *   GET   /api/account/username?u=<name>                         -> { ok } | { error }
 *   GET   /api/account/photo                                     -> { ready, upload, google }
 *   POST  /api/account/photo     <JPEG, 512 px square, 512 KB at most> -> { profile } | { error, problem }
 *   PATCH /api/account/photo     { google: true }                -> { profile }
 *   DELETE /api/account/photo                                    -> { profile } (back to initials)
 *   GET/PATCH /api/account/emails  the three email switches (and the turf ones for owners)
 * The server checks every rule again (username rules, 3 changes in 30
 * days, the photo check); the app only says them early. The email address
 * itself is never put on screen.
 */

/** The website's rule (lib/account/usernames.ts USERNAME_INPUT_RE). */
export const USERNAME_RE = /^[A-Za-z][A-Za-z0-9_]{2,19}$/;
export const USERNAME_RULE =
  "3 to 20 letters, digits or _, starting with a letter.";

/** The website's words for each refusal (components/dashboard/ProfileSection.tsx SAVE_ERROR). */
const SAVE_ERROR: Record<string, string> = {
  taken: "Someone already has this username.",
  reserved: "This username is not allowed.",
  bad: "Check your name and username.",
  limit: "You can change your username 3 times in 30 days. Try again later.",
  sign_in: "Your sign-in ended. Please sign in again.",
  new: "Your sign-in ended. Please sign in again.",
  conflict:
    "We need to check this account. Email info@tapturf.in and we'll sort it out.",
  slow: "Too many tries. Wait a minute and try again.",
  unavailable: "Couldn't reach TapTurf. Check your connection and try again.",
};
const saveError = (e: string) =>
  SAVE_ERROR[e] ??
  (e.startsWith("No connection") || e.startsWith("TapTurf took")
    ? e
    : "Couldn't save. Please try again.");

export type Saved =
  | { ok: true; profile: Profile }
  | { ok: false; error: string; code: string };

export async function saveProfile(patch: {
  name?: string;
  username?: string;
  taggable?: boolean;
}): Promise<Saved> {
  const r = await api<unknown>("/api/account/me", {
    method: "PATCH",
    auth: true,
    body: JSON.stringify(patch),
  });
  if (!r.ok) return { ok: false, error: saveError(r.error), code: r.error };
  const p = toProfile(r.body);
  // A 200 with an error: part of the edit was saved, then a refusal (the website does the same).
  const partial = (r.body as { error?: unknown } | null)?.error;
  if (!p)
    return {
      ok: false,
      error: "Couldn't save. Please try again.",
      code: "bad",
    };
  if (typeof partial === "string")
    return { ok: false, error: saveError(partial), code: partial };
  return { ok: true, profile: p };
}

export type Availability =
  | "idle"
  | "checking"
  | "ok"
  | "taken"
  | "reserved"
  | "bad"
  | "unknown";

export const AVAILABILITY_TEXT: Record<Availability, string> = {
  idle: "",
  checking: "Checking…",
  ok: "Available",
  taken: "Someone already has this username.",
  reserved: "This username is not allowed.",
  bad: USERNAME_RULE,
  unknown: "",
};

export async function checkUsername(u: string): Promise<Availability> {
  const r = await api<unknown>(
    `/api/account/username?u=${encodeURIComponent(u)}`,
    { auth: true },
  );
  if (r.ok) return "ok";
  return r.error === "taken" || r.error === "reserved" || r.error === "bad"
    ? r.error
    : "unknown";
}

// ── Photo ───────────────────────────────────────────────────────────────

export type PhotoState = {
  ready: boolean;
  upload: boolean;
  google: string | null;
};

export async function photoState(): Promise<PhotoState | null> {
  const r = await api<{ ready?: unknown; upload?: unknown; google?: unknown }>(
    "/api/account/photo",
    { auth: true },
  );
  if (!r.ok || !r.body) return null;
  const g = r.body.google;
  return {
    ready: r.body.ready === true,
    upload: r.body.upload === true,
    google: typeof g === "string" && g.startsWith("https://") ? g : null,
  };
}

/** The website's words (lib/account/avatar.ts photoErrorText), without the avatar choice the app does not have. */
const REFUSED =
  "That photo can't be a profile picture on TapTurf. Pick another photo.";
const PHOTO_PROBLEM: Record<string, string> = {
  not_photo:
    "That file isn't a photo we can use. Try another from your gallery.",
  too_big: "That photo is too big. Try another.",
  too_small: "That photo is too small. Pick a bigger one.",
  personal_info:
    "That photo seems to show a number, a document or a code. Pick another photo.",
  sexual: REFUSED,
  violent: REFUSED,
  hateful: REFUSED,
  drugs_or_weapons: REFUSED,
  offensive: REFUSED,
  other: REFUSED,
};

const MAX_BYTES = 524_288;
const SIDE = 512;

async function readBytes(uri: string): Promise<ArrayBuffer> {
  if (Platform.OS === "web") return (await fetch(uri)).arrayBuffer();
  return new File(uri).arrayBuffer();
}

/** A square crop from the picker, made 512 px (or smaller when the photo is) and JPEG, under the limit. */
async function shrink(uri: string, width: number): Promise<ArrayBuffer> {
  const side = Math.min(SIDE, Math.max(1, Math.round(width)));
  for (const q of [0.82, 0.65, 0.45]) {
    const ref = await ImageManipulator.manipulate(uri)
      .resize({ width: side, height: side })
      .renderAsync();
    const out = await ref.saveAsync({ compress: q, format: SaveFormat.JPEG });
    const bytes = await readBytes(out.uri);
    if (bytes.byteLength <= MAX_BYTES) return bytes;
  }
  throw new Error("too_big");
}

export async function uploadPhoto(
  uri: string,
  width: number,
  height: number,
): Promise<Saved> {
  if (Math.min(width, height) < 96)
    return { ok: false, error: PHOTO_PROBLEM.too_small, code: "too_small" };
  let bytes: ArrayBuffer;
  try {
    bytes = await shrink(uri, Math.min(width, height));
  } catch {
    return { ok: false, error: PHOTO_PROBLEM.too_big, code: "too_big" };
  }
  const r = await api<unknown>("/api/account/photo", {
    method: "POST",
    auth: true,
    body: bytes as unknown as BodyInit,
    headers: { "Content-Type": "image/jpeg" },
    timeoutMs: 60_000,
  });
  return photoAnswer(r);
}

export async function pickGooglePhoto(): Promise<Saved> {
  return photoAnswer(
    await api<unknown>("/api/account/photo", {
      method: "PATCH",
      auth: true,
      body: JSON.stringify({ google: true }),
    }),
  );
}

export async function removePhoto(): Promise<Saved> {
  return photoAnswer(
    await api<unknown>("/api/account/photo", { method: "DELETE", auth: true }),
  );
}

type Answer = Awaited<ReturnType<typeof api<unknown>>>;

async function photoAnswer(r: Answer): Promise<Saved> {
  if (r.ok) {
    const p = toProfile(r.body);
    return p
      ? { ok: true, profile: p }
      : {
          ok: false,
          error: "Couldn't change your photo. Please try again.",
          code: "bad",
        };
  }
  if (r.error === "refused")
    return {
      ok: false,
      error: PHOTO_PROBLEM[r.problem ?? ""] ?? REFUSED,
      code: "refused",
    };
  if (r.problem && PHOTO_PROBLEM[r.problem])
    return { ok: false, error: PHOTO_PROBLEM[r.problem], code: r.problem };
  if (r.error === "unchecked")
    return {
      ok: false,
      error:
        "We couldn't check your photo just now, so it wasn't saved. Try again in a few minutes.",
      code: "unchecked",
    };
  return { ok: false, error: saveError(r.error), code: r.error };
}

// ── Emails ──────────────────────────────────────────────────────────────

export type EmailKey =
  | "requests"
  | "changes"
  | "reminders"
  | "slots"
  | "bookings";

/** The website's labels and lines (lib/email/types.ts GROUP_LABEL, GROUP_DETAIL). */
export const EMAIL_SWITCHES: {
  key: EmailKey;
  label: string;
  detail: string;
}[] = [
  {
    key: "requests",
    label: "Join requests and answers",
    detail:
      "When someone asks to join your game, a request still waiting, and when a host lets you in.",
  },
  {
    key: "changes",
    label: "Game changes",
    detail:
      "When a game you are in or asked to join is cancelled, or its venue, day or time changes.",
  },
  {
    key: "reminders",
    label: "Reminders",
    detail: "The day before a game and about 3 hours before it starts.",
  },
  {
    key: "slots",
    label: "Reminders to update your free slots",
    detail:
      "For turf owners: an email every 2 days while your free slots are out of date, 5 in a row at most. They start again after your next update.",
  },
  {
    key: "bookings",
    label: "Booking requests at your turf",
    detail:
      "For turf owners and managers: an email when a player sends a booking request, or cancels one you confirmed.",
  },
];

/** has: the account has a Google-confirmed address we email (never the address itself). Turf switches are null for non-owners. */
export type EmailPrefs = {
  ready: boolean;
  has: boolean;
  suppressed: boolean;
} & Record<EmailKey, boolean | null>;

function toPrefs(b: unknown): EmailPrefs | null {
  const o = b && typeof b === "object" ? (b as Record<string, unknown>) : null;
  if (!o) return null;
  const bool = (v: unknown) => v === true;
  const maybe = (v: unknown) => (typeof v === "boolean" ? v : null);
  return {
    ready: o.ready === true,
    has: typeof o.email === "string" && o.email.length > 0,
    suppressed: o.suppressed === true,
    requests: bool(o.requests),
    changes: bool(o.changes),
    reminders: bool(o.reminders),
    slots: maybe(o.slots),
    bookings: maybe(o.bookings),
  };
}

export async function fetchEmailPrefs(): Promise<EmailPrefs | null> {
  const r = await api<unknown>("/api/account/emails", { auth: true });
  return r.ok ? toPrefs(r.body) : null;
}

export async function setEmailPref(
  key: EmailKey,
  on: boolean,
): Promise<EmailPrefs | string> {
  const r = await api<unknown>("/api/account/emails", {
    method: "PATCH",
    auth: true,
    body: JSON.stringify({ [key]: on }),
  });
  if (!r.ok) return saveError(r.error);
  return toPrefs(r.body) ?? "Couldn't save. Please try again.";
}
