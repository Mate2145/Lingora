import "server-only";
import { createAdminClient } from "@/lib/supabase-admin";
import { chunkWords, sortRankedWords } from "@/lib/lesson-split-helpers";

type SplitPayload = {
  source_lesson_id: string;
  words_per_lesson: number;
  title_prefix?: string;
  unit?: number;
  order_start?: number;
  lesson_word_weight: number;
  remove_source_mappings: boolean;
};

export async function splitLessonIntoParts(payload: SplitPayload) {
  const admin = createAdminClient();

  const sourceLessonResult = await admin
    .from("lessons")
    .select("id,pair_id,unit,title,order_index")
    .eq("id", payload.source_lesson_id)
    .maybeSingle();

  if (sourceLessonResult.error || !sourceLessonResult.data) {
    throw new Error("Source lesson not found.");
  }

  const sourceLesson = sourceLessonResult.data;

  const lessonWordsResult = await admin
    .from("lesson_words")
    .select("vocab_id")
    .eq("lesson_id", sourceLesson.id);

  if (lessonWordsResult.error) {
    throw new Error("Failed to load source lesson words.");
  }

  const vocabIds = (lessonWordsResult.data ?? []).map((row) => row.vocab_id);
  if (vocabIds.length === 0) {
    throw new Error("Source lesson has no words to split.");
  }

  const vocabResult = await admin
    .from("vocab_items")
    .select("id,lemma,frequency_rank")
    .in("id", vocabIds);

  if (vocabResult.error || !vocabResult.data) {
    throw new Error("Failed to load vocabulary details.");
  }

  const ranked = sortRankedWords(
    vocabResult.data.map((row) => ({
      vocabId: row.id,
      lemma: row.lemma,
      frequencyRank: row.frequency_rank
    }))
  );

  const groups = chunkWords(ranked, payload.words_per_lesson);
  const titlePrefix = payload.title_prefix ?? sourceLesson.title;
  const unit = payload.unit ?? sourceLesson.unit;
  const orderStart = payload.order_start ?? sourceLesson.order_index;

  const targetLessonIds: string[] = [];

  for (let idx = 0; idx < groups.length; idx += 1) {
    const title = `${titlePrefix} - Part ${idx + 1}`;
    const orderIndex = orderStart + idx;

    const existing = await admin
      .from("lessons")
      .select("id")
      .eq("pair_id", sourceLesson.pair_id)
      .eq("title", title)
      .maybeSingle();

    if (existing.error) {
      throw new Error("Failed to lookup target lesson.");
    }

    let lessonId = existing.data?.id ?? null;
    if (!lessonId) {
      const insert = await admin
        .from("lessons")
        .insert({
          pair_id: sourceLesson.pair_id,
          unit,
          title,
          order_index: orderIndex
        })
        .select("id")
        .single();

      if (insert.error) {
        throw new Error(`Failed to create lesson ${title}.`);
      }
      lessonId = insert.data.id;
    } else {
      const update = await admin.from("lessons").update({ unit, order_index: orderIndex }).eq("id", lessonId);
      if (update.error) {
        throw new Error(`Failed to update lesson ${title}.`);
      }
    }

    targetLessonIds.push(lessonId);

    const clearExisting = await admin.from("lesson_words").delete().eq("lesson_id", lessonId);
    if (clearExisting.error) {
      throw new Error(`Failed to clear existing words for ${title}.`);
    }

    const lessonWordRows = groups[idx].map((word) => ({
      lesson_id: lessonId,
      vocab_id: word.vocabId,
      weight: payload.lesson_word_weight
    }));

    const insertLessonWords = await admin.from("lesson_words").insert(lessonWordRows);
    if (insertLessonWords.error) {
      throw new Error(`Failed to insert words for ${title}.`);
    }
  }

  if (payload.remove_source_mappings) {
    const removeSource = await admin.from("lesson_words").delete().eq("lesson_id", sourceLesson.id);
    if (removeSource.error) {
      throw new Error("Failed to remove source lesson mappings.");
    }
  }

  return {
    sourceLessonId: sourceLesson.id,
    sourceLessonTitle: sourceLesson.title,
    wordsPerLesson: payload.words_per_lesson,
    createdOrUpdatedLessons: targetLessonIds.length,
    lessonIds: targetLessonIds,
    sourceMappingsRemoved: payload.remove_source_mappings,
    totalWordsProcessed: ranked.length
  };
}
