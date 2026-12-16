/**
 * Which turf photos the app shows (the site owner, 16 Dec 2026, before App Review's Content Rights question: only
 * photos turf owners uploaded themselves). Those are the photos myTapturf's upload puts in our turf-photos bucket as
 * owner/<turf uuid>/<24 hex>[-card].<webp|jpg> (the website's lib/utils/images.ts OWNER_PHOTO_KEY), at the bucket's
 * Supabase URL or at tapturf.in/photos/turf/. Every other photo (copies of Google Maps photos, other sites' photos,
 * Drive links) is left out: a turf without an owner's photo shows its placeholder. Nothing is deleted.
 */
const OWNER_KEY = 'owner/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{24}(?:-card)?\\.(?:webp|jpg)';
const OWNER_PHOTO = new RegExp(`^https://(?:hwfsbpzercuoshodmnuf\\.supabase\\.co/storage/v1/object/public/turf-photos/|(?:www\\.)?tapturf\\.in/photos/turf/)${OWNER_KEY}(?:\\?[^#]*)?$`, 'i');

/** A photo a turf's owner uploaded. */
export const isOwnerPhoto = (u: unknown): u is string => typeof u === 'string' && OWNER_PHOTO.test(u);

/** The photo, when it is an owner's; else null (show the placeholder). */
export const ownerPhoto = (u: string | null | undefined): string | null => (isOwnerPhoto(u) ? u : null);

/** Only the owners' photos, in the order given. */
export const ownerPhotos = (list: readonly (string | null | undefined)[] | null | undefined): string[] => (list ?? []).filter(isOwnerPhoto);
