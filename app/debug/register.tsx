import { AuthScreen } from '@/components/auth/AuthScreen';

/** Dev-only preview of the register screen while signed in. */
export default function DebugRegisterScreen() {
  if (!__DEV__) return null;
  return <AuthScreen mode="register" />;
}
