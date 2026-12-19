// Dev-only preview of the onboarding intro while signed in (coachai://debug/welcome).
import WelcomeScreen from '../(onboarding)/welcome';

export default function DebugWelcome() {
  return __DEV__ ? <WelcomeScreen /> : null;
}
