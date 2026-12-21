import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { RecaptchaSheet } from '@/components/recaptcha-sheet';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { router } from 'expo-router';

import { api } from '@/lib/api';
import { setLinkHandoff } from '@/lib/accountLink';
import { setPhoneProfile } from '@/lib/auth';
import { haptic } from '@/lib/haptics';
import { confirmCode, indianMobile, otpError, phoneAccount, phoneAuth, phoneSignOut, proofAuth, recaptchaVerifier, sendCode } from '@/lib/phoneAuth';

/**
 * Phone sign-in, and adding a number to a Google or Apple account, in one sheet (the website's PhoneOTPForm and
 * PhoneAddForm, in their words). Opened from anywhere with openPhoneSheet(); the host is mounted once in the root
 * layout. The sheet's steps: the number, Google's reCAPTCHA (src/components/recaptcha-sheet.tsx), the 6-digit code,
 * then for a new phone account a name.
 *
 * mode 'signin': the code signs this phone in with Firebase and POST /api/account/me opens (or makes) the account.
 * mode 'add': the code is taken on a throwaway Firebase instance and sent as a proof to POST /api/account/phone, so the
 * Google or Apple sign-in stays as it is. A number never moves between accounts: the website refuses and we say so.
 * mode 'proof': the code is taken on a throwaway Firebase instance and handed back (provePhone), for linking two
 * accounts (src/app/link-account.tsx); nothing is sent and the app's own sign-in stays as it is.
 */
type Mode = 'signin' | 'add' | 'proof';
type SheetOpts = { note?: string; phone?: string | null };
type Opener = (mode: Mode, opts?: SheetOpts) => Promise<boolean>;
let opener: Opener | null = null;
let lastProof: string | null = null;

/** Opens the sheet; true when signed in (or the number was added). */
export function openPhoneSheet(mode: Mode = 'signin', opts?: SheetOpts): Promise<boolean> {
  return opener ? opener(mode, opts) : Promise.resolve(false);
}

/** A fresh OTP for a number, as a Firebase ID token (or null when closed). The app's own sign-in does not change. */
export async function provePhone(opts?: SheetOpts): Promise<string | null> {
  lastProof = null;
  const ok = await openPhoneSheet('proof', opts);
  const t = lastProof;
  lastProof = null;
  return ok ? t : null;
}

const RESEND_S = 120;

export function PhoneSheetHost() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [mode, setMode] = useState<Mode | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const resolver = useRef<((ok: boolean) => void) | null>(null);
  const [step, setStep] = useState<'phone' | 'code' | 'name' | 'taken'>('phone');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [wasUsed, setWasUsed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [captcha, setCaptcha] = useState(false);
  const [left, setLeft] = useState(0);
  const verification = useRef<string | null>(null);
  const captchaWait = useRef<{ ok: (t: string) => void; no: (e: Error) => void } | null>(null);
  const proof = useRef<Awaited<ReturnType<typeof proofAuth>> | null>(null);
  const token = useRef<string | null>(null);

  useEffect(() => {
    opener = (m, o) =>
      new Promise<boolean>((resolve) => {
        resolver.current = resolve;
        setMode(m);
        setNote(o?.note ?? null);
        setStep('phone');
        setPhone(o?.phone ? o.phone.replace(/^\+91/, '') : '');
        setCode('');
        setName('');
        setProblem(null);
      });
    return () => {
      opener = null;
    };
  }, []);

  useEffect(() => {
    if (left <= 0) return;
    const t = setTimeout(() => setLeft((n) => n - 1), 1000);
    return () => clearTimeout(t);
  }, [left]);

  const close = (ok: boolean) => {
    void proof.current?.done();
    proof.current = null;
    setMode(null);
    setCaptcha(false);
    resolver.current?.(ok);
    resolver.current = null;
  };

  const send = async () => {
    const m = indianMobile(phone);
    if (!m) return setProblem('Enter a valid 10-digit phone number');
    setProblem(null);
    setBusy(true);
    try {
      let auth = phoneAuth();
      if (mode === 'add' || mode === 'proof') {
        void proof.current?.done();
        proof.current = await proofAuth();
        auth = proof.current.auth;
      }
      const verifier = recaptchaVerifier(
        () =>
          new Promise<string>((ok, no) => {
            captchaWait.current = { ok, no };
            setCaptcha(true);
          }),
      );
      verification.current = await sendCode(m, verifier, auth);
      setStep('code');
      setCode('');
      setLeft(RESEND_S);
      haptic.tap();
    } catch (e) {
      if ((e as Error)?.message !== 'cancelled') setProblem(otpError(e));
    } finally {
      setBusy(false);
      setCaptcha(false);
    }
  };

  const finishSignIn = async (t: string, withName?: string) => {
    const r = await phoneAccount(t, withName);
    if ('ok' in r) {
      const p = r.profile;
      await setPhoneProfile({ id: String(p.id), name: typeof p.name === 'string' ? p.name : '', phone: typeof p.phone === 'string' ? p.phone : null });
      haptic.success();
      return close(true);
    }
    if ('name' in r) {
      token.current = t;
      setWasUsed(r.wasUsed);
      return setStep('name');
    }
    await phoneSignOut();
    if ('conflict' in r) return setProblem('This number is on an account that logs in with Google. Log in with Google, open Settings and profile, and add this number there.');
    setProblem(r.error);
  };

  const verify = async (c = code) => {
    if (!/^\d{6}$/.test(c) || !verification.current) return;
    setBusy(true);
    setProblem(null);
    try {
      if (mode === 'proof') {
        lastProof = await confirmCode(verification.current, c, proof.current?.auth);
        haptic.success();
        return close(true);
      }
      if (mode === 'add') {
        const t = await confirmCode(verification.current, c, proof.current?.auth);
        let r = await api<{ profile?: unknown }>('/api/account/phone', { method: 'POST', auth: true, body: JSON.stringify({ proof: t }) });
        if (!r.ok && r.error === 'reauth') {
          // This Google or Apple sign-in is older than 10 minutes: confirm it again on a throwaway session (the website's
          // `self`), so nobody has to log out to add a number (his ask, 21 Dec 2026).
          const { proveSelf } = await import('@/lib/accountLink');
          const me = await proveSelf();
          if ('ok' in me) {
            try {
              r = await api<{ profile?: unknown }>('/api/account/phone', { method: 'POST', auth: true, body: JSON.stringify({ proof: t, self: me.ok.token }) });
            } finally {
              void me.ok.done();
            }
          } else if ('cancelled' in me) return;
        }
        if (r.ok) {
          haptic.success();
          return close(true);
        }
        const why = r.error;
        if (why === 'taken') {
          // His ask (15 Dec 2026): this number opens an account from tapturf.in; ask whether it is theirs, and offer to link.
          token.current = t;
          setProblem(null);
          return setStep('taken');
        }
        setProblem(
          why === 'taken'
            ? "This number already has its own TapTurf account. Log out and log in with an OTP on this number to use that account. We can't join two accounts."
            : why === 'limit'
              ? "You've set your number 3 times in the last 30 days. Try again later."
              : why === 'reauth'
                ? 'For your safety, sign out and sign in with Google or Apple again, then add the number.'
                : why === 'proof'
                  ? 'That OTP has expired. Send a new one.'
                  : "Couldn't add the number. Try again.",
        );
      } else {
        const t = await confirmCode(verification.current, c);
        await finishSignIn(t);
      }
    } catch (e) {
      setCode('');
      setProblem(otpError(e));
    } finally {
      setBusy(false);
    }
  };

  const saveName = async () => {
    const n = name.trim();
    if (n.length < 2 || !token.current) return setProblem('Type your name.');
    setBusy(true);
    setProblem(null);
    try {
      await finishSignIn(token.current, n.slice(0, 60));
    } finally {
      setBusy(false);
    }
  };

  const input = [styles.input, { color: theme.text, borderColor: theme.border, backgroundColor: theme.backgroundElement }];
  const title =
    step === 'taken' ? 'This number has an account' : mode === 'proof' ? 'Confirm with an OTP' : mode === 'add' ? 'Add your phone number' : step === 'name' ? 'Welcome! What should we call you?' : 'Sign in with phone';

  return (
    <Modal visible={mode !== null} transparent animationType="slide" onRequestClose={() => close(false)}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.scrim}>
        <Pressable style={styles.flex} onPress={() => close(false)} accessibilityLabel="Close" />
        <View style={[styles.sheet, { backgroundColor: theme.background, paddingBottom: insets.bottom + Spacing.three }]}>
          <View style={styles.head}>
            <ThemedText accessibilityRole="header" style={styles.title}>
              {title}
            </ThemedText>
            <Pressable onPress={() => close(false)} accessibilityRole="button" hitSlop={10}>
              <ThemedText type="smallBold" style={{ color: theme.link }}>
                {mode === 'add' ? 'Not now' : 'Cancel'}
              </ThemedText>
            </Pressable>
          </View>

          {step === 'phone' ? (
            <>
              <ThemedText type="small" themeColor="textSecondary">
                {mode === 'proof'
                  ? (note ?? 'We send an OTP to check the number is yours.')
                  : mode === 'add'
                    ? 'Add your number so you can also log in with an OTP, and turfs and hosts know it is really you. Only you see it.'
                    : 'Signed up on tapturf.in with your number? Use the same number and you get the same account: your games, profile and history.'}
              </ThemedText>
              <View style={styles.phoneRow}>
                <View style={[styles.prefix, { borderColor: theme.border, backgroundColor: theme.backgroundSelected }]}>
                  <ThemedText type="smallBold">+91</ThemedText>
                </View>
                <TextInput
                  value={phone}
                  onChangeText={(v) => setPhone(v.replace(/[^\d ]/g, '').slice(0, 12))}
                  placeholder="10-digit number"
                  placeholderTextColor={theme.textSecondary}
                  keyboardType="number-pad"
                  textContentType="telephoneNumber"
                  autoComplete="tel"
                  accessibilityLabel="Your 10-digit mobile number"
                  style={[...input, styles.numberBox]}
                  autoFocus
                  onSubmitEditing={() => void send()}
                />
              </View>
              <Button label={busy ? 'Sending…' : 'Send OTP'} onPress={() => void send()} disabled={busy} />
              <ThemedText type="small" themeColor="textSecondary">
                {"Google checks you're not a robot first. Sometimes it shows a picture puzzle."}
              </ThemedText>
            </>
          ) : step === 'taken' ? (
            <>
              <ThemedText type="small" themeColor="textSecondary">
                {`+91 ${indianMobile(phone)} already has a TapTurf account. Is it yours, the one you signed up with on tapturf.in?`}
              </ThemedText>
              <Button
                label="Yes, it's mine"
                onPress={() => {
                  if (!token.current) return;
                  setLinkHandoff(token.current);
                  close(false);
                  router.push('/link-account');
                }}
              />
              <Button
                label="No, it isn't"
                variant="secondary"
                onPress={() => {
                  setStep('phone');
                  setProblem("Then this number can't be added here: it opens someone else's account. Use your own number.");
                }}
              />
              <ThemedText type="small" themeColor="textSecondary">
                {"If it's yours, you'll see both accounts side by side, pick what to keep, and link them into one."}
              </ThemedText>
            </>
          ) : step === 'code' ? (
            <>
              <ThemedText type="small" themeColor="textSecondary">
                Enter the 6-digit code sent to +91 {indianMobile(phone)}.
              </ThemedText>
              <TextInput
                value={code}
                onChangeText={(v) => {
                  const c = v.replace(/\D/g, '').slice(0, 6);
                  setCode(c);
                  if (c.length === 6) void verify(c);
                }}
                placeholder="------"
                placeholderTextColor={theme.textSecondary}
                keyboardType="number-pad"
                textContentType="oneTimeCode"
                autoComplete="sms-otp"
                accessibilityLabel="6-digit code"
                style={[...input, styles.code]}
                autoFocus
              />
              <Button label={busy ? 'Checking…' : 'Verify'} onPress={() => void verify()} disabled={busy || code.length !== 6} />
              <View style={styles.row}>
                <Pressable onPress={() => setStep('phone')} accessibilityRole="button" hitSlop={8}>
                  <ThemedText type="smallBold" style={{ color: theme.link }}>
                    Change number
                  </ThemedText>
                </Pressable>
                {left > 0 ? (
                  <ThemedText type="small" themeColor="textSecondary">
                    Resend in {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}
                  </ThemedText>
                ) : (
                  <Pressable onPress={() => void send()} accessibilityRole="button" hitSlop={8}>
                    <ThemedText type="smallBold" style={{ color: theme.link }}>
                      Resend code
                    </ThemedText>
                  </Pressable>
                )}
              </View>
            </>
          ) : (
            <>
              {wasUsed ? (
                <ThemedText type="small" themeColor="textSecondary">
                  This number used to open a TapTurf account. If that was you, log in with Google instead. Or carry on to make a new account.
                </ThemedText>
              ) : null}
              <TextInput
                value={name}
                onChangeText={setName}
                placeholder="Your name"
                placeholderTextColor={theme.textSecondary}
                autoCapitalize="words"
                textContentType="name"
                accessibilityLabel="Your name"
                style={input}
                autoFocus
                onSubmitEditing={() => void saveName()}
              />
              <Button label={busy ? 'Saving…' : "Let's play"} onPress={() => void saveName()} disabled={busy} />
            </>
          )}
          {problem ? (
            <ThemedText type="small" themeColor="danger" accessibilityLiveRegion="polite">
              {problem}
            </ThemedText>
          ) : null}
        </View>
      </KeyboardAvoidingView>
      <RecaptchaSheet
        open={captcha}
        onToken={(t) => {
          setCaptcha(false);
          captchaWait.current?.ok(t);
          captchaWait.current = null;
        }}
        onCancel={(err) => {
          setCaptcha(false);
          captchaWait.current?.no(new Error('cancelled'));
          captchaWait.current = null;
          if (err) setProblem(err);
        }}
      />
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' },
  sheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: Spacing.three, gap: Spacing.three },
  head: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  title: { flex: 1, fontSize: 20, lineHeight: 26, fontWeight: 800 },
  phoneRow: { flexDirection: 'row', gap: Spacing.two },
  prefix: { borderWidth: 1, borderRadius: Radius.card, paddingHorizontal: Spacing.three, justifyContent: 'center', minHeight: 52 },
  input: { borderWidth: 1, borderRadius: Radius.card, paddingHorizontal: Spacing.three, minHeight: 52, fontSize: 18 },
  code: { fontSize: 28, letterSpacing: 12, textAlign: 'center', fontWeight: 700 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 32 },
  flex: { flex: 1 },
  numberBox: { flex: 1, minWidth: 0, width: '100%' },
});
