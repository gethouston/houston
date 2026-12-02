/**
 * Interaction-answers message marker.
 *
 * When a user finishes an `ask_user` interaction sequence (the stepper card),
 * the app sends ONE user message carrying every answer. The body the model
 * reads stays the same flat `"<question>: <answer>"` text; an HTML-comment
 * marker rides in front of it carrying the SAME information in a structured
 * shape so the chat renderer can show a Q&A card instead of an undifferentiated
 * text bubble, for both the live message and reloaded history.
 *
 * Parsing is shared by the SDK history fold and chat renderers, so hidden
 * receipts have the same meaning during replay and live display.
 *
 * Format (single line, rest of body is the flat text the model reads):
 *
 *     <!--houston:interaction-answers {"lines":[...]}-->
 *
 *     To whom?: john@example.com
 *     Saying what?: Running late
 */

import { z } from "zod";

const payloadSchema = z.object({ lines: z.array(z.unknown()) });
const lineSchema = z.object({
  answer: z.string(),
  question: z.unknown().optional(),
});

const MARKER_RE = /^<!--houston:interaction-answers (\{[\s\S]*?\})-->\s*\n?\n?/;

export interface InteractionAnswerLine {
  /**
   * The question text, or undefined for a non-question line (a connected app, a
   * signin confirmation) which renders as a single bold line with no muted
   * question line above it.
   */
  question?: string;
  /** The answer / confirmation text, always present. */
  answer: string;
}

export interface InteractionAnswersPayload {
  lines: InteractionAnswerLine[];
}

/**
 * Try to extract an interaction-answers payload from a user-message body.
 * Returns `null` when the message is plain text or the marker JSON is
 * malformed. Individual malformed entries (missing/non-string `answer`) are
 * dropped rather than failing the whole decode; if no valid entries remain the
 * whole decode returns `null`. An explicitly empty receipt represents a skip.
 */
export function decodeInteractionAnswersMessage(
  body: string,
): InteractionAnswersPayload | null {
  const match = body.match(MARKER_RE);
  if (!match) return null;
  try {
    const parsed = payloadSchema.safeParse(JSON.parse(match[1]));
    if (!parsed.success) return null;
    const payload = parsed.data;
    const lines: InteractionAnswerLine[] = [];
    for (const raw of payload.lines) {
      const parsedLine = lineSchema.safeParse(raw);
      if (!parsedLine.success) continue;
      const entry = parsedLine.data;
      lines.push(
        typeof entry.question === "string"
          ? { question: entry.question, answer: entry.answer }
          : { answer: entry.answer },
      );
    }
    if (lines.length === 0 && payload.lines.length > 0) return null;
    return { lines };
  } catch {
    return null;
  }
}

/** Old skip receipts carried no user-visible content, even when the author was named. */
export function isEmptyInteractionAnswersMessage(body: string): boolean {
  return decodeInteractionAnswersMessage(body)?.lines.length === 0;
}
