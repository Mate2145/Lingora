import { describe, expect, it } from "vitest";
import { calculateLessonXp, calculateReviewXp, nextIntervalDays } from "../lib/srs";

describe("nextIntervalDays", () => {
  it("resets to 1 day for incorrect answers", () => {
    expect(nextIntervalDays(14, false)).toBe(1);
  });

  it("advances interval ladder for correct answers", () => {
    expect(nextIntervalDays(1, true)).toBe(3);
    expect(nextIntervalDays(3, true)).toBe(7);
    expect(nextIntervalDays(30, true)).toBe(30);
  });

  it("falls back to 3 days for unknown previous interval", () => {
    expect(nextIntervalDays(2, true)).toBe(3);
  });
});

describe("calculateLessonXp", () => {
  it("awards 10 xp per correct answer plus completion bonus", () => {
    expect(calculateLessonXp(7, 10)).toBe(90);
  });

  it("bounds correct answers to valid range", () => {
    expect(calculateLessonXp(12, 10)).toBe(120);
    expect(calculateLessonXp(-1, 10)).toBe(20);
  });

  it("always applies completion bonus even when all answers are wrong", () => {
    expect(calculateLessonXp(0, 10)).toBe(20);
  });
});

describe("calculateReviewXp", () => {
  it("awards 5 xp per correct answer with bounded scoring", () => {
    expect(calculateReviewXp(6, 10)).toBe(30);
    expect(calculateReviewXp(15, 10)).toBe(50);
    expect(calculateReviewXp(-1, 10)).toBe(0);
  });
});
