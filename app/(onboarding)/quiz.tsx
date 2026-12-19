import { useState, type ReactNode, type ComponentProps } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import Animated, { FadeInDown, FadeInRight, FadeOutLeft } from 'react-native-reanimated';
import { WheelPicker, rangeWheelItems } from '@/components/profile/WheelPicker';
import {
  FEEDBACK_AREAS,
  IMPROVEMENT_GOALS,
  PLAYING_LEVELS,
  POSITIONS,
} from '@/lib/constants';
import { MAX_PLAYER_AGE, MIN_PLAYER_AGE, isExpandedProfileComplete } from '@/lib/profileUtils';
import { useProfileStore } from '@/stores/profileStore';
import type {
  FeedbackArea,
  ImprovementGoal,
  PlayerProfile,
  PlayingLevel,
  Position,
  PreferredFoot,
} from '@/types/profile';

/**
 * First-run setup: only what the analysis actually uses.
 * The full profile (club, height, style…) stays editable in Profile → Edit.
 */
const STEPS = ['name', 'age', 'position', 'foot', 'level', 'focus', 'filming'] as const;
type Step = (typeof STEPS)[number];

const GREEN = '#00C853';
const BG = '#0D0D0F';
const TEXT = '#FFFFFF';
const TEXT2 = '#A0A0A8';
const TEXT3 = '#6B6B73';
const MAX_FOCUS = 3;

type IconName = ComponentProps<typeof Ionicons>['name'];

const AGE_ITEMS = rangeWheelItems(MIN_PLAYER_AGE, MAX_PLAYER_AGE);

const LEVEL_ICONS: Record<PlayingLevel, IconName> = {
  GRASSROOTS_SCHOOL: 'school-outline',
  ACADEMY: 'trending-up-outline',
  SEMI_PRO: 'medal-outline',
  PROFESSIONAL: 'trophy-outline',
  VETERAN_SUNDAY: 'people-outline',
};

const FOCUS_ICONS: Record<FeedbackArea, IconName> = {
  FIRST_TOUCH: 'magnet-outline',
  PASSING: 'git-network-outline',
  SHOOTING: 'football-outline',
  DEFENDING: 'shield-outline',
  DRIBBLING: 'flash-outline',
  MOVEMENT: 'walk-outline',
  POSITIONING: 'locate-outline',
  DECISION_MAKING: 'bulb-outline',
  ONE_V_ONE: 'person-outline',
  FOOTBALL_IQ: 'grid-outline',
};

const FILMING_TIPS: { icon: IconName; title: string; body: string }[] = [
  {
    icon: 'scan-outline',
    title: 'Keep yourself in frame',
    body: 'Film from the side or slightly above so you’re visible the whole time.',
  },
  {
    icon: 'time-outline',
    title: '10 seconds to 5 minutes',
    body: 'A single goal or a spell of play — long enough to show your decisions.',
  },
  {
    icon: 'hand-left-outline',
    title: 'Tap yourself once',
    body: 'After uploading, you point out which player you are. GoalX follows you from there.',
  },
];

const VALID_GOALS = new Set<ImprovementGoal>(IMPROVEMENT_GOALS.map((g) => g.value));

function goalsFromFocus(focus: FeedbackArea[]): ImprovementGoal[] {
  const goals = focus
    .map((f): string => (f === 'ONE_V_ONE' ? 'DRIBBLING' : f))
    .filter((f) => VALID_GOALS.has(f as ImprovementGoal)) as ImprovementGoal[];
  return Array.from(new Set(goals));
}

export default function QuizScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const existing = useProfileStore((s) => s.profile);
  const setProfile = useProfileStore((s) => s.setProfile);
  const setHasSeenOnboarding = useProfileStore((s) => s.setHasSeenOnboarding);

  const [idx, setIdx] = useState(0);
  const [name, setName] = useState(existing?.firstName ?? '');
  const [age, setAge] = useState<string>(existing?.age ? String(existing.age) : '16');
  const [ageSkipped, setAgeSkipped] = useState(false);
  const [position, setPosition] = useState<Position | null>(existing?.mainPosition ?? null);
  const [foot, setFoot] = useState<PreferredFoot | null>(existing?.preferredFoot ?? null);
  const [level, setLevel] = useState<PlayingLevel | null>(existing?.playingLevel ?? null);
  const [focus, setFocus] = useState<FeedbackArea[]>(existing?.feedbackAreas ?? []);

  const step: Step = STEPS[idx]!;
  const questionCount = STEPS.length - 1; // the filming tips aren't a question

  const canContinue =
    step === 'name'
      ? name.trim().length >= 2
      : step === 'position'
        ? position !== null
        : step === 'foot'
          ? foot !== null
          : step === 'level'
            ? level !== null
            : step === 'focus'
              ? focus.length > 0
              : true;

  const finish = () => {
    if (!position || !foot || !level || focus.length === 0) return;
    const profile: PlayerProfile = {
      firstName: name.trim(),
      dateOfBirth: '',
      age: ageSkipped ? 0 : Number(age),
      nationality: existing?.nationality ?? '',
      countryPlayingIn: existing?.countryPlayingIn ?? '',
      yearsPlayingFootball: existing?.yearsPlayingFootball ?? -1,
      yearsInPrimaryPosition: existing?.yearsInPrimaryPosition ?? -1,
      isGoalkeeper: position === 'GOALKEEPER',
      mainPosition: position,
      secondaryPosition: null,
      preferredFoot: foot,
      playingLevel: level,
      club: existing?.club ?? null,
      clubLevel: existing?.clubLevel ?? null,
      heightCm: existing?.heightCm ?? null,
      weightKg: existing?.weightKg ?? null,
      heightDisplayUnit: existing?.heightDisplayUnit ?? 'cm',
      weightDisplayUnit: existing?.weightDisplayUnit ?? 'kg',
      playingStyle: existing?.playingStyle ?? [],
      improvementGoals: goalsFromFocus(focus),
      feedbackAreas: focus,
      isComplete: false,
      analysesUsedThisMonth: existing?.analysesUsedThisMonth ?? 0,
      analysesPeriodEnd: existing?.analysesPeriodEnd,
      updatedAt: new Date().toISOString(),
    };
    profile.isComplete = isExpandedProfileComplete(profile);
    setProfile(profile);
    setHasSeenOnboarding(true);
    router.replace('/pro?from=onboarding');
  };

  const next = () => {
    if (!canContinue) return;
    if (idx < STEPS.length - 1) setIdx(idx + 1);
    else finish();
  };
  const back = () => {
    if (idx > 0) setIdx(idx - 1);
    else if (router.canGoBack()) router.back();
  };

  const toggleFocus = (area: FeedbackArea) =>
    setFocus((cur) =>
      cur.includes(area)
        ? cur.filter((a) => a !== area)
        : cur.length >= MAX_FOCUS
          ? [...cur.slice(1), area]
          : [...cur, area],
    );

  if (step === 'filming') {
    return (
      <FilmingStep
        insets={insets}
        firstName={name.trim()}
        onBack={back}
        onDone={finish}
      />
    );
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[st.root, { paddingTop: insets.top }]}
    >
      <LinearGradient
        pointerEvents="none"
        colors={['rgba(0,200,83,0.14)', 'transparent']}
        locations={[0, 0.45]}
        style={StyleSheet.absoluteFill}
      />

      <View style={st.header}>
        <Pressable onPress={back} style={st.backBtn} accessibilityLabel="Back" hitSlop={6}>
          <Ionicons name="chevron-back" size={22} color={TEXT} />
        </Pressable>
        <Text style={st.headerTitle}>Set up your coach</Text>
        <View style={{ width: 40 }} />
      </View>

      <View style={st.progressWrap}>
        <View style={st.rowBetween}>
          <Text style={st.stepTxt}>
            STEP {idx + 1} OF {questionCount}
          </Text>
          <Text style={st.stepTxt}>{Math.round(((idx + 1) / questionCount) * 100)}%</Text>
        </View>
        <View style={st.track}>
          <View style={[st.trackFill, { width: `${((idx + 1) / questionCount) * 100}%` }]} />
        </View>
      </View>

      <ScrollView
        contentContainerStyle={{ padding: 18, paddingBottom: 40 }}
        keyboardShouldPersistTaps="handled"
        scrollEnabled={step !== 'age'}
      >
        <Animated.View key={step} entering={FadeInRight.duration(340)} exiting={FadeOutLeft.duration(180)}>
          {step === 'name' && (
            <Q title="What should we call you?" sub="Your coach will use it in your reports.">
              <TextInput
                autoFocus
                value={name}
                onChangeText={setName}
                placeholder="First name"
                placeholderTextColor={TEXT3}
                style={st.input}
                autoCapitalize="words"
                autoCorrect={false}
                returnKeyType="next"
                onSubmitEditing={next}
              />
            </Q>
          )}

          {step === 'age' && (
            <Q title="How old are you?" sub="So feedback matches where you are in your football.">
              <Text style={st.bigNumber}>{ageSkipped ? '—' : age}</Text>
              <View style={{ opacity: ageSkipped ? 0.35 : 1 }}>
                <WheelPicker
                  items={AGE_ITEMS}
                  value={age}
                  onChange={(v) => {
                    setAge(v);
                    setAgeSkipped(false);
                  }}
                  suffix="years"
                />
              </View>
              <Pressable
                onPress={() => {
                  setAgeSkipped(true);
                  setIdx(idx + 1);
                }}
                hitSlop={8}
                style={{ alignSelf: 'center', marginTop: 10 }}
              >
                <Text style={st.skip}>Prefer not to say</Text>
              </Pressable>
            </Q>
          )}

          {step === 'position' && (
            <Q title="Where do you play?" sub="Your clips are judged against what your position demands.">
              <View style={st.grid}>
                {POSITIONS.map((p, i) => (
                  <Tile
                    key={p.value}
                    i={i}
                    icon={p.icon}
                    label={p.label}
                    on={position === p.value}
                    onPress={() => setPosition(p.value)}
                  />
                ))}
              </View>
            </Q>
          )}

          {step === 'foot' && (
            <Q title="Which is your strong foot?" sub="It changes how your finishing and passing are read.">
              <View style={{ flexDirection: 'row', gap: 12 }}>
                {(
                  [
                    ['LEFT', 'Left'],
                    ['BOTH', 'Both'],
                    ['RIGHT', 'Right'],
                  ] as [PreferredFoot, string][]
                ).map(([value, label], i) => (
                  <Animated.View key={value} entering={FadeInDown.delay(i * 45).duration(380)} style={{ flex: 1 }}>
                    <Pressable
                      onPress={() => setFoot(value)}
                      style={[st.footCard, foot === value && st.optionOn]}
                      accessibilityRole="button"
                      accessibilityState={{ selected: foot === value }}
                    >
                      <View style={{ transform: [{ scaleX: value === 'RIGHT' ? -1 : 1 }] }}>
                        <Text style={{ fontSize: 34 }}>{value === 'BOTH' ? '👣' : '🦶'}</Text>
                      </View>
                      <Text style={[st.footLabel, foot === value && { color: GREEN }]}>{label}</Text>
                    </Pressable>
                  </Animated.View>
                ))}
              </View>
            </Q>
          )}

          {step === 'level' && (
            <Q title="What level do you play at?" sub="We set the bar for your scores from this.">
              <View style={{ gap: 10 }}>
                {PLAYING_LEVELS.map((l, i) => (
                  <Option
                    key={l.value}
                    i={i}
                    icon={LEVEL_ICONS[l.value]}
                    title={l.label}
                    desc={l.description}
                    on={level === l.value}
                    onPress={() => setLevel(l.value)}
                  />
                ))}
              </View>
            </Q>
          )}

          {step === 'focus' && (
            <Q
              title="What should we watch for?"
              sub={`Pick up to ${MAX_FOCUS}. Your reports go deeper on these.`}
              pill={`${focus.length} / ${MAX_FOCUS} PICKED`}
            >
              <View style={st.grid}>
                {FEEDBACK_AREAS.map((a, i) => (
                  <Tile
                    key={a.value}
                    i={i}
                    icon={FOCUS_ICONS[a.value]}
                    label={a.label}
                    on={focus.includes(a.value)}
                    onPress={() => toggleFocus(a.value)}
                  />
                ))}
              </View>
            </Q>
          )}
        </Animated.View>
      </ScrollView>

      <View style={[st.footer, { paddingBottom: insets.bottom + 12 }]}>
        <Pressable
          onPress={next}
          disabled={!canContinue}
          style={[st.cta, !canContinue && { opacity: 0.4 }]}
          accessibilityRole="button"
        >
          <Text style={st.ctaTxt}>Continue</Text>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

function FilmingStep({
  insets,
  firstName,
  onBack,
  onDone,
}: {
  insets: { top: number; bottom: number };
  firstName: string;
  onBack: () => void;
  onDone: () => void;
}) {
  return (
    <View style={[st.root, { paddingTop: insets.top, paddingBottom: insets.bottom + 12 }]}>
      <LinearGradient
        pointerEvents="none"
        colors={['rgba(0,200,83,0.28)', 'rgba(0,200,83,0.06)', 'transparent']}
        locations={[0, 0.35, 0.7]}
        style={StyleSheet.absoluteFill}
      />
      <View style={st.header}>
        <Pressable onPress={onBack} style={st.backBtn} accessibilityLabel="Back" hitSlop={6}>
          <Ionicons name="chevron-back" size={22} color={TEXT} />
        </Pressable>
        <View />
        <View style={{ width: 40 }} />
      </View>

      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', paddingHorizontal: 22 }}>
        <Animated.View entering={FadeInDown.duration(450)} style={st.filmBadge}>
          <Ionicons name="videocam" size={30} color={GREEN} />
        </Animated.View>
        <Animated.Text entering={FadeInDown.duration(450).delay(60)} style={st.eyebrow}>
          {firstName ? `You’re set, ${firstName}` : 'You’re set'}
        </Animated.Text>
        <Animated.Text entering={FadeInDown.duration(450).delay(100)} style={st.filmTitle}>
          How to film a clip{'\n'}
          <Text style={{ color: GREEN }}>GoalX can read</Text>
        </Animated.Text>

        <View style={{ gap: 12, marginTop: 26 }}>
          {FILMING_TIPS.map((tip, i) => (
            <Animated.View key={tip.title} entering={FadeInDown.duration(420).delay(180 + i * 80)} style={st.tip}>
              <View style={st.tipIcon}>
                <Ionicons name={tip.icon} size={20} color={GREEN} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={st.tipTitle}>{tip.title}</Text>
                <Text style={st.tipBody}>{tip.body}</Text>
              </View>
            </Animated.View>
          ))}
        </View>
      </ScrollView>

      <View style={{ paddingHorizontal: 20, paddingTop: 12 }}>
        <Pressable onPress={onDone} style={st.cta} accessibilityRole="button">
          <Text style={st.ctaTxt}>Got it</Text>
        </Pressable>
      </View>
    </View>
  );
}

function Q({ title, sub, pill, children }: { title: string; sub?: string; pill?: string; children: ReactNode }) {
  return (
    <View style={{ gap: 10 }}>
      {pill ? (
        <View style={st.pill}>
          <Text style={st.pillTxt}>{pill}</Text>
        </View>
      ) : null}
      <Text style={st.qTitle}>{title}</Text>
      {sub ? <Text style={st.qSub}>{sub}</Text> : <View style={{ height: 6 }} />}
      {children}
    </View>
  );
}

function Option({
  icon,
  title,
  desc,
  on,
  onPress,
  i,
}: {
  icon: IconName;
  title: string;
  desc: string;
  on: boolean;
  onPress: () => void;
  i: number;
}) {
  return (
    <Animated.View entering={FadeInDown.delay(i * 45).duration(380)}>
      <Pressable
        onPress={onPress}
        style={[st.option, on && st.optionOn]}
        accessibilityRole="button"
        accessibilityState={{ selected: on }}
      >
        <View style={[st.optIcon, on && { backgroundColor: 'rgba(0,200,83,0.16)' }]}>
          <Ionicons name={icon} size={20} color={on ? GREEN : TEXT} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={st.optTitle}>{title}</Text>
          <Text style={st.optDesc}>{desc}</Text>
        </View>
        {on ? <Ionicons name="checkmark-circle" size={22} color={GREEN} /> : null}
      </Pressable>
    </Animated.View>
  );
}

function Tile({
  icon,
  label,
  on,
  onPress,
  i,
}: {
  icon: IconName;
  label: string;
  on: boolean;
  onPress: () => void;
  i: number;
}) {
  return (
    <Animated.View entering={FadeInDown.delay(i * 35).duration(360)} style={{ width: '48.5%' }}>
      <Pressable
        onPress={onPress}
        style={[st.tile, on && st.optionOn]}
        accessibilityRole="button"
        accessibilityState={{ selected: on }}
      >
        <Ionicons name={icon} size={20} color={on ? GREEN : TEXT2} />
        <Text style={[st.tileTxt, on && { color: TEXT }]} numberOfLines={2}>
          {label}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

const st = StyleSheet.create({
  root: { flex: 1, backgroundColor: BG },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    height: 56,
  },
  headerTitle: { color: TEXT, fontSize: 17, fontWeight: '700' },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  progressWrap: {
    paddingHorizontal: 18,
    paddingVertical: 12,
    gap: 9,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: 'rgba(0,200,83,0.12)',
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  stepTxt: { color: GREEN, fontWeight: '800', fontSize: 11, letterSpacing: 1.8 },
  track: { height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.08)', overflow: 'hidden' },
  trackFill: { height: 6, borderRadius: 3, backgroundColor: GREEN },
  qTitle: {
    fontSize: 25,
    lineHeight: 30,
    fontWeight: '800',
    letterSpacing: -0.6,
    color: TEXT,
    textAlign: 'center',
    marginTop: 8,
  },
  qSub: { fontSize: 15, lineHeight: 21, color: TEXT2, textAlign: 'center', marginBottom: 8 },
  pill: {
    alignSelf: 'center',
    borderWidth: 1,
    borderColor: 'rgba(0,200,83,0.3)',
    backgroundColor: 'rgba(0,200,83,0.08)',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  pillTxt: { color: GREEN, fontWeight: '900', fontSize: 11, letterSpacing: 2 },
  input: {
    backgroundColor: '#1A1A1E',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    color: TEXT,
    fontSize: 22,
    fontWeight: '800',
    paddingHorizontal: 18,
    paddingVertical: 18,
    textAlign: 'center',
  },
  bigNumber: {
    color: TEXT,
    fontSize: 72,
    lineHeight: 76,
    fontWeight: '900',
    letterSpacing: -3,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  skip: { color: TEXT3, fontWeight: '700', fontSize: 14 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 },
  tile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 58,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    backgroundColor: 'rgba(255,255,255,0.03)',
  },
  tileTxt: { flex: 1, color: TEXT2, fontSize: 14.5, fontWeight: '700' },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 15,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    backgroundColor: 'rgba(255,255,255,0.03)',
  },
  optionOn: {
    borderColor: GREEN,
    backgroundColor: 'rgba(0,200,83,0.08)',
    shadowColor: GREEN,
    shadowOpacity: 0.25,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 0 },
  },
  optIcon: {
    width: 44,
    height: 44,
    borderRadius: 13,
    backgroundColor: '#242428',
    alignItems: 'center',
    justifyContent: 'center',
  },
  optTitle: { color: TEXT, fontSize: 16, fontWeight: '800' },
  optDesc: { color: TEXT2, fontSize: 13, lineHeight: 18, marginTop: 2 },
  footCard: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    height: 130,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    backgroundColor: 'rgba(255,255,255,0.03)',
  },
  footLabel: { color: TEXT, fontSize: 16, fontWeight: '800' },
  footer: {
    paddingHorizontal: 20,
    paddingTop: 12,
    borderTopWidth: 1,
    borderColor: 'rgba(0,200,83,0.12)',
    backgroundColor: BG,
  },
  cta: {
    height: 58,
    borderRadius: 29,
    backgroundColor: GREEN,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: GREEN,
    shadowOpacity: 0.4,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 6 },
  },
  ctaTxt: { color: '#06140B', fontWeight: '900', fontSize: 18 },
  filmBadge: {
    alignSelf: 'center',
    width: 72,
    height: 72,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,200,83,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(0,200,83,0.35)',
    marginBottom: 18,
  },
  eyebrow: {
    color: GREEN,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 2.6,
    textTransform: 'uppercase',
    textAlign: 'center',
  },
  filmTitle: {
    color: TEXT,
    fontSize: 32,
    lineHeight: 37,
    fontWeight: '900',
    letterSpacing: -1,
    textAlign: 'center',
    marginTop: 10,
  },
  tip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 15,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    backgroundColor: 'rgba(255,255,255,0.03)',
  },
  tipIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,200,83,0.12)',
  },
  tipTitle: { color: TEXT, fontSize: 16, fontWeight: '800' },
  tipBody: { color: TEXT2, fontSize: 13.5, lineHeight: 19, marginTop: 2 },
});
