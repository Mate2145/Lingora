export function todayUtcDateString() {
  return new Date().toISOString().slice(0, 10);
}

export function computeStreak(currentStreak: number, longestStreak: number, lastActiveDate: string | null, today: string) {
  if (!lastActiveDate) {
    return { currentStreak: 1, longestStreak: Math.max(longestStreak, 1), changed: true };
  }

  if (lastActiveDate === today) {
    return { currentStreak, longestStreak, changed: false };
  }

  const yesterday = new Date(`${today}T00:00:00.000Z`);
  yesterday.setUTCDate(yesterday.getUTCDate() - 1);
  const yesterdayString = yesterday.toISOString().slice(0, 10);

  const nextCurrent = lastActiveDate === yesterdayString ? currentStreak + 1 : 1;
  return {
    currentStreak: nextCurrent,
    longestStreak: Math.max(longestStreak, nextCurrent),
    changed: true
  };
}
