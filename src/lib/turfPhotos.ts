import { supabase } from '@/lib/supabase';

/**
 * Which turf photos the app shows (the site owner, 16 Dec 2026, before App Review's Content Rights question: only
 * photos turf owners uploaded themselves). Those are the photos myTapturf's upload puts in our turf-photos bucket as
 * owner/<turf uuid>/<24 hex>[-card].<webp|jpg> (the website's lib/utils/images.ts OWNER_PHOTO_KEY), at the bucket's
 * Supabase URL or at tapturf.in/photos/turf/. Every other photo (copies of Google Maps photos, other sites' photos,
 * Drive links) is left out: a turf without an owner's photo shows its placeholder. Nothing is deleted.
 */
const OWNER_KEY = 'owner/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{24}(?:-card)?\\.(?:webp|jpg)';
const OWNER_PHOTO = new RegExp(`^https://(?:hwfsbpzercuoshodmnuf\\.supabase\\.co/storage/v1/object/public/turf-photos/|(?:www\\.)?tapturf\\.in/photos/turf/)${OWNER_KEY}(?:\\?[^#]*)?$`, 'i');

/**
 * Photos added before the photo terms (16 Dec 2026) wait for the person who added them to confirm (myTapturf and the
 * app ask). The site owner, 16 Dec 2026: "Hide until confirmed": the app shows an owner's photo only once it is
 * cleared: confirmed, or added under the terms. public.owner_photos_cleared answers the cleared photos' ids (the 24
 * hex in the file name, nothing else); before that read exists, or when it fails, nothing is cleared and every turf
 * shows its placeholder. Read once when the app starts (loadClearedPhotos), and again on a pull to refresh of a turf.
 */
let cleared = new Set<string>();
const ID_IN = /\/([0-9a-f]{24})(?:-card)?\.(?:webp|jpg)/i;

export async function loadClearedPhotos(): Promise<void> {
  try {
    const { data, error } = await supabase().rpc('owner_photos_cleared');
    if (error || !Array.isArray(data)) return;
    cleared = new Set(data.filter((x): x is string => typeof x === 'string' && /^[0-9a-f]{24}$/i.test(x)).map((x) => x.toLowerCase()));
  } catch {
    /* nothing cleared */
  }
}

/** A photo a turf's owner uploaded and cleared for the app. */
export const isOwnerPhoto = (u: unknown): u is string => {
  if (typeof u !== 'string' || !OWNER_PHOTO.test(u)) return false;
  const id = ID_IN.exec(u)?.[1];
  return !!id && cleared.has(id.toLowerCase());
};

/** The photo, when it is an owner's; else null (show the placeholder). */
export const ownerPhoto = (u: string | null | undefined): string | null => (isOwnerPhoto(u) ? u : null);

/** Only the owners' photos, in the order given. */
export const ownerPhotos = (list: readonly (string | null | undefined)[] | null | undefined): string[] => (list ?? []).filter(isOwnerPhoto);
