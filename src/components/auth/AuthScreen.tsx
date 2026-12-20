import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Link, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import * as AppleAuthentication from 'expo-apple-authentication';
import { useFonts } from 'expo-font';
import { BarlowCondensed_700Bold } from '@expo-google-fonts/barlow-condensed';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { getSupabase, isDevPreviewMode, isSupabaseConfigured } from '@/lib/supabase';
import {
  AuthCancelledError,
  friendlyAuthError,
  isAppleSignInAvailable,
  signInWithApple,
  signInWithGoogle,
} from '@/lib/socialAuth';
import { PRIVACY_POLICY_URL } from '@/lib/ugcSafety';
import { useProfileStore } from '@/stores/profileStore';

const GREEN = '#00C853';
const BG = '#0D0D0F';
const SURFACE = '#18181C';
const BORDER = 'rgba(255,255,255,0.10)';
const MUTED = '#8E8E96';
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD_LENGTH = 8;
const TERMS_URL = 'https://www.apple.com/legal/internet-services/itunes/dev/stdeula/';

type Mode = 'register' | 'login';
type Busy = null | 'apple' | 'google' | 'email';

const COPY: Record<Mode, { a: string; b: string; sub: string; cta: string }> = {
  register: {
    a: 'Create your',
    b: 'account.',
    sub: 'Rate your clips, get honest coaching and drills that fix it.',
    cta: 'Create account',
  },
  login: {
    a: 'Welcome',
    b: 'back.',
    sub: 'Sign in to pick up where you left off.',
    cta: 'Sign in',
  },
};

/** Creates the profiles row the rest of the app expects; never overwrites an existing one. */
async function ensureProfileRow(): Promise<void> {
  const supabase = getSupabase();
  const { data } = await supabase.auth.getUser();
  const id = data.user?.id;
  if (!id) return;
  await supabase
    .from('profiles')
    .upsert({ id, updated_at: new Date().toISOString() }, { onConflict: 'id', ignoreDuplicates: true });
}

export function AuthScreen({ mode }: { mode: Mode }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const setSignedIn = useProfileStore((s) => s.setSignedIn);
  const [fontsLoaded] = useFonts({ BarlowCondensed_700Bold });

  const [appleAvailable, setAppleAvailable] = useState(false);
  const [showEmail, setShowEmail] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const passwordRef = useRef<TextInput>(null);
  const copy = COPY[mode];

  useEffect(() => {
    void isAppleSignInAvailable().then(setAppleAvailable);
  }, []);

  /** After any successful sign-in the root layout routes to the quiz or home. */
  const finish = async () => {
    await ensureProfileRow().catch(() => undefined);
    setSignedIn(true);
  };

  const run = async (kind: Exclude<Busy, null>, fn: () => Promise<void>) => {
    if (busy) return;
    setError(null);
    setNotice(null);
    if (!isSupabaseConfigured) {
      setError('Sign-in is not configured in this build.');
      return;
    }
    setBusy(kind);
    try {
      await fn();
    } catch (err) {
      if (!(err instanceof AuthCancelledError)) setError(friendlyAuthError(err));
    } finally {
      setBusy(null);
    }
  };

  const onApple = () =>
    run('apple', async () => {
      await signInWithApple();
      await finish();
    });

  const onGoogle = () =>
    run('google', async () => {
      await signInWithGoogle();
      await finish();
    });

  const onEmail = () =>
    run('email', async () => {
      const trimmed = email.trim().toLowerCase();
      if (!EMAIL_RE.test(trimmed)) throw new Error('Enter a valid email address.');
      if (mode === 'register' && password.length < MIN_PASSWORD_LENGTH) {
        throw new Error(`Password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
      }
      if (mode === 'login' && !password) throw new Error('Enter your password.');

      const supabase = getSupabase();
      if (mode === 'register') {
        const { data, error: signUpError } = await supabase.auth.signUp({ email: trimmed, password });
        if (signUpError) throw signUpError;
        if (!data.session) {
          setNotice('Check your inbox to confirm your email, then sign in.');
          return;
        }
      } else {
        const { data, error: signInError } = await supabase.auth.signInWithPassword({
          email: trimmed,
          password,
        });
        if (signInError) throw signInError;
        if (!data.session) throw new Error('Sign in didn’t complete. Try again.');
      }
      await finish();
    });

  const topPadding = isDevPreviewMode ? 16 : insets.top + 8;
  const disabled = busy !== null;

  return (
    <KeyboardAvoidingView style={st.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <LinearGradient
        colors={['rgba(0,200,83,0.22)', 'rgba(0,200,83,0.05)', 'transparent']}
        locations={[0, 0.3, 0.6]}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />
      <ScrollView
        contentContainerStyle={{
          paddingTop: topPadding,
          paddingBottom: insets.bottom + 20,
          paddingHorizontal: 24,
          flexGrow: 1,
        }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={st.topRow}>
          <Pressable
            onPress={() => router.back()}
            style={st.back}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Back"
          >
            <Ionicons name="chevron-back" size={22} color="#FFFFFF" />
          </Pressable>
          <Text style={st.logo}>
            Goal<Text style={{ color: GREEN }}>X</Text>
          </Text>
          <View style={{ width: 40 }} />
        </View>

        <Animated.View entering={FadeInDown.duration(450)} style={st.header}>
          <Text style={[st.hero, fontsLoaded && { fontFamily: 'BarlowCondensed_700Bold' }]}>
            {copy.a}
            {'\n'}
            <Text style={{ color: GREEN }}>{copy.b}</Text>
          </Text>
          <Text style={st.sub}>{copy.sub}</Text>
        </Animated.View>

        <Animated.View entering={FadeInDown.duration(450).delay(80)} style={st.buttons}>
          {appleAvailable ? (
            <View>
              <AppleAuthentication.AppleAuthenticationButton
                buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
                buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.WHITE}
                cornerRadius={28}
                style={[st.providerBtn, disabled && busy !== 'apple' && st.dim]}
                onPress={onApple}
              />
              {busy === 'apple' ? (
                <View style={st.btnSpinner} pointerEvents="none">
                  <ActivityIndicator color="#000" />
                </View>
              ) : null}
            </View>
          ) : null}

          <Pressable
            onPress={onGoogle}
            disabled={disabled}
            style={[st.providerBtn, st.googleBtn, disabled && busy !== 'google' && st.dim]}
            accessibilityRole="button"
          >
            {busy === 'google' ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <>
                <GoogleLogo />
                <Text style={st.googleTxt}>Continue with Google</Text>
              </>
            )}
          </Pressable>

          <View style={st.dividerRow}>
            <View style={st.dividerLine} />
            <Text style={st.dividerTxt}>or</Text>
            <View style={st.dividerLine} />
          </View>

          {!showEmail ? (
            <Pressable
              onPress={() => setShowEmail(true)}
              disabled={disabled}
              style={[st.providerBtn, st.emailToggle, disabled && st.dim]}
              accessibilityRole="button"
            >
              <Ionicons name="mail-outline" size={19} color="#FFFFFF" />
              <Text style={st.googleTxt}>Continue with email</Text>
            </Pressable>
          ) : (
            <Animated.View entering={FadeIn.duration(250)} style={st.emailCard}>
              <View style={st.field}>
                <Ionicons name="mail-outline" size={18} color={MUTED} />
                <TextInput
                  value={email}
                  onChangeText={setEmail}
                  placeholder="Email"
                  placeholderTextColor={MUTED}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="email"
                  textContentType={mode === 'register' ? 'username' : 'emailAddress'}
                  returnKeyType="next"
                  onSubmitEditing={() => passwordRef.current?.focus()}
                  editable={!disabled}
                  autoFocus
                  style={st.input}
                />
              </View>
              <View style={st.field}>
                <Ionicons name="lock-closed-outline" size={18} color={MUTED} />
                <TextInput
                  ref={passwordRef}
                  value={password}
                  onChangeText={setPassword}
                  placeholder={mode === 'register' ? 'Password (8+ characters)' : 'Password'}
                  placeholderTextColor={MUTED}
                  secureTextEntry={!showPassword}
                  textContentType={mode === 'register' ? 'newPassword' : 'password'}
                  autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                  returnKeyType="go"
                  onSubmitEditing={onEmail}
                  editable={!disabled}
                  style={st.input}
                />
                <Pressable
                  onPress={() => setShowPassword((v) => !v)}
                  hitSlop={10}
                  accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                >
                  <Ionicons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={19} color={MUTED} />
                </Pressable>
              </View>
              {mode === 'login' ? (
                <Link href="/(auth)/forgot-password" asChild>
                  <Pressable hitSlop={6} style={{ alignSelf: 'flex-end' }}>
                    <Text style={st.forgot}>Forgot password?</Text>
                  </Pressable>
                </Link>
              ) : null}
              <Pressable
                onPress={onEmail}
                disabled={disabled}
                style={[st.cta, disabled && busy !== 'email' && st.dim]}
                accessibilityRole="button"
              >
                {busy === 'email' ? (
                  <ActivityIndicator color="#06140B" />
                ) : (
                  <Text style={st.ctaTxt}>{copy.cta}</Text>
                )}
              </Pressable>
            </Animated.View>
          )}

          {error ? (
            <View style={st.msgRow}>
              <Ionicons name="alert-circle" size={16} color="#FF5C5C" />
              <Text style={[st.msg, { color: '#FF8A8A' }]}>{error}</Text>
            </View>
          ) : null}
          {notice ? (
            <View style={st.msgRow}>
              <Ionicons name="mail-unread-outline" size={16} color={GREEN} />
              <Text style={[st.msg, { color: '#B8F5CF' }]}>{notice}</Text>
            </View>
          ) : null}
        </Animated.View>

        <View style={{ flex: 1, minHeight: 24 }} />

        <View style={st.footer}>
          <Text style={st.switchTxt}>
            {mode === 'register' ? 'Already have an account? ' : 'New to GoalX? '}
            <Text
              style={{ color: GREEN, fontWeight: '700' }}
              onPress={() => router.replace(mode === 'register' ? '/(auth)/login' : '/(auth)/register')}
            >
              {mode === 'register' ? 'Sign in' : 'Create account'}
            </Text>
          </Text>
          <Text style={st.legal}>
            By continuing you agree to the{' '}
            <Text style={st.legalLink} onPress={() => void Linking.openURL(TERMS_URL)}>
              Terms
            </Text>{' '}
            and{' '}
            <Text style={st.legalLink} onPress={() => void Linking.openURL(PRIVACY_POLICY_URL)}>
              Privacy Policy
            </Text>
            .
          </Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function GoogleLogo() {
  return (
    <Svg width={19} height={19} viewBox="0 0 48 48">
      <Path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <Path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <Path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <Path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </Svg>
  );
}

const st = StyleSheet.create({
  root: { flex: 1, backgroundColor: BG },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 48 },
  back: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: BORDER,
  },
  logo: { fontSize: 22, fontWeight: '800', letterSpacing: -0.5, color: '#FFFFFF' },
  header: { marginTop: 36, marginBottom: 32 },
  hero: { fontSize: 46, lineHeight: 48, color: '#FFFFFF', fontWeight: '800', letterSpacing: -0.5 },
  sub: { color: '#A0A0A8', fontSize: 16, lineHeight: 23, marginTop: 12, maxWidth: 320 },
  buttons: { gap: 12 },
  providerBtn: {
    height: 56,
    borderRadius: 28,
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  btnSpinner: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 28,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  googleBtn: { backgroundColor: SURFACE, borderWidth: 1, borderColor: BORDER },
  googleTxt: { color: '#FFFFFF', fontSize: 17, fontWeight: '600' },
  emailToggle: { backgroundColor: 'transparent', borderWidth: 1, borderColor: BORDER },
  dim: { opacity: 0.45 },
  dividerRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginVertical: 4 },
  dividerLine: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: 'rgba(255,255,255,0.18)' },
  dividerTxt: { color: MUTED, fontSize: 13, fontWeight: '600' },
  emailCard: { gap: 10 },
  field: {
    height: 54,
    borderRadius: 16,
    backgroundColor: SURFACE,
    borderWidth: 1,
    borderColor: BORDER,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    gap: 10,
  },
  input: { flex: 1, color: '#FFFFFF', fontSize: 16, height: '100%' },
  forgot: { color: GREEN, fontSize: 14, fontWeight: '600', paddingVertical: 2 },
  cta: {
    height: 56,
    borderRadius: 28,
    backgroundColor: GREEN,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
    shadowColor: GREEN,
    shadowOpacity: 0.35,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
  },
  ctaTxt: { color: '#06140B', fontWeight: '800', fontSize: 17 },
  msgRow: { flexDirection: 'row', gap: 8, alignItems: 'flex-start', marginTop: 2 },
  msg: { flex: 1, fontSize: 14, lineHeight: 20 },
  footer: { alignItems: 'center', gap: 14 },
  switchTxt: { color: '#A0A0A8', fontSize: 15, fontWeight: '500' },
  legal: { color: '#6B6B73', fontSize: 12, lineHeight: 17, textAlign: 'center', maxWidth: 300 },
  legalLink: { color: '#A0A0A8', textDecorationLine: 'underline' },
});
