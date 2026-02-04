import { describe, expect, it } from "vitest";
import { chunkWords, sortRankedWords } from "../lib/lesson-split-helpers";

describe("lesson split helpers", () => {
  it("chunks words into equal-sized groups", () => {
    const chunks = chunkWords([1, 2, 3, 4, 5], 2);
    expect(chunks).toEqual([
      [1, 2],
      [3, 4],
      [5]
    ]);
  });

  it("sorts by frequency rank and then lemma", () => {
    const sorted = sortRankedWords([
      { vocabId: "1", lemma: "zena", frequencyRank: 30 },
      { vocabId: "2", lemma: "auto", frequencyRank: null },
      { vocabId: "3", lemma: "brat", frequencyRank: 10 },
      { vocabId: "4", lemma: "avion", frequencyRank: 10 }
    ]);

    expect(sorted.map((row) => row.vocabId)).toEqual(["4", "3", "1", "2"]);
  });
});
