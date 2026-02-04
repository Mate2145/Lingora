import { describe, expect, it } from "vitest";
import {
  buildLessonQuestions,
  gradeSession,
  summarizeGradedByVocab,
  type ExampleRow,
  type TranslationRow,
  type VocabRow
} from "@/lib/lessons";

const lessonVocab: VocabRow[] = Array.from({ length: 12 }, (_, idx) => ({
  id: `src-${idx + 1}`,
  lemma: `sr-${idx + 1}`
}));

const targetPool: VocabRow[] = Array.from({ length: 12 }, (_, idx) => ({
  id: `tgt-${idx + 1}`,
  lemma: `hu-${idx + 1}`
}));

const translations: TranslationRow[] = lessonVocab.map((source, idx) => ({
  source_vocab_id: source.id,
  source_lemma: source.lemma,
  target_vocab_id: targetPool[idx].id,
  target_lemma: targetPool[idx].lemma
}));

const examples: ExampleRow[] = lessonVocab.map((source, idx) => ({
  id: `ex-${idx + 1}`,
  vocab_id: source.id,
  text: `Example SR ${idx + 1}`,
  translation_text: `Example HU ${idx + 1}`
}));

describe("lesson strategy generation", () => {
  it("builds 10 questions with 4/3/3 mix when examples exist", () => {
    const questions = buildLessonQuestions(lessonVocab, translations, targetPool, examples, "mixed");

    const exerciseCounts = questions.reduce<Record<string, number>>((acc, question) => {
      acc[question.exerciseType] = (acc[question.exerciseType] ?? 0) + 1;
      return acc;
    }, {});

    expect(questions).toHaveLength(10);
    expect(exerciseCounts.mcq).toBe(4);
    expect(exerciseCounts.type).toBe(3);
    expect(exerciseCounts.sentence).toBe(3);
    expect(new Set(questions.map((question) => question.vocabId)).size).toBe(10);
  });

  it("keeps direction fixed in sr_to_hu mode", () => {
    const questions = buildLessonQuestions(lessonVocab, translations, targetPool, examples, "sr_to_hu");
    expect(questions).toHaveLength(10);
    expect(questions.every((question) => question.direction === "source_to_target")).toBe(true);
  });

  it("alternates directions in mixed mode", () => {
    const questions = buildLessonQuestions(lessonVocab, translations, targetPool, examples, "mixed");
    const sourceToTarget = questions.filter((question) => question.direction === "source_to_target").length;
    const targetToSource = questions.filter((question) => question.direction === "target_to_source").length;

    expect(sourceToTarget).toBe(5);
    expect(targetToSource).toBe(5);
  });

  it("falls back from sentence exercises when no examples are available", () => {
    const questions = buildLessonQuestions(lessonVocab, translations, targetPool, [], "mixed");
    expect(questions).toHaveLength(10);
    expect(questions.some((question) => question.exerciseType === "sentence")).toBe(false);
  });
});

describe("lesson grading", () => {
  it("grades answers case-insensitively and trims whitespace", () => {
    const [first] = buildLessonQuestions(lessonVocab, translations, targetPool, examples, "sr_to_hu");
    const result = gradeSession([first], [{ questionId: first.id, selected: `  ${first.expectedAnswer.toUpperCase()}  ` }]);

    expect(result.correctAnswers).toBe(1);
    expect(result.totalAnswers).toBe(1);
    expect(result.graded[0].correct).toBe(true);
  });

  it("collapses duplicate vocab results and keeps incorrect precedence", () => {
    const summarized = summarizeGradedByVocab([
      { vocabId: "v1", correct: true },
      { vocabId: "v1", correct: false },
      { vocabId: "v2", correct: true },
      { vocabId: "v2", correct: true }
    ]);

    const byId = new Map(summarized.map((row) => [row.vocabId, row.correct]));
    expect(byId.get("v1")).toBe(false);
    expect(byId.get("v2")).toBe(true);
  });
});
