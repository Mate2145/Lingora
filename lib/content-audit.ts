import "server-only";
import { createAdminClient } from "@/lib/supabase-admin";

type LessonRow = {
  id: string;
  pair_id: string;
  unit: number;
  title: string;
  order_index: number;
};

type LessonWordRow = {
  lesson_id: string;
  vocab_id: string;
};

type VocabRow = {
  id: string;
  lemma: string;
};

type TranslationRow = {
  source_vocab_id: string;
  target_vocab_id: string;
};

type ExampleRow = {
  vocab_id: string;
};

export async function getContentAudit() {
  const admin = createAdminClient();

  const lessonsResult = await admin
    .from("lessons")
    .select("id,pair_id,unit,title,order_index")
    .order("order_index", { ascending: true });

  if (lessonsResult.error) {
    throw new Error("Failed to load lessons for content audit.");
  }

  const lessons = (lessonsResult.data ?? []) as LessonRow[];
  const lessonIds = lessons.map((lesson) => lesson.id);

  const lessonWordsResult = lessonIds.length
    ? await admin.from("lesson_words").select("lesson_id,vocab_id").in("lesson_id", lessonIds)
    : { data: [], error: null };

  if (lessonWordsResult.error) {
    throw new Error("Failed to load lesson words for content audit.");
  }

  const lessonWords = (lessonWordsResult.data ?? []) as LessonWordRow[];
  const sourceVocabIds = Array.from(new Set(lessonWords.map((row) => row.vocab_id)));

  const vocabResult = sourceVocabIds.length
    ? await admin.from("vocab_items").select("id,lemma").in("id", sourceVocabIds)
    : { data: [], error: null };

  if (vocabResult.error) {
    throw new Error("Failed to load vocabulary for content audit.");
  }

  const vocabRows = (vocabResult.data ?? []) as VocabRow[];
  const lemmaById = new Map(vocabRows.map((row) => [row.id, row.lemma]));

  const translationsResult = sourceVocabIds.length
    ? await admin.from("translations").select("source_vocab_id,target_vocab_id").in("source_vocab_id", sourceVocabIds)
    : { data: [], error: null };

  if (translationsResult.error) {
    throw new Error("Failed to load translations for content audit.");
  }

  const translations = (translationsResult.data ?? []) as TranslationRow[];

  const examplesResult = sourceVocabIds.length
    ? await admin.from("example_sentences").select("vocab_id").in("vocab_id", sourceVocabIds)
    : { data: [], error: null };

  if (examplesResult.error) {
    throw new Error("Failed to load example coverage for content audit.");
  }

  const examples = (examplesResult.data ?? []) as ExampleRow[];

  const lessonWordCount = new Map<string, number>();
  for (const row of lessonWords) {
    lessonWordCount.set(row.lesson_id, (lessonWordCount.get(row.lesson_id) ?? 0) + 1);
  }

  const translationsBySource = new Map<string, number>();
  for (const row of translations) {
    translationsBySource.set(row.source_vocab_id, (translationsBySource.get(row.source_vocab_id) ?? 0) + 1);
  }

  const examplesSet = new Set(examples.map((row) => row.vocab_id));

  const missingTranslations = sourceVocabIds
    .filter((id) => !translationsBySource.has(id))
    .map((id) => ({ vocabId: id, lemma: lemmaById.get(id) ?? "" }));

  const duplicateTranslations = Array.from(translationsBySource.entries())
    .filter(([, count]) => count > 1)
    .map(([vocabId, count]) => ({ vocabId, lemma: lemmaById.get(vocabId) ?? "", count }));

  const missingExamples = sourceVocabIds
    .filter((id) => !examplesSet.has(id))
    .map((id) => ({ vocabId: id, lemma: lemmaById.get(id) ?? "" }));

  const lessonBalance = lessons.map((lesson) => {
    const wordCount = lessonWordCount.get(lesson.id) ?? 0;
    const status = wordCount === 0 ? "empty" : wordCount < 10 ? "small" : wordCount > 25 ? "large" : "balanced";

    return {
      lessonId: lesson.id,
      title: lesson.title,
      unit: lesson.unit,
      orderIndex: lesson.order_index,
      wordCount,
      status
    };
  });

  return {
    summary: {
      lessons: lessons.length,
      sourceWordsInLessons: sourceVocabIds.length,
      translations: translations.length,
      examples: examples.length,
      missingTranslationCount: missingTranslations.length,
      duplicateTranslationCount: duplicateTranslations.length,
      missingExampleCount: missingExamples.length,
      unbalancedLessonCount: lessonBalance.filter((item) => item.status !== "balanced").length
    },
    issues: {
      missingTranslations: missingTranslations.slice(0, 50),
      duplicateTranslations: duplicateTranslations.slice(0, 50),
      missingExamples: missingExamples.slice(0, 50),
      lessonBalance
    }
  };
}
