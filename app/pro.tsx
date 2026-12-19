import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  Pressable,
  Platform,
  ScrollView,
  StyleSheet,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { Button } from '@/components/ui';
import {
  FREE_HOF_ENTRY_LIMIT,
  PRO_ANALYSES_PER_MONTH,
  PRO_HOF_ENTRY_LIMIT,
  PRO_MONTHLY_PRICE_LABEL,
  PRO_YEARLY_PRICE_LABEL,
} from '@/lib/entitlements';
import { FREE_TIER_ANALYSES_PER_MONTH } from '@/lib/constants';
import { useEntitlementStore, useIsPro } from '@/stores/entitlementStore';
import {
  canManageProOnThisPlatform,
  canPurchaseProOnThisPlatform,
  getProPlans,
  presentProCustomerCenter,
  purchaseProPlan,
  restoreProPurchases,
  type ProPlan,
  type ProPlanKind,
} from '@/lib/revenueCat';
import { openExternalUrl, PRIVACY_POLICY_URL, TERMS_OF_USE_URL } from '@/lib/ugcSafety';

type PaywallReason = 'analyses' | 'hof' | 'weekly' | 'default';

type Benefit = {
  icon: ComponentProps<typeof Ionicons>['name'];
  title: string;
  body: string;
  accent: string;
};

type DisplayPlan = {
  kind: ProPlanKind;
  title: string;
  subtitle: string;
  priceLabel: string;
  period: string;
  live: ProPlan | null;
};

const COMPARE: { label: string; free: string | boolean; pro: string | boolean }[] = [
  { label: 'Clip analyses / month', free: String(FREE_TIER_ANALYSES_PER_MONTH), pro: String(PRO_ANALYSES_PER_MONTH) },
  { label: 'Hall of Fame slots', free: String(FREE_HOF_ENTRY_LIMIT), pro: String(PRO_HOF_ENTRY_LIMIT) },
  { label: 'Coaching reports & drills', free: true, pro: true },
  { label: 'Weekly regimen', free: false, pro: true },
];

const YEARLY_SAVING = Math.round(
  (1 - parseFloat(PRO_YEARLY_PRICE_LABEL.replace(/[^0-9.]/g, '')) /
    (parseFloat(PRO_MONTHLY_PRICE_LABEL.replace(/[^0-9.]/g, '')) * 12)) *
    100,
);
const YEARLY_PER_MONTH = `€${(parseFloat(PRO_YEARLY_PRICE_LABEL.replace(/[^0-9.]/g, '')) / 12).toFixed(2)}`;

const PRO_GREEN = '#00C853';

const PLAN_META: Record<
  ProPlanKind,
  { title: string; subtitle: string; fallbackPrice: string; period: string }
> = {
  yearly: {
    title: 'Yearly',
    subtitle: `${YEARLY_PER_MONTH} / month, billed yearly`,
    fallbackPrice: PRO_YEARLY_PRICE_LABEL,
    period: '/ year',
  },
  monthly: {
    title: 'Monthly',
    subtitle: 'Billed every month',
    fallbackPrice: PRO_MONTHLY_PRICE_LABEL,
    period: '/ month',
  },
};

const PLAN_KINDS: ProPlanKind[] = ['yearly', 'monthly'];

function reasonCopy(reason: PaywallReason): { eyebrow: string; headline: string } {
  switch (reason) {
    case 'analyses':
      return {
        eyebrow: 'Monthly limit reached',
        headline: 'Keep the coaching coming',
      };
    case 'hof':
      return {
        eyebrow: 'Hall of Fame full',
        headline: 'Unlock more elite slots',
      };
    case 'weekly':
      return {
        eyebrow: 'Weekly regimen',
        headline: 'Unlock your full week',
      };
    default:
      return {
        eyebrow: 'GoalX Pro',
        headline: 'Get coached on\nevery clip',
      };
  }
}

function parseReason(raw: string | string[] | undefined): PaywallReason {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (value === 'analyses' || value === 'hof' || value === 'weekly') return value;
  return 'default';
}

function showNotice(title: string, message: string) {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined') window.alert(`${title}\n\n${message}`);
    return;
  }
  Alert.alert(title, message);
}

/**
 * Pro paywall / status screen.
 * Always shows Yearly + Monthly. Live store prices replace marketing fallbacks when available.
 */
export default function ProScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { reason: reasonParam, from: fromParam } = useLocalSearchParams<{
    reason?: string;
    from?: string;
  }>();
  const reason = parseReason(reasonParam);
  const fromOnboarding = (Array.isArray(fromParam) ? fromParam[0] : fromParam) === 'onboarding';
  const copy = useMemo(() => reasonCopy(reason), [reason]);
  const isPro = useIsPro();
  const lastError = useEntitlementStore((s) => s.lastError);
  const isWeb = Platform.OS === 'web';
  const canPurchase = canPurchaseProOnThisPlatform();
  const canManage = canManageProOnThisPlatform();

  const leavePaywall = useCallback(() => {
    if (fromOnboarding) {
      router.replace('/(tabs)');
      return;
    }
    if (router.canGoBack()) {
      router.back();
      return;
    }
    router.replace('/(tabs)');
  }, [fromOnboarding, router]);

  const [livePlans, setLivePlans] = useState<ProPlan[]>([]);
  const [plansLoading, setPlansLoading] = useState(canPurchase);
  const [selectedKind, setSelectedKind] = useState<ProPlanKind>('yearly');
  const [busyAction, setBusyAction] = useState<'subscribe' | 'manage' | 'restore' | null>(null);

  const loadPlans = useCallback(async () => {
    if (!canPurchase) {
      setLivePlans([]);
      setPlansLoading(false);
      return;
    }
    setPlansLoading(true);
    try {
      const next = await getProPlans();
      setLivePlans(next);
      setSelectedKind((current) => {
        if (next.some((plan) => plan.kind === current)) return current;
        return next.find((plan) => plan.kind === 'yearly')?.kind ?? next[0]?.kind ?? 'yearly';
      });
    } finally {
      setPlansLoading(false);
    }
  }, [canPurchase]);

  useEffect(() => {
    void loadPlans();
  }, [loadPlans]);

  const displayPlans: DisplayPlan[] = useMemo(
    () =>
      PLAN_KINDS.map((kind) => {
        const meta = PLAN_META[kind];
        const live = livePlans.find((plan) => plan.kind === kind) ?? null;
        return {
          kind,
          title: meta.title,
          subtitle: meta.subtitle,
          // Always show euro marketing prices. StoreKit may return a US Sandbox
          // storefront string ($3.99) even when checkout charges EUR.
          priceLabel: meta.fallbackPrice,
          period: meta.period,
          live,
        };
      }),
    [livePlans]
  );

  const selectedDisplay =
    displayPlans.find((plan) => plan.kind === selectedKind) ?? displayPlans[0];
  const selectedLive = selectedDisplay.live;

  const handleSubscribe = async () => {
    if (isWeb || !canPurchase) {
      showNotice(
        'Available on iOS and Android',
        'Subscribe in the iOS or Android app with the same account — Pro syncs here automatically.'
      );
      return;
    }

    if (!selectedLive) {
      showNotice(
        'Plans unavailable',
        'App Store plans have not loaded yet. Check your connection and try again in a moment.'
      );
      return;
    }

    setBusyAction('subscribe');
    try {
      const unlocked = await purchaseProPlan(selectedLive);
      if (unlocked) {
        showNotice('Welcome to Pro', 'Your Pro access is unlocked on this account.');
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleManage = async () => {
    if (!canManage) {
      showNotice(
        'Manage on mobile',
        'Open GoalX on iOS or Android to change or cancel your subscription.'
      );
      return;
    }
    setBusyAction('manage');
    try {
      await presentProCustomerCenter();
    } finally {
      setBusyAction(null);
    }
  };

  const handleRestore = async () => {
    if (isWeb) {
      showNotice(
        'Restore on mobile',
        'Open GoalX on iOS or Android to restore purchases for this Apple/Google account.'
      );
      return;
    }
    setBusyAction('restore');
    try {
      const result = await restoreProPurchases();
      if (result.restored) {
        showNotice('Purchases restored', 'Your Pro access is unlocked on this account.');
      } else {
        showNotice('Nothing to restore', result.message ?? 'No Pro subscription found.');
      }
    } finally {
      setBusyAction(null);
    }
  };

  const openLegal = (url: string) => {
    void openExternalUrl(url).catch(() => {
      showNotice('Could not open link', url);
    });
  };

  if (isPro) {
    return (
      <View className="flex-1 bg-background" style={{ paddingTop: insets.top }}>
        <View className="px-5 pt-2 pb-3 flex-row items-center">
          <Pressable
            onPress={leavePaywall}
            className="w-10 h-10 items-center justify-center -ml-2"
            accessibilityLabel="Go back"
          >
            <Ionicons name="chevron-back" size={24} color="#FFFFFF" />
          </Pressable>
          <Text className="text-text-primary text-lg font-semibold flex-1">GoalX Pro</Text>
        </View>
        <View className="flex-1 px-5 justify-center gap-4" style={{ paddingBottom: insets.bottom + 24 }}>
          <View
            className="rounded-[28px] overflow-hidden p-6 gap-3"
            style={{ borderWidth: 1, borderColor: 'rgba(0,200,83,0.35)' }}
          >
            <LinearGradient
              colors={['rgba(0,200,83,0.22)', 'rgba(13,13,15,0.95)']}
              style={StyleSheet.absoluteFill}
            />
            <View className="w-14 h-14 rounded-2xl bg-primary-muted items-center justify-center">
              <Ionicons name="checkmark-circle" size={32} color="#00C853" />
            </View>
            <Text className="text-text-primary text-3xl font-bold tracking-tight">You’re on Pro</Text>
            <Text className="text-text-secondary text-base leading-6">
              {PRO_ANALYSES_PER_MONTH} analyses / month · {PRO_HOF_ENTRY_LIMIT} Hall of Fame slots ·
              Weekly Regimen unlocked.
            </Text>
          </View>
          {lastError ? (
            <Text className="text-sm leading-5" style={{ color: '#FF6B8A' }}>
              {lastError}
            </Text>
          ) : null}
          {canManage ? (
            <Button
              label="Manage subscription"
              variant="secondary"
              onPress={() => void handleManage()}
              loading={busyAction === 'manage'}
              disabled={busyAction !== null}
              fullWidth
              size="lg"
            />
          ) : null}
          <Button label="Back" variant="secondary" onPress={leavePaywall} fullWidth size="lg" />
        </View>
      </View>
    );
  }

  return (
    <View style={pw.root}>
      <LinearGradient
        pointerEvents="none"
        colors={['rgba(0,200,83,0.30)', 'rgba(0,200,83,0.08)', 'transparent']}
        locations={[0, 0.35, 0.75]}
        style={[StyleSheet.absoluteFill, { height: 520 }]}
      />

      <View style={[pw.top, { paddingTop: insets.top + 6 }]}>
        <View style={{ width: 38 }} />
        <View style={pw.badge}>
          <Text style={pw.badgeTxt}>GOALX PRO</Text>
        </View>
        <Pressable onPress={leavePaywall} style={pw.round} accessibilityLabel="Close" hitSlop={8}>
          <Ionicons name="close" size={20} color="#FFFFFF" />
        </Pressable>
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 6, paddingBottom: 16 }}
        showsVerticalScrollIndicator={false}
      >
        {reason !== 'default' ? <Text style={pw.eyebrow}>{copy.eyebrow}</Text> : null}
        <Text style={pw.h1}>{copy.headline}</Text>

        <Text style={pw.lede}>
          More clips analysed, more Hall of Fame slots and your full training week.
        </Text>

        <View style={pw.table}>
          <View pointerEvents="none" style={pw.colHi} />
          <View style={pw.row}>
            <Text style={{ flex: 1 }} />
            <Text style={[pw.head, { color: '#6B6B73' }]}>FREE</Text>
            <Text style={[pw.head, { color: PRO_GREEN }]}>PRO</Text>
          </View>
          {COMPARE.map((r, i) => (
            <View key={r.label} style={[pw.row, i > 0 && pw.rowLine]}>
              <Text style={pw.rowLabel}>{r.label}</Text>
              <CompareCell value={r.free} pro={false} />
              <CompareCell value={r.pro} pro />
            </View>
          ))}
        </View>

        <View style={{ gap: 10, marginTop: 16 }}>
          {plansLoading ? <ActivityIndicator color={PRO_GREEN} style={{ marginBottom: 4 }} /> : null}
          {displayPlans.map((plan) => {
            const on = plan.kind === selectedDisplay.kind;
            return (
              <Pressable
                key={plan.kind}
                onPress={() => setSelectedKind(plan.kind)}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                style={[pw.plan, on && pw.planOn]}
              >
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <Text style={pw.planTitle}>{plan.title}</Text>
                    {plan.kind === 'yearly' && YEARLY_SAVING > 0 ? (
                      <View style={pw.tagSave}>
                        <Text style={pw.tagSaveTxt}>SAVE {YEARLY_SAVING}%</Text>
                      </View>
                    ) : null}
                  </View>
                  <Text style={pw.planPrice}>
                    {plan.priceLabel}
                    <Text style={pw.planUnit}> {plan.period}</Text>
                  </Text>
                  <Text style={pw.planSub}>{plan.subtitle}</Text>
                </View>
                <View style={[pw.radio, on && pw.radioOn]}>
                  {on ? <Ionicons name="checkmark" size={14} color="#06140B" /> : null}
                </View>
              </Pressable>
            );
          })}
        </View>

        {isWeb ? (
          <Text style={[pw.fine, { marginTop: 12 }]}>
            Subscribe on iOS or Android with the same account — Pro syncs here automatically.
          </Text>
        ) : null}
        {lastError ? <Text style={pw.error}>{lastError}</Text> : null}
      </ScrollView>

      <View style={[pw.footer, { paddingBottom: insets.bottom + 8 }]}>
        <View style={pw.assure}>
          <Ionicons name="checkmark" size={15} color={PRO_GREEN} />
          <Text style={pw.assureTxt}>Cancel anytime in your App Store settings</Text>
        </View>
        <Pressable
          onPress={() => void handleSubscribe()}
          disabled={busyAction !== null}
          style={[pw.cta, busyAction !== null && { opacity: 0.85 }]}
          accessibilityRole="button"
        >
          {busyAction === 'subscribe' ? (
            <ActivityIndicator color="#06140B" />
          ) : (
            <Text style={pw.ctaTxt}>Continue with {selectedDisplay.title}</Text>
          )}
        </Pressable>
        <Text style={pw.fine}>
          {selectedDisplay.priceLabel} {selectedDisplay.period} · Renews automatically unless cancelled at least 24
          hours before the period ends. Charged to your Apple ID.
        </Text>
        <View style={pw.links}>
          <Pressable onPress={() => openLegal(TERMS_OF_USE_URL)} hitSlop={6}>
            <Text style={pw.link}>Terms</Text>
          </Pressable>
          <Pressable onPress={() => openLegal(PRIVACY_POLICY_URL)} hitSlop={6}>
            <Text style={pw.link}>Privacy</Text>
          </Pressable>
          <Pressable onPress={() => void handleRestore()} disabled={busyAction !== null} hitSlop={6}>
            <Text style={pw.link}>{busyAction === 'restore' ? 'Restoring…' : 'Restore purchases'}</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

function CompareCell({ value, pro }: { value: string | boolean; pro: boolean }) {
  const color = pro ? PRO_GREEN : '#A0A0A8';
  return (
    <View style={pw.cell}>
      {value === true ? (
        <Ionicons name="checkmark" size={18} color={color} />
      ) : value === false ? (
        <Text style={{ color: '#4A4A52', fontWeight: '900' }}>—</Text>
      ) : (
        <Text style={{ color: pro ? PRO_GREEN : '#A0A0A8', fontWeight: '900', fontSize: 16 }}>{value}</Text>
      )}
    </View>
  );
}

const pw = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0D0D0F' },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, paddingBottom: 6 },
  round: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  badge: {
    paddingHorizontal: 14,
    height: 30,
    borderRadius: 15,
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: 'rgba(0,200,83,0.5)',
    backgroundColor: 'rgba(0,200,83,0.1)',
  },
  badgeTxt: { color: PRO_GREEN, fontWeight: '900', fontSize: 11.5, letterSpacing: 1.8 },
  eyebrow: {
    color: PRO_GREEN,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 2.2,
    textTransform: 'uppercase',
    textAlign: 'center',
    marginTop: 6,
  },
  h1: {
    color: '#FFFFFF',
    fontWeight: '900',
    fontSize: 30,
    lineHeight: 34,
    letterSpacing: -1,
    textAlign: 'center',
    marginTop: 2,
  },
  lede: { color: '#A0A0A8', fontSize: 15, lineHeight: 21, textAlign: 'center', marginTop: 10, paddingHorizontal: 6 },
  why: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  whyIc: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,200,83,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(0,200,83,0.3)',
  },
  whyTitle: { color: '#FFFFFF', fontWeight: '800', fontSize: 15.5 },
  whyBody: { color: '#8A8A92', fontWeight: '500', fontSize: 13.5, lineHeight: 18, marginTop: 2 },
  table: {
    marginTop: 22,
    paddingHorizontal: 14,
    paddingVertical: 2,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    backgroundColor: '#141417',
  },
  colHi: {
    position: 'absolute',
    top: 6,
    bottom: 6,
    right: 8,
    width: 60,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: 'rgba(0,200,83,0.6)',
    backgroundColor: 'rgba(0,200,83,0.07)',
  },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10 },
  rowLine: { borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.06)' },
  rowLabel: { flex: 1, color: '#E4E4E8', fontWeight: '700', fontSize: 14 },
  head: { width: 60, textAlign: 'center', fontWeight: '900', fontSize: 11, letterSpacing: 1 },
  cell: { width: 60, alignItems: 'center' },
  plan: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 11,
    paddingHorizontal: 16,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.08)',
    backgroundColor: 'rgba(255,255,255,0.03)',
  },
  planOn: {
    borderColor: PRO_GREEN,
    backgroundColor: 'rgba(0,200,83,0.08)',
    shadowColor: PRO_GREEN,
    shadowOpacity: 0.3,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 4 },
  },
  planTitle: { color: '#FFFFFF', fontWeight: '900', fontSize: 16 },
  planPrice: { color: '#FFFFFF', fontWeight: '900', fontSize: 22, letterSpacing: -0.6, marginTop: 2 },
  planUnit: { color: '#6B6B73', fontSize: 14, fontWeight: '700' },
  planSub: { color: '#6B6B73', fontWeight: '600', fontSize: 12.5, marginTop: 1 },
  tagSave: { paddingHorizontal: 7, paddingVertical: 3, borderRadius: 7, backgroundColor: 'rgba(0,200,83,0.16)' },
  tagSaveTxt: { color: PRO_GREEN, fontWeight: '900', fontSize: 10, letterSpacing: 0.8 },
  radio: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOn: { borderColor: PRO_GREEN, backgroundColor: PRO_GREEN },
  error: { color: '#FF6B8A', fontSize: 13, lineHeight: 18, marginTop: 12, textAlign: 'center' },
  footer: { paddingHorizontal: 20, paddingTop: 10, backgroundColor: '#0D0D0F' },
  assure: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, marginBottom: 10 },
  assureTxt: { color: '#A0A0A8', fontWeight: '700', fontSize: 13 },
  cta: {
    height: 58,
    borderRadius: 29,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: PRO_GREEN,
    shadowColor: PRO_GREEN,
    shadowOpacity: 0.4,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 6 },
  },
  ctaTxt: { color: '#06140B', fontWeight: '900', fontSize: 18 },
  fine: { color: '#5C5C64', fontWeight: '500', fontSize: 11, lineHeight: 15, textAlign: 'center', marginTop: 8 },
  links: { flexDirection: 'row', justifyContent: 'center', gap: 18, marginTop: 6 },
  link: { color: '#8A8A92', fontWeight: '700', fontSize: 12, textDecorationLine: 'underline' },
});
