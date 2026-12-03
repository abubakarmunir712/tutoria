/** Tutoria Challenge: a fixed set of multiple-choice questions, answered one by one. */

export const CHALLENGE_QUESTIONS = 10;
export const OPTIONS = 4;

/** A challenge left half-done is picked up again for this long. */
export const CHALLENGE_RESUME_MS = 24 * 60 * 60 * 1000;

export interface ChallengeQuestion {
  question: string;
  options: string[];
  /** 0-based position of the right option. Never sent to the app before the learner answers. */
  correct: number;
  explanation: string;
}

/** XP for a finished challenge: a little for finishing, more for each right answer. */
export function challengeXp(correct: number): number {
  return 5 + 3 * Math.max(0, correct);
}

/** The questions the AI service sent, or null if they are not a usable set. The service already
 *  checks them; this is the server not trusting what crosses the network. */
export function parseChallenge(raw: unknown): ChallengeQuestion[] | null {
  if (!Array.isArray(raw) || raw.length !== CHALLENGE_QUESTIONS) return null;
  const out: ChallengeQuestion[] = [];
  for (const item of raw as unknown[]) {
    const q = item as Partial<ChallengeQuestion> | null;
    if (
      !q ||
      typeof q.question !== 'string' ||
      !q.question.trim() ||
      !Array.isArray(q.options) ||
      q.options.length !== OPTIONS ||
      !q.options.every((o) => typeof o === 'string' && o.trim()) ||
      !Number.isInteger(q.correct) ||
      (q.correct as number) < 0 ||
      (q.correct as number) >= OPTIONS
    ) {
      return null;
    }
    out.push({
      question: q.question.trim(),
      options: q.options.map((o) => o.trim()),
      correct: q.correct as number,
      explanation:
        typeof q.explanation === 'string' ? q.explanation.trim() : '',
    });
  }
  return out;
}

/** How many of the picks are right (a pick for a question that is not there counts for nothing). */
export function scoreChallenge(
  questions: ChallengeQuestion[],
  picks: number[],
): number {
  return picks.filter((p, i) => questions[i] && p === questions[i].correct)
    .length;
}
