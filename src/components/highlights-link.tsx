import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { router } from 'expo-router';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/app-text';
import { Icon } from '@/components/icons';
import { haptic } from '@/lib/haptics';

/**
 * "Make a highlights video" (a finished auction) and "Make a highlights reel" (a tournament with a result): the
 * website makes the MP4 on the phone, so this opens it in the phone's own browser, with the sheet already open (the
 * site owner, 24 Dec 2026: "Add the button first", then "When i opened the link it opened the link in the app back",
 * "make sure that the button of highlight reel is clicked when going to the web").
 *
 * The address is www.tapturf.in/video/<kind>/<code>: no rule of the app's links covers /video/ (the website's
 * lib/appLinks/aasa.ts, and this app's Android intent filters in app.json, which are /turf/, /game/, /u/, /live/,
 * /tournament/ and /auction/), and none ever did, so the phone gives it to its browser even with an older copy of
 * Apple's file. The page is the auction's or tournament's own, never a redirect to /auction/ or /tournament/ (the
 * first version opened tapturf.in/auction/<code>, whose redirect to www opened the app on his iPhone). Never point
 * this at a page the app claims.
 *
 * "Make a Mini" (a finished cricket match, www.tapturf.in/video/match/<code>): the match as a TapTurf Mini, the site
 * owner's own cartoon design, made on the phone with its sound (26 Dec 2026: "AND ADD THE BUTTONS LINK IN THE APP TOO").
 * On a phone it is made in the app itself (src/app/mini/[code].tsx: the same page in a web view, the file handed to the
 * app, 28 Dec 2026), which needs only an update: the web view, files and the share sheet are in the app already.
 */
export type HighlightsKind = 'auction' | 'tournament' | 'match';
export const highlightsWebUrl = (kind: HighlightsKind, code: string) => `https://www.tapturf.in/video/${kind}/${code}`;

const WORDS: Record<HighlightsKind, { title: string; sub: string }> = {
  auction: { title: 'Make a highlights video', sub: 'Opens tapturf.in in your browser, ready to make the video and share it.' },
  tournament: { title: 'Make a highlights reel', sub: 'Opens tapturf.in in your browser, ready to make the reel and share it.' },
  match: { title: 'Make a Mini', sub: 'This match as a cartoon video with sound. Opens tapturf.in in your browser, ready to make it and share it.' },
};

/** A Mini is made in the app itself on a phone (src/app/mini/[code].tsx); its words there. */
const IN_APP = {
  title: 'Make a Mini',
  sub: 'This match as a cartoon video with sound, made right here. Then save it or share it.',
};

export function HighlightsWebLink({ kind, code }: { kind: HighlightsKind; code: string }) {
  // The site owner, 28 Dec 2026: "lets try to make the videos in the app itself". A Mini first; the others still open the browser.
  const inApp = kind === 'match' && Platform.OS !== 'web';
  const words = inApp ? IN_APP : WORDS[kind];
  const open = () => {
    haptic.select();
    if (inApp) {
      router.push({ pathname: '/mini/[code]', params: { code } });
      return;
    }
    const url = highlightsWebUrl(kind, code);
    void Linking.openURL(url).catch(() => WebBrowser.openBrowserAsync(url).catch(() => {}));
  };
  return (
    <Pressable
      onPress={open}
      accessibilityRole={inApp ? 'button' : 'link'}
      accessibilityLabel={inApp ? `${words.title}. ${words.sub}` : `${words.title}. Opens tapturf.in in your browser, ready to make it and share it.`}
      style={({ pressed }) => [styles.row, pressed && { opacity: 0.85 }]}>
      <View style={styles.icon}>
        <Icon name={inApp ? 'live' : 'external'} size={16} color="#1F1538" />
      </View>
      <View style={styles.flex}>
        <Text style={styles.title}>{words.title}</Text>
        <Text style={styles.sub}>{words.sub}</Text>
      </View>
      <Text style={styles.chev}>›</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // Its own colours, not the theme's: a light lilac card with dark words reads on the light page and in dark mode alike.
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 12, minHeight: 56, borderWidth: 1, borderColor: '#B5A2DC', backgroundColor: '#EFEAF8' },
  icon: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#B5A2DC', alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1, minWidth: 0 },
  title: { color: '#1F1538', fontSize: 15, fontWeight: '800' },
  sub: { color: '#3A2D5C', fontSize: 12, fontWeight: '600', marginTop: 1 },
  chev: { color: '#1F1538', fontSize: 22, fontWeight: '700' },
});
