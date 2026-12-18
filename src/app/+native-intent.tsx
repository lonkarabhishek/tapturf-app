import { appPathFor } from '@/lib/appLink';

/** Every link the phone hands the app (a tapturf.in link, a tapturf:// link) passes here first (src/lib/appLink.ts). */
export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  try {
    return appPathFor(path);
  } catch {
    return path;
  }
}
