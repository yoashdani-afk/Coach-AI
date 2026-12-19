import { analysisEndpoint } from '@/lib/analysisConfig';
import {
  labelForAnalysisMode,
  labelForFoot,
  labelForLevel,
  labelForPosition,
} from '@/lib/constants';
import type { CoachMessage } from '@/chat/CoachMessage';
import type { CoachingReport } from '@/types/analysis';
import type { PlayerProfile } from '@/types/profile';

const CHAT_PATH = '/api/coach-chat';
const CHAT_TIMEOUT_MS = 30_000;

function line(label: string, value: string | null | undefined): string | null {
  const v = value?.trim();
  return v ? `${label}: ${v}` : null;
}

/** Plain-text version of what the player already sees in the report, for the coach model. */
export function buildReportContext(report: CoachingReport, profile: PlayerProfile | null): string {
  const lines: (string | null)[] = [
    line('Analysis type', labelForAnalysisMode(report.mode)),
    line('Title', report.title),
  ];

  if (profile) {
    const bits = [
      profile.firstName,
      profile.age > 0 ? `${profile.age} years old` : null,
      labelForPosition(profile.mainPosition),
      labelForLevel(profile.playingLevel),
      `${labelForFoot(profile.preferredFoot)} footed`,
    ].filter(Boolean);
    lines.push(line('Player', bits.join(', ')));
  }
  lines.push(line('Player analysed in the clip', report.analysedPlayer));
  lines.push(line('Summary', report.summary));

  if (report.mode === 'COACH_ME') {
    lines.push(line("Player's question", report.question));
    lines.push(line("Player's context", report.context));
    lines.push(line('Verdict', report.verdict));
    lines.push(line('Did well', report.didWell.join(' | ')));
    lines.push(line('Could improve', report.couldImprove.join(' | ')));
    lines.push(line('Better option', report.betterOption));
    lines.push(line('Training takeaway', report.trainingTakeaway));
  } else {
    lines.push(
      line(
        'Scores (out of 10)',
        `Overall ${report.overallScore.toFixed(1)}; ` +
          report.categories.map((c) => `${c.label} ${c.score.toFixed(1)}`).join(', ')
      )
    );
    lines.push(line('What happened', report.whatHappened));
    lines.push(line('Why it mattered', report.whyItMattered));
    lines.push(line('Better option', report.betterOption));
    lines.push(line('Professional insight', report.professionalInsight));

    if (report.mode === 'PERFORMANCE') {
      lines.push(line('Top strength', report.topStrength));
      lines.push(
        line(
          'Focus next',
          report.primaryImprovementArea
            ? `${report.primaryImprovementArea}. ${report.primaryImprovementReasoning ?? ''}`
            : report.biggestImprovement
        )
      );
      const steps = report.trainingSteps?.length ? report.trainingSteps : [report.trainingRecommendation];
      lines.push(line('Training recommended', steps.join(' | ')));
    } else {
      lines.push(line('Why it scored this way', report.whyScoredThisWay));
      lines.push(line('What made it excellent', report.excellentPoint));
      lines.push(line('Could be even better', report.couldBeBetter));
    }
  }

  return lines.filter(Boolean).join('\n');
}

/** Asks the real coach model. Throws on any failure so the caller can fall back. */
export async function askCoach(params: {
  report: CoachingReport;
  profile: PlayerProfile | null;
  history: CoachMessage[];
  question: string;
}): Promise<string> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), CHAT_TIMEOUT_MS);
  try {
    const res = await fetch(analysisEndpoint(CHAT_PATH, { videoUri: params.report.clip?.uri }), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        reportContext: buildReportContext(params.report, params.profile),
        // Skip the canned welcome line; it adds nothing for the model.
        history: params.history.slice(1).map((m) => ({ role: m.role, text: m.text })),
        question: params.question,
      }),
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`Coach chat failed (${res.status})`);
    const data = (await res.json()) as { reply?: unknown };
    if (typeof data.reply !== 'string' || !data.reply.trim()) {
      throw new Error('Coach chat returned no reply');
    }
    return data.reply.trim();
  } finally {
    clearTimeout(timeout);
  }
}
