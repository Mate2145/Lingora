import "server-only";
import { createServerSupabaseClient } from "@/lib/supabase-server";
import { buildReviewOptions, buildReviewProgressRows, gradeReviewItems } from "@/lib/review";
import { calculateReviewXp } from "@/lib/srs";

export type DrillItem = {
  vocabId: string;
  pairId: string;
  prompt: string;
  options: string[];
  dueAt: string;
};

export async function getWeakWordsDrill(userId: string, limit = 12) {
  const supabase = await createServerSupabaseClient();
  const progressResult = await supabase
    .from("user_word_progress")
    .select("vocab_id,pair_id,next_review_at,last_result")
    .eq("user_id", userId)
    .eq("last_result", "incorrect")
    .order("next_review_at", { ascending: true })
    .limit(limit);

  if (progressResult.error || !progressResult.data) {
    throw new Error("Failed to load weak words.");
  }

  const vocabIds = progressResult.data.map((row) => row.vocab_id);
  if (!vocabIds.length) {
    return [] as DrillItem[];
  }

  const vocabRows = await supabase.from("vocab_items").select("id,lemma").in("id", vocabIds);
  const translations = await supabase
    .from("translations")
    .select("source_vocab_id,target_vocab_id")
    .in("source_vocab_id", vocabIds);

  if (vocabRows.error || !vocabRows.data || translations.error || !translations.data) {
    throw new Error("Failed to load drill mappings.");
  }

  const targetIds = Array.from(new Set(translations.data.map((row) => row.target_vocab_id)));
  const targetRows = await supabase.from("vocab_items").select("id,lemma").in("id", targetIds);
  if (targetRows.error || !targetRows.data) {
    throw new Error("Failed to load target drill vocabulary.");
  }

  const sourceById = new Map(vocabRows.data.map((row) => [row.id, row.lemma]));
  const targetById = new Map(targetRows.data.map((row) => [row.id, row.lemma]));
  const targetPool = targetRows.data.map((row) => row.lemma);
  const translationBySource = new Map<string, string>();
  for (const row of translations.data) {
    const target = targetById.get(row.target_vocab_id);
    if (target) {
      translationBySource.set(row.source_vocab_id, target);
    }
  }

  const items = progressResult.data
    .map((row) => {
      const prompt = sourceById.get(row.vocab_id);
      const correct = translationBySource.get(row.vocab_id);
      if (!prompt || !correct) {
        return null;
      }
      return {
        vocabId: row.vocab_id,
        pairId: row.pair_id,
        prompt,
        options: buildReviewOptions(correct, targetPool),
        dueAt: row.next_review_at
      };
    })
    .filter((row): row is DrillItem => Boolean(row));

  return items;
}

export async function submitWeakWordsDrill(
  userId: string,
  answers: Array<{ vocabId: string; selected: string }>,
  today: string
) {
  const items = await getWeakWordsDrill(userId, Math.min(answers.length, 25));
  const answerById = new Set(answers.map((a) => a.vocabId));
  const scopedItems = items.filter((item) => answerById.has(item.vocabId));

  const supabase = await createServerSupabaseClient();
  const translations = await supabase
    .from("translations")
    .select("source_vocab_id,target_vocab_id")
    .in(
      "source_vocab_id",
      scopedItems.map((row) => row.vocabId)
    );

  if (translations.error || !translations.data) {
    throw new Error("Failed to load drill translations for submit.");
  }

  const targetIds = Array.from(new Set(translations.data.map((row) => row.target_vocab_id)));
  const targetRows = await supabase.from("vocab_items").select("id,lemma").in("id", targetIds);
  if (targetRows.error || !targetRows.data) {
    throw new Error("Failed to load drill answer vocabulary.");
  }

  const targetById = new Map(targetRows.data.map((row) => [row.id, row.lemma]));
  const correctBySource = new Map<string, string>();
  for (const row of translations.data) {
    const lemma = targetById.get(row.target_vocab_id);
    if (lemma) {
      correctBySource.set(row.source_vocab_id, lemma);
    }
  }

  const gradeItems = scopedItems.map((item) => ({
    vocabId: item.vocabId,
    pairId: item.pairId,
    dueAt: item.dueAt,
    prompt: item.prompt,
    correctAnswer: correctBySource.get(item.vocabId) ?? ""
  }));

  const filteredGradeItems = gradeItems.filter((item) => item.correctAnswer.length > 0);
  const graded = gradeReviewItems(filteredGradeItems, answers);

  const currentIntervalsResult = await supabase
    .from("user_word_progress")
    .select("vocab_id,interval_days")
    .eq("user_id", userId)
    .in(
      "vocab_id",
      filteredGradeItems.map((item) => item.vocabId)
    );

  if (currentIntervalsResult.error || !currentIntervalsResult.data) {
    throw new Error("Failed to load current intervals.");
  }

  const previousIntervals = new Map(currentIntervalsResult.data.map((row) => [row.vocab_id, row.interval_days]));
  const progressRows = buildReviewProgressRows(graded.graded, userId, previousIntervals);
  const xpEarned = calculateReviewXp(graded.correctAnswers, graded.totalAnswers);

  const mutation = await supabase.rpc("submit_review_results", {
    p_today: today,
    p_xp_earned: xpEarned,
    p_progress: progressRows
  });

  if (mutation.error || !mutation.data) {
    throw new Error("Failed to save drill results.");
  }

  return {
    reviewed: graded.totalAnswers,
    correctAnswers: graded.correctAnswers,
    xpEarned,
    xpToday: (mutation.data as { xp_today: number }).xp_today,
    nextDuePreview: progressRows.slice(0, 5).map((row) => ({
      vocabId: row.vocab_id,
      nextReviewAt: row.next_review_at,
      result: row.last_result
    }))
  };
}
