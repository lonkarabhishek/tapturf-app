/**
 * The same photo, larger where its host can give it: a Google sign-in photo is kept as a 96 px link ("=s96-c"), so
 * the large view asks Google for the same picture at 800 px. Any other link is used as it is. Pure.
 */
export function largePhoto(uri: string): string {
  return /^https:\/\/lh\d\.googleusercontent\.com\//.test(uri) ? uri.replace(/=s\d+(-c)?$/, '=s800-c') : uri;
}
