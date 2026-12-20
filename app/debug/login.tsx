import { AuthScreen } from '@/components/auth/AuthScreen';

/** Dev-only preview of the login screen while signed in. */
export default function DebugLoginScreen() {
  if (!__DEV__) return null;
  return <AuthScreen mode="login" />;
}
