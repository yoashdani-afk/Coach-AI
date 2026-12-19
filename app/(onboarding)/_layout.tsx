import { Stack } from 'expo-router';

export default function OnboardingLayout() {
  return (
    <Stack screenOptions={{ headerShown: false, animation: 'fade' }}>
      <Stack.Screen name="welcome" />
      <Stack.Screen name="quiz" options={{ animation: 'slide_from_right', gestureEnabled: false }} />
      <Stack.Screen name="setup" options={{ animation: 'slide_from_right', gestureEnabled: false }} />
    </Stack>
  );
}
