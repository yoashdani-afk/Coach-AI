import { Platform } from 'react-native';
import * as AppleAuthentication from 'expo-apple-authentication';
import * as Crypto from 'expo-crypto';
import * as WebBrowser from 'expo-web-browser';
import { getSupabase } from '@/lib/supabase';

WebBrowser.maybeCompleteAuthSession();

/** Where Supabase sends the browser back after Google sign-in (must be in Supabase's redirect allow-list). */
const OAUTH_REDIRECT = 'coachai://auth/callback';

/** Thrown when the player closes the Apple/Google sheet. Callers should stay silent. */
export class AuthCancelledError extends Error {
  constructor() {
    super('Sign-in cancelled');
  }
}

export async function isAppleSignInAvailable(): Promise<boolean> {
  if (Platform.OS !== 'ios') return false;
  try {
    return await AppleAuthentication.isAvailableAsync();
  } catch {
    return false;
  }
}

/** Native Sign in with Apple → Supabase session. Returns the given name if Apple shared it. */
export async function signInWithApple(): Promise<{ firstName: string | null }> {
  const rawNonce = Crypto.randomUUID();
  const hashedNonce = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, rawNonce);

  let credential: AppleAuthentication.AppleAuthenticationCredential;
  try {
    credential = await AppleAuthentication.signInAsync({
      requestedScopes: [
        AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
        AppleAuthentication.AppleAuthenticationScope.EMAIL,
      ],
      nonce: hashedNonce,
    });
  } catch (error) {
    if ((error as { code?: string }).code === 'ERR_REQUEST_CANCELED') throw new AuthCancelledError();
    throw error;
  }

  if (!credential.identityToken) throw new Error('Apple did not return a sign-in token. Try again.');

  const supabase = getSupabase();
  const { error } = await supabase.auth.signInWithIdToken({
    provider: 'apple',
    token: credential.identityToken,
    nonce: rawNonce,
  });
  if (error) throw error;

  // Apple only shares the name on the very first sign-in, so keep it.
  const firstName = credential.fullName?.givenName?.trim() || null;
  if (firstName) {
    const fullName = [firstName, credential.fullName?.familyName?.trim()].filter(Boolean).join(' ');
    void supabase.auth.updateUser({ data: { full_name: fullName, given_name: firstName } });
  }
  return { firstName };
}

function readParams(url: string): URLSearchParams {
  const params = new URLSearchParams();
  const [beforeHash, hash = ''] = url.split('#');
  const query = beforeHash?.split('?')[1] ?? '';
  for (const part of [query, hash]) {
    new URLSearchParams(part).forEach((value, key) => params.set(key, value));
  }
  return params;
}

/** Google sign-in through Supabase in a secure in-app browser sheet → Supabase session. */
export async function signInWithGoogle(): Promise<void> {
  const supabase = getSupabase();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: OAUTH_REDIRECT,
      skipBrowserRedirect: true,
      queryParams: { prompt: 'select_account' },
    },
  });
  if (error) throw error;
  if (!data?.url) throw new Error('Could not start Google sign-in. Try again.');

  const result = await WebBrowser.openAuthSessionAsync(data.url, OAUTH_REDIRECT);
  if (result.type !== 'success') throw new AuthCancelledError();

  const params = readParams(result.url);
  const authError = params.get('error_description') ?? params.get('error');
  if (authError) throw new Error(authError.replace(/\+/g, ' '));

  const code = params.get('code');
  if (code) {
    const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
    if (exchangeError) throw exchangeError;
    return;
  }

  const accessToken = params.get('access_token');
  const refreshToken = params.get('refresh_token');
  if (!accessToken || !refreshToken) throw new Error('Google sign-in did not complete. Try again.');
  const { error: sessionError } = await supabase.auth.setSession({
    access_token: accessToken,
    refresh_token: refreshToken,
  });
  if (sessionError) throw sessionError;
}

/** Turns provider errors into something a player can act on. */
export function friendlyAuthError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error ?? '');
  if (/provider is not enabled|unsupported provider/i.test(message)) {
    return 'This sign-in option isn’t available yet. Use email for now.';
  }
  if (/authorization attempt failed/i.test(message)) {
    return 'Apple sign-in didn’t work. Check you’re signed in to your Apple Account in Settings, or use another option.';
  }
  if (/invalid login credentials/i.test(message)) return 'Wrong email or password.';
  if (/already registered|already exists/i.test(message)) {
    return 'That email already has an account. Sign in instead.';
  }
  if (/network|fetch/i.test(message)) return 'No connection. Check your internet and try again.';
  return message || 'Something went wrong. Try again.';
}
