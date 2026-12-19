// Dev-only preview of the setup quiz while signed in (coachai://debug/quiz).
// Finishing it saves the profile, exactly like the real flow.
import QuizScreen from '../(onboarding)/quiz';

export default function DebugQuiz() {
  return __DEV__ ? <QuizScreen /> : null;
}
