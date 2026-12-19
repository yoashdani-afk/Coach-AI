import type { Request, Response } from 'express';
import { GoogleGenAI } from '@google/genai';
import { resolveGeminiApiKey } from '../lib/geminiApiKey.js';

/**
 * Follow-up chat about one coaching report.
 * The app sends a plain-text summary of the report (already shown to the player),
 * the last few chat turns, and the new question. No video is re-sent, so replies are fast.
 */

const CHAT_MODEL = process.env.COACH_CHAT_MODEL?.trim() || 'gemini-flash-latest';
const MAX_CONTEXT_CHARS = 8_000;
const MAX_QUESTION_CHARS = 500;
const MAX_HISTORY_TURNS = 10;
const MAX_TURN_CHARS = 1_500;

type ChatTurn = { role: 'user' | 'coach'; text: string };

interface CoachChatBody {
  reportContext?: unknown;
  history?: unknown;
  question?: unknown;
}

const SYSTEM_INSTRUCTION = `You are the player's football coach inside the GoalX app, answering follow-up questions about ONE clip they uploaded.

Ground rules:
- The REPORT below is everything known about the clip. Base every claim about what happened on it. Never invent actions, touches, scores or moments that the report does not mention.
- If the player asks about something the report doesn't cover (e.g. their first touch when it was never observed), say plainly that it wasn't visible or assessed in this clip, then give general coaching on it.
- If the player says the report analysed the wrong player, acknowledge it and suggest re-analysing the clip and tapping themselves in a clear frame.
- Speak directly to the player ("you"), warm but honest, like a good academy coach. Many players are teenagers: keep it encouraging and age-appropriate.
- Be concrete: body shape, scanning, timing, positioning, decision. When suggesting a drill, give its name, the set-up and reps in a sentence or two.
- Keep replies short: 2–5 sentences, or up to 4 brief bullet lines starting with "• " for drills/steps. Plain text only: no markdown, headings or asterisks.
- Only talk about football, training, recovery and mindset. Politely steer anything else back to their game.`;

function asTrimmedString(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function parseHistory(raw: unknown): ChatTurn[] {
  if (!Array.isArray(raw)) return [];
  const turns: ChatTurn[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const row = item as Record<string, unknown>;
    const role = row.role === 'user' ? 'user' : row.role === 'coach' ? 'coach' : null;
    const text = asTrimmedString(row.text, MAX_TURN_CHARS);
    if (role && text) turns.push({ role, text });
  }
  return turns.slice(-MAX_HISTORY_TURNS);
}

export async function handleCoachChat(req: Request, res: Response): Promise<void> {
  const body = (req.body ?? {}) as CoachChatBody;
  const reportContext = asTrimmedString(body.reportContext, MAX_CONTEXT_CHARS);
  const question = asTrimmedString(body.question, MAX_QUESTION_CHARS);
  const history = parseHistory(body.history);

  if (!reportContext || !question) {
    res.status(400).json({ error: 'reportContext and question are required' });
    return;
  }

  const apiKey = resolveGeminiApiKey(process.env.GEMINI_API_KEY);
  if (!apiKey) {
    res.status(503).json({ error: 'Coach chat is not configured' });
    return;
  }

  const started = Date.now();
  try {
    const ai = new GoogleGenAI({ apiKey });
    // Gemini expects alternating user/model turns, starting with the user.
    const contents: Array<{ role: 'user' | 'model'; parts: { text: string }[] }> = [
      { role: 'user', parts: [{ text: `REPORT FOR THIS CLIP:\n${reportContext}` }] },
      { role: 'model', parts: [{ text: 'Got it. I have the report in front of me.' }] },
    ];
    for (const turn of history) {
      const role = turn.role === 'user' ? 'user' : 'model';
      const last = contents[contents.length - 1];
      if (last && last.role === role) {
        last.parts.push({ text: turn.text });
      } else {
        contents.push({ role, parts: [{ text: turn.text }] });
      }
    }
    const last = contents[contents.length - 1];
    if (last && last.role === 'user') {
      last.parts.push({ text: question });
    } else {
      contents.push({ role: 'user', parts: [{ text: question }] });
    }

    const response = await ai.models.generateContent({
      model: CHAT_MODEL,
      contents,
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
        temperature: 0.5,
        maxOutputTokens: 1024,
      },
    });

    const reply = response.text?.replace(/\*\*/g, '').trim();
    if (!reply) {
      res.status(502).json({ error: 'Coach returned an empty reply' });
      return;
    }

    console.log('[CoachChat] Reply', {
      model: CHAT_MODEL,
      durationMs: Date.now() - started,
      historyTurns: history.length,
      replyChars: reply.length,
    });
    res.json({ reply });
  } catch (error) {
    console.error('[CoachChat] Failed', {
      model: CHAT_MODEL,
      durationMs: Date.now() - started,
      error: error instanceof Error ? error.message : String(error),
    });
    res.status(502).json({ error: 'Coach chat failed' });
  }
}
