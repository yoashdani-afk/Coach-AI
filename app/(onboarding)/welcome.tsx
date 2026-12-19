import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useFonts } from 'expo-font';
import {
  BarlowCondensed_600SemiBold,
  BarlowCondensed_700Bold,
} from '@expo-google-fonts/barlow-condensed';
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  FadeOut,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import {
  WelcomeSlideStage,
  useWelcomeReducedMotion,
  WELCOME_CORAL,
  WELCOME_DISPLAY_FONT,
  WELCOME_GOLD,
  WELCOME_GREEN,
  type WelcomeSlideId,
} from '@/components/onboarding/WelcomeSlides';
import { useProfileStore } from '@/stores/profileStore';

/** Story-style intro: one idea per slide, auto-advancing, tap left/right to scrub. */
const SLIDES: {
  id: WelcomeSlideId;
  eyebrow: string;
  a: string;
  b: string;
  sub: string;
  accent: string;
}[] = [
  {
    id: 'analysis',
    eyebrow: 'Upload a clip',
    a: 'Film it. Upload it.',
    b: 'Get it rated.',
    sub: 'Score your best goals, or break down a whole performance.',
    accent: WELCOME_GOLD,
  },
  {
    id: 'training',
    eyebrow: 'Honest coaching',
    a: 'Every weakness,',
    b: 'matched to drills.',
    sub: 'Your report points straight at the drills that fix it.',
    accent: WELCOME_GREEN,
  },
  {
    id: 'sessions',
    eyebrow: 'Train smarter',
    a: 'Sessions built',
    b: 'around your week.',
    sub: 'A session for today, or a full week around your games.',
    accent: WELCOME_CORAL,
  },
];

const DURATION = 4800;

export default function WelcomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const setHasSeenOnboarding = useProfileStore((s) => s.setHasSeenOnboarding);
  const reducedMotion = useWelcomeReducedMotion();
  const [i, setI] = useState(0);
  const prog = useSharedValue(0);
  const [fontsLoaded] = useFonts({ BarlowCondensed_600SemiBold, BarlowCondensed_700Bold });

  const go = (n: number) => setI((n + SLIDES.length) % SLIDES.length);

  useEffect(() => {
    cancelAnimation(prog);
    prog.value = 0;
    if (reducedMotion) return;
    prog.value = withTiming(1, { duration: DURATION, easing: Easing.linear });
    const t = setTimeout(() => setI((x) => (x + 1) % SLIDES.length), DURATION);
    return () => clearTimeout(t);
  }, [i, prog, reducedMotion]);

  const slide = SLIDES[i]!;

  const start = () => {
    setHasSeenOnboarding(true);
    router.push('/(auth)/register');
  };

  if (!fontsLoaded) {
    return (
      <View style={[st.root, { alignItems: 'center', justifyContent: 'center' }]}>
        <ActivityIndicator color={WELCOME_GREEN} size="large" />
      </View>
    );
  }

  return (
    <View style={[st.root, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 12 }]}>
      <Animated.View
        key={`g${i}`}
        entering={FadeIn.duration(900)}
        exiting={FadeOut.duration(500)}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      >
        <LinearGradient
          colors={[`${slide.accent}40`, `${slide.accent}10`, 'transparent']}
          locations={[0, 0.35, 0.7]}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>

      <View style={st.top}>
        <Text style={st.logo}>
          Goal<Text style={{ color: WELCOME_GREEN }}>X</Text>
        </Text>
        <View style={st.badge}>
          <Ionicons name="football" size={14} color={WELCOME_GREEN} />
          <Text style={st.badgeTxt}>AI football coach</Text>
        </View>
      </View>

      <View style={st.heroArea}>
        <Animated.View
          key={i}
          entering={FadeIn.duration(450)}
          exiting={FadeOut.duration(250)}
          style={{ flex: 1 }}
        >
          <WelcomeSlideStage slideId={slide.id} active reducedMotion={reducedMotion} />
        </Animated.View>
        <Pressable
          style={[st.tapZone, { left: 0 }]}
          onPress={() => go(i - 1)}
          accessibilityLabel="Previous"
        />
        <Pressable
          style={[st.tapZone, { right: 0 }]}
          onPress={() => go(i + 1)}
          accessibilityLabel="Next"
        />
      </View>

      <View style={st.bars}>
        {SLIDES.map((s, k) => (
          <StoryBar
            key={s.id}
            state={k < i ? 'done' : k > i ? 'todo' : reducedMotion ? 'done' : 'active'}
            prog={prog}
          />
        ))}
      </View>

      <View style={st.copy}>
        <Animated.Text key={`e${i}`} entering={FadeInDown.duration(420)} style={[st.eyebrow, { color: slide.accent }]}>
          {slide.eyebrow}
        </Animated.Text>
        <Animated.Text key={`h${i}`} entering={FadeInDown.duration(480).delay(60)} style={st.hero}>
          {slide.a}
          {'\n'}
          <Text style={{ color: WELCOME_GREEN }}>{slide.b}</Text>
        </Animated.Text>
        <Animated.Text key={`s${i}`} entering={FadeInDown.duration(480).delay(120)} style={st.sub}>
          {slide.sub}
        </Animated.Text>
      </View>

      <View style={{ paddingHorizontal: 20, gap: 6 }}>
        <Pressable onPress={start} style={st.cta} accessibilityRole="button">
          <Text style={st.ctaTxt}>Get started</Text>
          <Ionicons name="chevron-forward" size={20} color="#06140B" />
        </Pressable>
        <Pressable
          onPress={() => {
            setHasSeenOnboarding(true);
            router.push('/(auth)/login');
          }}
          hitSlop={6}
          style={st.secondary}
          accessibilityRole="button"
        >
          <Text style={st.secondaryTxt}>
            Already have an account? <Text style={{ color: WELCOME_GREEN }}>Sign in</Text>
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

function StoryBar({ state, prog }: { state: 'done' | 'todo' | 'active'; prog: SharedValue<number> }) {
  const fill = useAnimatedStyle(() => ({
    width: `${(state === 'done' ? 1 : state === 'todo' ? 0 : prog.value) * 100}%`,
  }));
  return (
    <View style={st.bar}>
      <Animated.View style={[st.barFill, fill]} />
    </View>
  );
}

const st = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0D0D0F' },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    height: 48,
  },
  logo: { fontSize: 26, fontWeight: '800', letterSpacing: -0.6, color: '#FFFFFF' },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
    backgroundColor: 'rgba(255,255,255,0.04)',
  },
  badgeTxt: { color: '#C8C8CE', fontWeight: '700', fontSize: 13 },
  heroArea: { flex: 1, overflow: 'hidden' },
  tapZone: { position: 'absolute', top: 0, bottom: 0, width: '30%' },
  bars: { flexDirection: 'row', gap: 6, alignSelf: 'center', width: 180, marginTop: 10, marginBottom: 16 },
  bar: { flex: 1, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.14)', overflow: 'hidden' },
  barFill: { height: 4, borderRadius: 2, backgroundColor: WELCOME_GREEN },
  copy: { paddingHorizontal: 24, marginBottom: 16, minHeight: 150 },
  eyebrow: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 2.6,
    textTransform: 'uppercase',
    textAlign: 'center',
  },
  hero: {
    fontFamily: WELCOME_DISPLAY_FONT,
    fontSize: 40,
    lineHeight: 42,
    color: '#FFFFFF',
    letterSpacing: -0.5,
    textAlign: 'center',
    marginTop: 10,
  },
  sub: {
    color: '#A0A0A8',
    fontSize: 16,
    lineHeight: 23,
    textAlign: 'center',
    marginTop: 12,
    paddingHorizontal: 8,
  },
  cta: {
    height: 58,
    borderRadius: 29,
    backgroundColor: WELCOME_GREEN,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    shadowColor: WELCOME_GREEN,
    shadowOpacity: 0.4,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 6 },
  },
  ctaTxt: { color: '#06140B', fontWeight: '900', fontSize: 18 },
  secondary: { height: 44, alignItems: 'center', justifyContent: 'center' },
  secondaryTxt: { color: '#A0A0A8', fontWeight: '600', fontSize: 15 },
});
