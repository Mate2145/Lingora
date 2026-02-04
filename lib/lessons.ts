import { randomUUID } from "crypto";

export type LessonMode = "sr_to_hu" | "hu_to_sr" | "mixed";
export type LessonDirection = "source_to_target" | "target_to_source";
export type LessonExerciseType = "mcq" | "type" | "sentence";

export type VocabRow = {
  id: string;
  lemma: string;
};

export type TranslationRow = {
  source_vocab_id: string;
  source_lemma: string;
  target_vocab_id: string;
  target_lemma: string;
};

export type ExampleRow = {
  id: string;
  vocab_id: string;
  text: string;
  translation_text: string;
};

export type SessionQuestion = {
  id: string;
  vocabId: string;
  exerciseType: LessonExerciseType;
  direction: LessonDirection;
  prompt: string;
  options?: string[];
  expectedAnswer: string;
  meta?: {
    exampleId?: string;
  };
};

const SESSION_SIZE = 10;

export function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function buildLessonQuestions(
  lessonVocab: VocabRow[],
  translations: TranslationRow[],
  targetPool: VocabRow[],
  examples: ExampleRow[],
  mode: LessonMode
): SessionQuestion[] {
  const sourcePool = lessonVocab.map((item) => item.lemma);
  const targetLemmaPool = targetPool.map((item) => item.lemma);
  const examplesByVocab = new Map<string, ExampleRow[]>();

  for (const row of examples) {
    const current = examplesByVocab.get(row.vocab_id) ?? [];
    current.push(row);
    examplesByVocab.set(row.vocab_id, current);
  }

  const directionPlan = buildDirectionPlan(mode);
  const exercisePlan = buildExercisePlan();
  const translationCandidates = shuffle(translations);

  const questions: SessionQuestion[] = [];

  for (let idx = 0; idx < SESSION_SIZE; idx += 1) {
    const direction = directionPlan[idx];
    let exerciseType = exercisePlan[idx];

    const question = buildQuestion({
      exerciseType,
      direction,
      translations: translationCandidates,
      sourcePool,
      targetPool: targetLemmaPool,
      examplesByVocab,
      usedQuestionIds: new Set(questions.map((q) => q.vocabId))
    });

    if (!question && exerciseType === "sentence") {
      exerciseType = "type";
    }

    const fallbackQuestion = question ??
      buildQuestion({
        exerciseType,
        direction,
        translations: translationCandidates,
        sourcePool,
        targetPool: targetLemmaPool,
        examplesByVocab,
        usedQuestionIds: new Set(questions.map((q) => q.vocabId))
      }) ??
      buildQuestion({
        exerciseType: "mcq",
        direction,
        translations: translationCandidates,
        sourcePool,
        targetPool: targetLemmaPool,
        examplesByVocab,
        usedQuestionIds: new Set(questions.map((q) => q.vocabId))
      });

    if (fallbackQuestion) {
      questions.push(fallbackQuestion);
    }
  }

  // Ensure stable upper bound of session size if fallback generation over-produces.
  return questions.slice(0, SESSION_SIZE);
}

export function sanitizeQuestions(questions: SessionQuestion[]) {
  return questions.map((question) => ({
    id: question.id,
    exerciseType: question.exerciseType,
    direction: question.direction,
    prompt: question.prompt,
    options: question.options ?? []
  }));
}

export function gradeSession(questions: SessionQuestion[], answers: Array<{ questionId: string; selected: string }>) {
  const answerMap = new Map(answers.map((item) => [item.questionId, item.selected]));

  const graded = questions.map((question) => {
    const selected = answerMap.get(question.id) ?? "";
    const correct = normalizeAnswer(selected) === normalizeAnswer(question.expectedAnswer);
    return {
      questionId: question.id,
      vocabId: question.vocabId,
      selected,
      correct
    };
  });

  const correctAnswers = graded.filter((item) => item.correct).length;
  return {
    graded,
    correctAnswers,
    totalAnswers: questions.length
  };
}

export function summarizeGradedByVocab(
  graded: Array<{ vocabId: string; correct: boolean }>
): Array<{ vocabId: string; correct: boolean }> {
  const byVocab = new Map<string, boolean>();

  for (const row of graded) {
    const previous = byVocab.get(row.vocabId);
    if (previous === undefined) {
      byVocab.set(row.vocabId, row.correct);
      continue;
    }

    // One wrong answer for the same vocab keeps it in incorrect state for the session.
    byVocab.set(row.vocabId, previous && row.correct);
  }

  return Array.from(byVocab.entries()).map(([vocabId, correct]) => ({ vocabId, correct }));
}

function normalizeAnswer(input: string) {
  return input.trim().toLowerCase();
}

function buildDirectionPlan(mode: LessonMode) {
  if (mode === "sr_to_hu") {
    return Array<LessonDirection>(SESSION_SIZE).fill("source_to_target");
  }

  if (mode === "hu_to_sr") {
    return Array<LessonDirection>(SESSION_SIZE).fill("target_to_source");
  }

  const directions: LessonDirection[] = [];
  for (let i = 0; i < SESSION_SIZE; i += 1) {
    directions.push(i % 2 === 0 ? "source_to_target" : "target_to_source");
  }
  return directions;
}

function buildExercisePlan() {
  return shuffle<LessonExerciseType>([
    "mcq",
    "mcq",
    "mcq",
    "mcq",
    "type",
    "type",
    "type",
    "sentence",
    "sentence",
    "sentence"
  ]);
}

function buildQuestion(input: {
  exerciseType: LessonExerciseType;
  direction: LessonDirection;
  translations: TranslationRow[];
  sourcePool: string[];
  targetPool: string[];
  examplesByVocab: Map<string, ExampleRow[]>;
  usedQuestionIds: Set<string>;
}) {
  const { exerciseType, direction, translations, sourcePool, targetPool, examplesByVocab, usedQuestionIds } = input;

  for (const row of translations) {
    const uniqueKey = row.source_vocab_id;
    if (usedQuestionIds.has(uniqueKey)) {
      continue;
    }

    if (exerciseType === "sentence") {
      const ex = (examplesByVocab.get(row.source_vocab_id) ?? [])[0];
      if (!ex || !ex.text || !ex.translation_text) {
        continue;
      }

      const sentencePrompt = direction === "source_to_target" ? ex.text : ex.translation_text;
      const sentenceExpected = direction === "source_to_target" ? ex.translation_text : ex.text;
      if (!sentencePrompt || !sentenceExpected) {
        continue;
      }

      return {
        id: randomUUID(),
        vocabId: row.source_vocab_id,
        exerciseType,
        direction,
        prompt: sentencePrompt,
        expectedAnswer: sentenceExpected,
        meta: { exampleId: ex.id }
      } satisfies SessionQuestion;
    }

    const prompt = direction === "source_to_target" ? row.source_lemma : row.target_lemma;
    const expected = direction === "source_to_target" ? row.target_lemma : row.source_lemma;
    if (!prompt || !expected) {
      continue;
    }

    if (exerciseType === "type") {
      return {
        id: randomUUID(),
        vocabId: row.source_vocab_id,
        exerciseType,
        direction,
        prompt,
        expectedAnswer: expected
      } satisfies SessionQuestion;
    }

    const pool = direction === "source_to_target" ? targetPool : sourcePool;
    const distractors = shuffle(pool.filter((lemma) => normalizeAnswer(lemma) !== normalizeAnswer(expected))).slice(0, 3);
    if (distractors.length < 3) {
      continue;
    }

    return {
      id: randomUUID(),
      vocabId: row.source_vocab_id,
      exerciseType,
      direction,
      prompt,
      options: shuffle([expected, ...distractors]),
      expectedAnswer: expected
    } satisfies SessionQuestion;
  }

  return null;
}
