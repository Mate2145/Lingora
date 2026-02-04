import { describe, expect, it } from "vitest";
import { buildReviewOptions, buildReviewProgressRows, gradeReviewItems } from "../lib/review";

describe("review helpers", () => {
  it("builds options that include the correct answer", () => {
    const options = buildReviewOptions("haz", ["haz", "viz", "auto", "kenyer"]);
    expect(options).toContain("haz");
    expect(options.length).toBeLessThanOrEqual(4);
  });

  it("grades review answers", () => {
    const graded = gradeReviewItems(
      [
        { vocabId: "v1", prompt: "kuca", correctAnswer: "haz", pairId: "p", dueAt: "2026-02-03" },
        { vocabId: "v2", prompt: "voda", correctAnswer: "viz", pairId: "p", dueAt: "2026-02-03" }
      ],
      [
        { vocabId: "v1", selected: "haz" },
        { vocabId: "v2", selected: "wrong" }
      ]
    );

    expect(graded.correctAnswers).toBe(1);
    expect(graded.totalAnswers).toBe(2);
  });

  it("builds progress rows with updated intervals", () => {
    const rows = buildReviewProgressRows(
      [
        { vocabId: "v1", pairId: "p1", correct: true },
        { vocabId: "v2", pairId: "p1", correct: false }
      ],
      "u1",
      new Map([
        ["v1", 1],
        ["v2", 14]
      ]),
      Date.UTC(2026, 1, 3)
    );

    expect(rows.map((row) => row.interval_days)).toEqual([3, 1]);
    expect(rows.map((row) => row.last_result)).toEqual(["correct", "incorrect"]);
  });
});
