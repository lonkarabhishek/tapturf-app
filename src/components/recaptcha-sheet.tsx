import { useMemo } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { FIREBASE_CONFIG } from '@/lib/phoneAuth';

/**
 * The reCAPTCHA Firebase asks for before it sends an OTP, in a small page inside the app (the website shows the same
 * check on its own page). The page is given Firebase's own address as its origin (an authorised domain of the
 * project), runs Firebase's RecaptchaVerifier and posts the token back. Most of the time it passes by itself; sometimes
 * Google shows a picture puzzle. Nothing else is loaded.
 */
const FIREBASE_JS = 'https://www.gstatic.com/firebasejs/10.14.1';

function page() {
  const config = JSON.stringify(FIREBASE_CONFIG);
  return `<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width, initial-scale=1">
<style>body{margin:0;font-family:-apple-system,system-ui,sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;background:#EFE8DA;color:#1F2B23}
p{font-size:16px;text-align:center;padding:0 24px}</style>
<script src="${FIREBASE_JS}/firebase-app-compat.js"></script><script src="${FIREBASE_JS}/firebase-auth-compat.js"></script></head>
<body><p id="m">Checking you're not a robot…</p><div id="r"></div>
<script>
function send(o){window.ReactNativeWebView.postMessage(JSON.stringify(o));}
try{
  firebase.initializeApp(${config});
  var v=new firebase.auth.RecaptchaVerifier('r',{size:'invisible',callback:function(t){send({token:t});},'expired-callback':function(){send({error:'expired'});}});
  v.render().then(function(){return v.verify();}).then(function(t){send({token:t});}).catch(function(e){send({error:String(e&&e.message||e)});});
}catch(e){send({error:String(e&&e.message||e)});}
</script></body></html>`;
}

export function RecaptchaSheet({ open, onToken, onCancel }: { open: boolean; onToken: (token: string) => void; onCancel: (error?: string) => void }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const html = useMemo(() => page(), []);
  return (
    <Modal visible={open} animationType="slide" transparent onRequestClose={() => onCancel()}>
      <View style={styles.scrim}>
        <View style={[styles.sheet, { backgroundColor: theme.background, paddingBottom: insets.bottom + Spacing.two }]}>
          <View style={styles.head}>
            <ThemedText type="smallBold" style={styles.flex}>
              One quick check
            </ThemedText>
            <Pressable onPress={() => onCancel()} accessibilityRole="button" hitSlop={10}>
              <ThemedText type="smallBold" style={{ color: theme.link }}>
                Cancel
              </ThemedText>
            </Pressable>
          </View>
          {open ? (
            <WebView
              originWhitelist={['*']}
              source={{ html, baseUrl: `https://${FIREBASE_CONFIG.authDomain}` }}
              javaScriptEnabled
              style={styles.web}
              onMessage={(e) => {
                try {
                  const m = JSON.parse(e.nativeEvent.data) as { token?: string; error?: string };
                  if (m.token) onToken(m.token);
                  else onCancel(m.error === 'expired' ? 'That check timed out. Try again.' : "Couldn't finish the check. Try again.");
                } catch {
                  onCancel("Couldn't finish the check. Try again.");
                }
              }}
            />
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.35)' },
  sheet: { height: '75%', borderTopLeftRadius: 24, borderTopRightRadius: 24, overflow: 'hidden' },
  head: { flexDirection: 'row', alignItems: 'center', padding: Spacing.three },
  web: { flex: 1, backgroundColor: 'transparent' },
  flex: { flex: 1 },
});
