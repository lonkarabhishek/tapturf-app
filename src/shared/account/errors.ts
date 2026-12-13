// Copied from the website repo lonkarabhishek/turfer, tapturf-next/lib/account/types.ts (AccountError only) at 1169cd6. Keep in step with it.
export type AccountError =
  | "sign_in"
  | "unavailable"
  | "slow"
  | "bad"
  /** No account for this sign-in yet (GET, PATCH). */
  | "new"
  /** A sign-up needs a name (POST). */
  | "name"
  /** This phone number is on a Google account it never signed in to. Reported for the owner. */
  | "conflict"
  | "reserved"
  | "taken"
  /** Three username changes in 30 days already (or five email saves in a day). */
  | "limit"
  /** Not an email address we accept. */
  | "email"
  /** This Google account is being added to a phone account right now (another device): no account here. */
  | "linking"
  /** This Google account was taken off a phone account: it opens no account until asked to make one. */
  | "replaced"
  /** Not for this account (e.g. it already has an email, or its number is how it logs in). */
  | "not_allowed"
  /** The Google account has a TapTurf account of its own that was used. */
  | "has_account"
  /** The Google account is already added to another TapTurf account. */
  | "other_account"
  /** Google did not confirm the email. */
  | "unverified"
  /** Not the same phone sign-in that started this. */
  | "mismatch"
  /** That took too long, or a newer try replaced it. */
  | "expired"
  /** That OTP was already used. */
  | "used"
  /** The OTP proof is not a valid, fresh one for this number. */
  | "proof"
  /** Sign in again first: a fresh OTP (phone) or Google in the last 10 minutes. */
  | "reauth"
  /** The OTP sign-in is too old (the database's check). */
  | "stale"
  /** The photo check said no (a photo upload). */
  | "refused"
  /** The photo couldn't be checked right now: nothing was kept. */
  | "unchecked";
