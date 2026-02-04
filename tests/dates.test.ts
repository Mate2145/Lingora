import { describe, expect, it } from "vitest";
import { computeStreak } from "../lib/dates";

describe("computeStreak", () => {
  it("starts streak at 1 for first activity", () => {
    const result = computeStreak(0, 0, null, "2026-02-03");
    expect(result).toEqual({ currentStreak: 1, longestStreak: 1, changed: true });
  });

  it("does not change streak if already active today", () => {
    const result = computeStreak(5, 8, "2026-02-03", "2026-02-03");
    expect(result).toEqual({ currentStreak: 5, longestStreak: 8, changed: false });
  });

  it("increments streak if previous activity was yesterday", () => {
    const result = computeStreak(5, 8, "2026-02-02", "2026-02-03");
    expect(result).toEqual({ currentStreak: 6, longestStreak: 8, changed: true });
  });

  it("resets streak after missed days", () => {
    const result = computeStreak(5, 8, "2026-01-30", "2026-02-03");
    expect(result).toEqual({ currentStreak: 1, longestStreak: 8, changed: true });
  });

  it("increments streak correctly across month boundaries", () => {
    const result = computeStreak(9, 12, "2026-02-28", "2026-03-01");
    expect(result).toEqual({ currentStreak: 10, longestStreak: 12, changed: true });
  });
});
