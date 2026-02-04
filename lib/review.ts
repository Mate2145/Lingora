import { nextIntervalDays } from "@/lib/srs";

export type ReviewItem = {
  vocabId: string;
  prompt: string;
  correctAnswer: string;
  pairId: string;
  dueAt: string;
};

export type ReviewAnswer = {
  vocabId: string;
  selected: string;
};

export function buildReviewOptions(correctAnswer: string, candidatePool: string[], desiredCount = 4) {
  const uniquePool = Array.from(new Set(candidatePool.filter((word) => word !== correctAnswer)));
  const shuffled = shuffle(uniquePool).slice(0, Math.max(0, desiredCount - 1));
  return shuffle([correctAnswer, ...shuffled]);
}

export function gradeReviewItems(items: ReviewItem[], answers: ReviewAnswer[]) {
  const selectedById = new Map(answers.map((answer) => [answer.vocabId, answer.selected]));

  const graded = items.map((item) => {
    const selected = selectedById.get(item.vocabId) ?? "";
    const correct = selected === item.correctAnswer;
    return {
      vocabId: item.vocabId,
      pairId: item.pairId,
      selected,
      correct
    };
  });

  const correctAnswers = graded.filter((row) => row.correct).length;
  return {
    graded,
    correctAnswers,
    totalAnswers: items.length
  };
}

export function buildReviewProgressRows(
  graded: Array<{ vocabId: string; pairId: string; correct: boolean }>,
  userId: string,
  previousIntervals: Map<string, number>,
  now = Date.now()
) {
  return graded.map((row) => {
    const previousInterval = previousIntervals.get(row.vocabId) ?? 1;
    const intervalDays = nextIntervalDays(previousInterval, row.correct);
    const nextReviewAt = new Date(now + intervalDays * 24 * 60 * 60 * 1000).toISOString();

    return {
      user_id: userId,
      vocab_id: row.vocabId,
      pair_id: row.pairId,
      interval_days: intervalDays,
      next_review_at: nextReviewAt,
      last_result: row.correct ? "correct" : "incorrect"
    };
  });
}

function shuffle<T>(items: T[]) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
