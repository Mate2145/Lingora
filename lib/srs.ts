const INTERVALS = [1, 3, 7, 14, 30] as const;

export function nextIntervalDays(previousInterval: number, wasCorrect: boolean): number {
  if (!wasCorrect) {
    return INTERVALS[0];
  }

  const idx = INTERVALS.findIndex((value) => value === previousInterval);
  if (idx === -1) {
    return INTERVALS[1];
  }

  return INTERVALS[Math.min(idx + 1, INTERVALS.length - 1)];
}

export function calculateLessonXp(correctAnswers: number, totalAnswers: number): number {
  const bounded = Math.max(0, Math.min(correctAnswers, totalAnswers));
  return bounded * 10 + 20;
}

export function calculateReviewXp(correctAnswers: number, totalAnswers: number): number {
  const bounded = Math.max(0, Math.min(correctAnswers, totalAnswers));
  return bounded * 5;
}
