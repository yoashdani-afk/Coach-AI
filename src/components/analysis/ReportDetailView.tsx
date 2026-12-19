import { ScrollView, View, Text } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { CategoryScoreList } from '@/components/analysis/CategoryScoreList';
import { VideoPreview } from '@/components/analysis/VideoPreview';
import { Button, Card } from '@/components/ui';
import { labelForAnalysisMode } from '@/lib/constants';
import { formatReportDate } from '@/lib/format';
import {
  mapPerformanceImprovementToSkill,
  performanceImprovementToSessionTarget,
} from '@/lib/performanceImprovementMapping';
import { reportSourceLabel, reportOverallScoreLabel, isGeminiAnalysedReport, resolveReportSource } from '@/lib/reportSource';
import { useImproveSessionDraftStore } from '@/stores/improveSessionDraftStore';
import type { CoachingReport } from '@/types/analysis';

interface ReportDetailViewProps {
  report: CoachingReport;
  bottomPadding?: number;
  footer?: React.ReactNode;
}

export function ReportDetailView({ report, bottomPadding = 24, footer }: ReportDetailViewProps) {
  const clipLabel = report.clip.fileName ?? 'Selected clip';
  const source = resolveReportSource(report);
  const sourceLabel = reportSourceLabel(report);
  const clipUri = report.clip?.uri ?? '';

  return (
    <ScrollView
      contentContainerStyle={{ paddingBottom: bottomPadding, gap: 16 }}
      showsVerticalScrollIndicator={false}
    >
      <View className="gap-2">
        <Text className="text-text-muted text-xs uppercase tracking-wider px-1">Your clip</Text>
        <VideoPreview uri={clipUri} />
      </View>

      <View
        className={`rounded-xl px-4 py-3 gap-1 border ${
          source === 'gemini'
            ? 'bg-primary-muted border-primary/30'
            : 'bg-surface-elevated border-border'
        }`}
      >
        <View className="flex-row items-center gap-2">
          <Ionicons
            name={source === 'gemini' ? 'videocam-outline' : 'flask-outline'}
            size={18}
            color={source === 'gemini' ? '#00C853' : '#9E9E9E'}
          />
          <Text className="text-text-secondary text-sm flex-1 leading-5">{sourceLabel}</Text>
        </View>
        {source === 'demo' && report.analysisFallbackReason ? (
          <Text className="text-text-muted text-xs leading-4 pl-[26px]">
            Reason: {report.analysisFallbackReason}
          </Text>
        ) : null}
      </View>

      <Card variant="elevated" className="gap-3">
        <Text className="text-text-muted text-xs uppercase tracking-wider">
          {labelForAnalysisMode(report.mode)}
        </Text>
        <Text className="text-text-primary text-lg font-semibold leading-6">{report.title}</Text>
        <Text className="text-text-muted text-sm">
          {formatReportDate(report.createdAt)} · {clipLabel}
        </Text>
        {report.analysedPlayer ? (
          <View className="flex-row gap-2 bg-surface rounded-xl p-3 mt-1">
            <Ionicons name="person-circle-outline" size={18} color="#00C853" style={{ marginTop: 1 }} />
            <View className="flex-1 gap-0.5">
              <Text className="text-text-secondary text-sm leading-5">
                <Text className="text-text-primary font-semibold">Analysed: </Text>
                {report.analysedPlayer}
              </Text>
              <Text className="text-text-muted text-xs leading-4">
                Not you? Analyse the clip again and tap yourself in a clearer frame.
              </Text>
            </View>
          </View>
        ) : null}
        {report.mode === 'COACH_ME' && report.context ? (
          <View className="bg-surface rounded-xl p-3 mt-1">
            <Text className="text-text-muted text-xs uppercase tracking-wider mb-1">Your context</Text>
            <Text className="text-text-secondary text-sm leading-5">{report.context}</Text>
          </View>
        ) : null}
      </Card>

      {report.mode === 'COACH_ME' ? <CoachMeSections report={report} /> : null}
      {report.mode === 'PERFORMANCE' ? <PerformanceSections report={report} /> : null}
      {report.mode === 'GOAL' ? <GoalSections report={report} /> : null}

      <Text className="text-text-muted text-xs leading-5 px-1">
        AI analysis is generated automatically and may occasionally misread fast or unclear
        footage.
      </Text>

      {footer}
    </ScrollView>
  );
}

function CoachMeSections({ report }: { report: Extract<CoachingReport, { mode: 'COACH_ME' }> }) {
  return (
    <>
      <ReportSection title="Verdict">
        <Card variant="outlined" className="bg-primary-muted/20 border-primary/20">
          <Text className="text-text-primary text-base leading-6 font-medium">{report.verdict}</Text>
        </Card>
      </ReportSection>

      <ReportSection title="What you did well">
        {report.didWell.map((item, i) => (
          <BulletItem key={i} text={item} variant="positive" />
        ))}
      </ReportSection>

      <ReportSection title="What could improve">
        {report.couldImprove.map((item, i) => (
          <BulletItem key={i} text={item} variant="negative" />
        ))}
      </ReportSection>

      <ReportSection title="Better option">
        <Text className="text-text-secondary text-base leading-6">{report.betterOption}</Text>
      </ReportSection>

      <ReportSection title="Training takeaway">
        <Card variant="outlined" className="bg-surface-elevated/50">
          <Text className="text-text-primary text-base leading-6">{report.trainingTakeaway}</Text>
        </Card>
      </ReportSection>
    </>
  );
}

function PerformanceSections({
  report,
}: {
  report: Extract<CoachingReport, { mode: 'PERFORMANCE' }>;
}) {
  const router = useRouter();
  const resetDraft = useImproveSessionDraftStore((s) => s.resetDraft);
  const setTarget = useImproveSessionDraftStore((s) => s.setTarget);
  const aiAnalysed = isGeminiAnalysedReport(report);

  const primaryArea = report.primaryImprovementArea ?? null;
  const primaryReasoning = report.primaryImprovementReasoning ?? null;
  const mappedSkill = primaryArea ? mapPerformanceImprovementToSkill(primaryArea) : null;

  const openImproveSession = () => {
    if (!primaryArea) return;
    const target = performanceImprovementToSessionTarget(primaryArea);
    if (!target) return;
    resetDraft();
    setTarget(target);
    router.push('/improve/session?lockedTarget=1');
  };

  const trainingSteps =
    report.trainingSteps && report.trainingSteps.length > 0
      ? report.trainingSteps
      : [report.trainingRecommendation];
  const showBiggestImprovement = !(primaryArea && mappedSkill);

  return (
    <>
      {report.coachSummary ? (
        <ReportSection title="Coach's summary">
          <Text className="text-text-primary text-base leading-6">{report.coachSummary}</Text>
        </ReportSection>
      ) : null}

      <ReportSection title="Category scores">
        <CategoryScoreList
          categories={report.categories}
          showOverall
          overallScore={report.overallScore}
          overallLabel={reportOverallScoreLabel(report)}
          isAiAnalysed={aiAnalysed}
        />
      </ReportSection>

      <NarrativeSection title="What Happened" text={report.whatHappened} />
      <NarrativeSection title="Why It Mattered" text={report.whyItMattered} />

      <ReportSection title="Top strength">
        <Card variant="outlined" className="bg-primary-muted/20 border-primary/20">
          <Text className="text-text-primary text-base leading-6">{report.topStrength}</Text>
        </Card>
      </ReportSection>

      <ReportSection title="Focus next">
        {primaryArea && mappedSkill ? (
          <Card variant="outlined" className="gap-4">
            <View className="gap-1">
              <Text className="text-text-muted text-xs uppercase tracking-wider">
                Primary improvement area
              </Text>
              <Text className="text-text-primary text-lg font-semibold">{primaryArea}</Text>
            </View>
            {primaryReasoning ? (
              <Text className="text-text-secondary text-base leading-6">{primaryReasoning}</Text>
            ) : null}
            <Button
              label={`Improve ${primaryArea}`}
              onPress={openImproveSession}
              fullWidth
            />
          </Card>
        ) : (
          <Card variant="outlined" className="bg-primary-muted/20 border-primary/20 gap-2">
            <Text className="text-text-primary text-base font-semibold leading-6">
              Strong performance — nothing major to work on right now
            </Text>
            <Text className="text-text-secondary text-sm leading-5">
              Keep training consistently. When a clearer focus area shows up in a future clip, we will
              suggest drills and a session for it.
            </Text>
          </Card>
        )}
      </ReportSection>

      {showBiggestImprovement ? (
        <ReportSection title="Biggest improvement area">
          <Card variant="outlined">
            <Text className="text-text-secondary text-base leading-6">{report.biggestImprovement}</Text>
          </Card>
        </ReportSection>
      ) : null}

      <NarrativeSection title="A Better Option" text={report.betterOption} />
      <NarrativeSection title="Professional Insight" text={report.professionalInsight} />

      <ReportSection title={trainingSteps.length > 1 ? 'What to train' : 'Training recommendation'}>
        <Card variant="outlined" className="gap-3">
          {trainingSteps.map((step, i) => (
            <View key={i} className="flex-row gap-3">
              <View className="w-6 h-6 rounded-full bg-primary-muted items-center justify-center">
                <Text className="text-primary text-xs font-bold">{i + 1}</Text>
              </View>
              <Text className="text-text-primary text-base leading-6 flex-1">{step}</Text>
            </View>
          ))}
        </Card>
      </ReportSection>
    </>
  );
}

function GoalSections({ report }: { report: Extract<CoachingReport, { mode: 'GOAL' }> }) {
  const aiAnalysed = isGeminiAnalysedReport(report);

  return (
    <>
      <ReportSection title="Ratings">
        <CategoryScoreList
          categories={report.categories}
          showOverall
          overallScore={report.overallScore}
          overallLabel={reportOverallScoreLabel(report)}
          isAiAnalysed={aiAnalysed}
        />
      </ReportSection>

      <NarrativeSection title="What Happened" text={report.whatHappened} />
      <NarrativeSection title="Why It Mattered" text={report.whyItMattered} />

      <ReportSection title="Why it scored this way">
        <Text className="text-text-secondary text-base leading-6">{report.whyScoredThisWay}</Text>
      </ReportSection>

      <ReportSection title="One thing that made it excellent">
        <Card variant="outlined" className="bg-primary-muted/20 border-primary/20">
          <Text className="text-text-primary text-base leading-6">{report.excellentPoint}</Text>
        </Card>
      </ReportSection>

      <NarrativeSection title="A Better Option" text={report.betterOption} />
      <NarrativeSection title="Professional Insight" text={report.professionalInsight} />

      <ReportSection title="One thing that could make it even better">
        <Card variant="outlined">
          <Text className="text-text-secondary text-base leading-6">{report.couldBeBetter}</Text>
        </Card>
      </ReportSection>
    </>
  );
}

function NarrativeSection({ title, text }: { title: string; text?: string | null }) {
  const trimmed = text?.trim() ?? '';
  if (!trimmed) return null;
  return (
    <ReportSection title={title}>
      <Text className="text-text-secondary text-base leading-6">{trimmed}</Text>
    </ReportSection>
  );
}

function ReportSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View className="gap-3">
      <Text className="text-text-primary text-lg font-bold">{title}</Text>
      {children}
    </View>
  );
}

function BulletItem({ text, variant }: { text: string; variant: 'positive' | 'negative' }) {
  const color = variant === 'positive' ? '#00C853' : '#FFB300';
  const icon = variant === 'positive' ? 'checkmark-circle' : 'alert-circle';
  return (
    <View className="flex-row gap-3 mb-2">
      <Ionicons name={icon} size={18} color={color} style={{ marginTop: 2 }} />
      <Text className="text-text-secondary text-sm leading-5 flex-1">{text}</Text>
    </View>
  );
}
