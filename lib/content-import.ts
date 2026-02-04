import "server-only";
import { createAdminClient } from "@/lib/supabase-admin";

export type ImportEntry = {
  source_lemma: string;
  target_lemma: string;
  pos?: string;
  frequency_rank?: number;
  quality_status?: "draft" | "reviewed" | "approved";
};

export type ImportPayload = {
  source_code: string;
  target_code: string;
  lesson_title: string;
  unit: number;
  order_index: number;
  lesson_word_weight: number;
  assign_to_lesson: boolean;
  entries: ImportEntry[];
};

export async function importVocabulary(payload: ImportPayload) {
  const admin = createAdminClient();

  const sourceCode = payload.source_code.toLowerCase();
  const targetCode = payload.target_code.toLowerCase();

  const langs = await admin.from("languages").select("id,code").in("code", [sourceCode, targetCode]);
  if (langs.error) {
    throw new Error("Failed to load languages.");
  }

  const sourceLang = langs.data.find((row) => row.code === sourceCode);
  const targetLang = langs.data.find((row) => row.code === targetCode);
  if (!sourceLang || !targetLang) {
    throw new Error("Source or target language code does not exist.");
  }

  const pairLookup = await admin
    .from("language_pairs")
    .select("id")
    .eq("source_language_id", sourceLang.id)
    .eq("target_language_id", targetLang.id)
    .maybeSingle();

  if (pairLookup.error) {
    throw new Error("Failed to load language pair.");
  }

  let pairId = pairLookup.data?.id;
  if (!pairId) {
    const pairInsert = await admin
      .from("language_pairs")
      .insert({ source_language_id: sourceLang.id, target_language_id: targetLang.id, is_active: true })
      .select("id")
      .single();

    if (pairInsert.error) {
      throw new Error("Failed to create language pair.");
    }
    pairId = pairInsert.data.id;
  }

  const sourceRows = dedupeVocabRows(
    payload.entries.map((entry) => ({
      language_id: sourceLang.id,
      lemma: entry.source_lemma.trim(),
      pos: entry.pos ?? null,
      frequency_rank: entry.frequency_rank ?? null
    }))
  );

  const targetRows = dedupeVocabRows(
    payload.entries.map((entry) => ({
      language_id: targetLang.id,
      lemma: entry.target_lemma.trim(),
      pos: entry.pos ?? null,
      frequency_rank: entry.frequency_rank ?? null
    }))
  );

  const sourceLemmas = Array.from(new Set(sourceRows.map((row) => row.lemma)));
  const targetLemmas = Array.from(new Set(targetRows.map((row) => row.lemma)));

  const sourceUpsert = await admin.from("vocab_items").upsert(sourceRows, { onConflict: "language_id,lemma" });
  const targetUpsert = await admin.from("vocab_items").upsert(targetRows, { onConflict: "language_id,lemma" });
  if (sourceUpsert.error || targetUpsert.error) {
    throw new Error("Failed to upsert vocabulary items.");
  }

  const [sourceVocab, targetVocab] = await Promise.all([
    admin.from("vocab_items").select("id,lemma").eq("language_id", sourceLang.id).in("lemma", sourceLemmas),
    admin.from("vocab_items").select("id,lemma").eq("language_id", targetLang.id).in("lemma", targetLemmas)
  ]);

  if (sourceVocab.error || targetVocab.error) {
    throw new Error("Failed to resolve vocabulary IDs.");
  }

  const sourceByLemma = new Map((sourceVocab.data ?? []).map((row) => [row.lemma, row.id]));
  const targetByLemma = new Map((targetVocab.data ?? []).map((row) => [row.lemma, row.id]));

  const sourceIds = Array.from(new Set(Array.from(sourceByLemma.values())));
  const existingTranslations = await admin
    .from("translations")
    .select("source_vocab_id,target_vocab_id")
    .eq("pair_id", pairId)
    .in("source_vocab_id", sourceIds);

  if (existingTranslations.error) {
    throw new Error("Failed to load existing translations.");
  }

  const existingTranslationKeys = new Set(
    (existingTranslations.data ?? []).map((row) => `${row.source_vocab_id}:${row.target_vocab_id}`)
  );

  const translationRows = payload.entries
    .map((entry) => {
      const sourceId = sourceByLemma.get(entry.source_lemma.trim());
      const targetId = targetByLemma.get(entry.target_lemma.trim());
      if (!sourceId || !targetId) {
        return null;
      }

      const key = `${sourceId}:${targetId}`;
      if (existingTranslationKeys.has(key)) {
        return null;
      }

      return {
        source_vocab_id: sourceId,
        target_vocab_id: targetId,
        pair_id: pairId,
        quality_status: entry.quality_status ?? "reviewed"
      };
    })
    .filter((row): row is NonNullable<typeof row> => Boolean(row));

  const uniqueTranslationRows = Array.from(
    new Map(translationRows.map((row) => [`${row.source_vocab_id}:${row.target_vocab_id}:${row.pair_id}`, row])).values()
  );

  let insertedTranslations = 0;
  if (uniqueTranslationRows.length > 0) {
    const translationInsert = await admin.from("translations").insert(uniqueTranslationRows);
    if (translationInsert.error) {
      throw new Error("Failed to insert translations.");
    }
    insertedTranslations = uniqueTranslationRows.length;
  }

  let lessonId: string | null = null;
  if (payload.assign_to_lesson) {
    const lessonLookup = await admin
      .from("lessons")
      .select("id")
      .eq("pair_id", pairId)
      .eq("title", payload.lesson_title)
      .maybeSingle();

    if (lessonLookup.error) {
      throw new Error("Failed to load lesson.");
    }

    lessonId = lessonLookup.data?.id ?? null;
    if (!lessonId) {
      const lessonInsert = await admin
        .from("lessons")
        .insert({
          pair_id: pairId,
          unit: payload.unit,
          title: payload.lesson_title,
          order_index: payload.order_index
        })
        .select("id")
        .single();

      if (lessonInsert.error) {
        throw new Error("Failed to create lesson.");
      }
      lessonId = lessonInsert.data.id;
    }

    const lessonWords = payload.entries
      .map((entry) => {
        const sourceId = sourceByLemma.get(entry.source_lemma.trim());
        if (!sourceId || !lessonId) {
          return null;
        }

        return {
          lesson_id: lessonId,
          vocab_id: sourceId,
          weight: payload.lesson_word_weight
        };
      })
      .filter((row): row is NonNullable<typeof row> => Boolean(row));

    const uniqueLessonWords = Array.from(
      new Map(lessonWords.map((row) => [`${row.lesson_id}:${row.vocab_id}`, row])).values()
    );

    if (uniqueLessonWords.length > 0) {
      const lessonWordsUpsert = await admin
        .from("lesson_words")
        .upsert(uniqueLessonWords, { onConflict: "lesson_id,vocab_id" });

      if (lessonWordsUpsert.error) {
        throw new Error("Failed to upsert lesson words.");
      }
    }
  }

  return {
    sourceLanguageCode: sourceCode,
    targetLanguageCode: targetCode,
    pairId,
    lessonId,
    sourceWordsUpserted: sourceRows.length,
    targetWordsUpserted: targetRows.length,
    translationsInserted: insertedTranslations,
    acceptedRows: payload.entries.length
  };
}

function dedupeVocabRows(
  rows: Array<{ language_id: string; lemma: string; pos: string | null; frequency_rank: number | null }>
) {
  return Array.from(new Map(rows.map((row) => [`${row.language_id}:${row.lemma}`, row])).values());
}
