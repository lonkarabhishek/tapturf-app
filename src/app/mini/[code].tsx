import { File, FileMode, Paths, type FileHandle } from 'expo-file-system';
import { useKeepAwake } from 'expo-keep-awake';
import { Stack, useLocalSearchParams } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { useState } from 'react';
import { Linking, Platform, StyleSheet, View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';

import { Notice } from '@/components/notice';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { collector, parseFileMsg, SHIM, type Step } from '@/lib/webFile';

const SITE = 'https://www.tapturf.in';

/** A file in the app's cache that the pieces are written to as they come, and the collector that writes them. */
function fileBox() {
  let file: File | null = null;
  let handle: FileHandle | null = null;
  const take = collector({
    open(name) {
      const f = new File(Paths.cache, name);
      if (f.exists) f.delete();
      f.create();
      file = f;
      handle = f.open(FileMode.ReadWrite);
    },
    write(bytes) {
      handle?.writeBytesSync(bytes);
    },
    close() {
      handle?.close();
      handle = null;
    },
    abort() {
      try {
        handle?.close();
        file?.delete();
      } catch {
        // Nothing to keep.
      }
      handle = null;
      file = null;
    },
  });
  return { take, uri: () => file?.uri ?? null };
}

/**
 * Make a Mini in the app (the site owner, 28 Dec 2026: "lets try to make the videos in the app itself"): the
 * website's own Mini page for this match, inside the app, so the film, its sound and its fixes are the website's.
 * When the page's Share or Save video is tapped, the video comes to the app (src/lib/webFile.ts) and the phone's
 * share sheet opens with it: Save Video, WhatsApp, Instagram. The phone stays awake while the screen is open, since
 * the page makes the Mini on the phone and stops when the app goes to the background.
 */
export default function MiniScreen() {
  useKeepAwake();
  const theme = useTheme();
  const { code } = useLocalSearchParams<{ code: string }>();
  const ok = /^[a-z0-9]{12}$/.test(code ?? '');
  const [step, setStep] = useState<Step>({ at: 'none' });
  // The file the pieces are written to, made once for the screen (src/lib/webFile.ts collector).
  const [box] = useState(fileBox);

  const onMessage = (e: WebViewMessageEvent) => {
    if (!e.nativeEvent.url.startsWith(`${SITE}/`)) return;
    const m = parseFileMsg(e.nativeEvent.data);
    if (!m) return;
    let s: Step;
    try {
      s = box.take(m);
    } catch {
      s = { at: 'failed' };
    }
    // Every tenth piece is enough for the line on screen.
    if (s.at !== 'receiving' || s.part % 10 === 0 || s.part === s.of) setStep(s);
    const uri = box.uri();
    if (s.at === 'done' && uri) {
      void Sharing.shareAsync(uri, { mimeType: s.type || 'video/mp4', UTI: 'public.mpeg-4', dialogTitle: 'Share your Mini' })
        .catch(() => setStep({ at: 'failed' }))
        .finally(() => setStep((x) => (x.at === 'done' ? { at: 'none' } : x)));
    }
  };

  if (!ok) return <Notice title="No such match" body="This link is not a TapTurf match." />;
  if (Platform.OS === 'web') return <Notice title="Make a Mini on tapturf.in" body={`Open ${SITE}/video/match/${code} in your browser.`} />;
  return (
    <View style={[styles.flex, { backgroundColor: theme.background }]}>
      <Stack.Screen options={{ title: 'Make a Mini' }} />
      <WebView
        style={styles.flex}
        source={{ uri: `${SITE}/video/match/${code}` }}
        injectedJavaScriptBeforeContentLoaded={SHIM}
        onMessage={onMessage}
        allowsInlineMediaPlayback
        mediaPlaybackRequiresUserAction={false}
        originWhitelist={['https://*']}
        // Only TapTurf's own pages here; anything else opens in the phone's browser.
        onShouldStartLoadWithRequest={(r) => {
          if (r.url.startsWith(`${SITE}/`) || r.url.startsWith('blob:') || r.url.startsWith('about:')) return true;
          void Linking.openURL(r.url).catch(() => {});
          return false;
        }}
      />
      {step.at === 'receiving' || step.at === 'failed' ? (
        <View style={[styles.banner, { backgroundColor: theme.text }]} accessibilityLiveRegion="polite">
          <ThemedText type="smallBold" style={{ color: theme.background }}>
            {step.at === 'failed' ? 'Could not get the video into the app. Tap Share again.' : `Getting your Mini ready… ${Math.round((step.part / Math.max(1, step.of)) * 100)}%`}
          </ThemedText>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  banner: { position: 'absolute', left: Spacing.three, right: Spacing.three, bottom: Spacing.five, borderRadius: Radius.pill, paddingHorizontal: Spacing.four, paddingVertical: 12, alignItems: 'center' },
});
