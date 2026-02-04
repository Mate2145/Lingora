import "server-only";
import { createServerSupabaseClient } from "@/lib/supabase-server";

export async function getProgressSummary(userId: string) {
  const supabase = await createServerSupabaseClient();
  const now = new Date();
  const d7 = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const d30 = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString();

  const [attempts7, attempts30, activity30, progress, attemptsForAccuracy] = await Promise.all([
    supabase.from("lesson_attempts").select("id", { count: "exact", head: true }).eq("user_id", userId).gte("completed_at", d7),
    supabase.from("lesson_attempts").select("id", { count: "exact", head: true }).eq("user_id", userId).gte("completed_at", d30),
    supabase
      .from("daily_activity")
      .select("activity_date,xp_earned")
      .eq("user_id", userId)
      .gte("activity_date", d30.slice(0, 10))
      .order("activity_date", { ascending: true }),
    supabase
      .from("user_word_progress")
      .select("vocab_id,last_result,next_review_at")
      .eq("user_id", userId),
    supabase
      .from("lesson_attempts")
      .select("score")
      .eq("user_id", userId)
      .gte("completed_at", d30)
      .order("completed_at", { ascending: false })
      .limit(50)
  ]);

  if (attempts7.error || attempts30.error || activity30.error || progress.error || attemptsForAccuracy.error) {
    throw new Error("Failed to compute progress summary.");
  }

  const weakVocabIds = (progress.data ?? []).filter((row) => row.last_result === "incorrect").map((row) => row.vocab_id);
  const weakVocabResult = weakVocabIds.length
    ? await supabase.from("vocab_items").select("id,lemma").in("id", weakVocabIds)
    : { data: [], error: null };

  if (weakVocabResult.error) {
    throw new Error("Failed to resolve weak-word lemmas.");
  }
  const lemmaById = new Map((weakVocabResult.data ?? []).map((row) => [row.id, row.lemma]));

  const xpTrend = (activity30.data ?? []).map((row) => ({ date: row.activity_date, xp: row.xp_earned }));
  const recentScores = (attemptsForAccuracy.data ?? []).map((row) => row.score);
  const avgScore = recentScores.length
    ? Math.round(recentScores.reduce((sum, val) => sum + val, 0) / recentScores.length)
    : 0;

  const weakWords = (progress.data ?? [])
    .filter((row) => row.last_result === "incorrect")
    .slice(0, 20)
    .map((row) => ({
      vocabId: row.vocab_id,
      lemma: lemmaById.get(row.vocab_id) ?? "",
      nextReviewAt: row.next_review_at
    }));

  return {
    lessonsCompleted7d: attempts7.count ?? 0,
    lessonsCompleted30d: attempts30.count ?? 0,
    reviewAccuracyEstimate: avgScore,
    xpTrend,
    weakWords
  };
}
