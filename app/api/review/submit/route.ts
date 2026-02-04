import { NextRequest, NextResponse } from "next/server";
import { ensureTrustedOrigin, jsonError } from "@/lib/http";
import { requireUser } from "@/lib/authz";
import { createServerSupabaseClient } from "@/lib/supabase-server";
import { reviewSubmitSchema } from "@/lib/validation";
import { buildReviewProgressRows, gradeReviewItems } from "@/lib/review";
import { calculateReviewXp } from "@/lib/srs";
import { todayUtcDateString } from "@/lib/dates";
import { getRequestId, trackError, trackEvent } from "@/lib/telemetry";

export async function POST(request: NextRequest) {
  const requestId = getRequestId(request);
  const originError = ensureTrustedOrigin(request);
  if (originError) {
    return originError;
  }

  const auth = await requireUser();
  if (!auth.user) {
    return jsonError(401, "unauthorized", "Sign in is required.", requestId);
  }

  const parsed = reviewSubmitSchema.safeParse(await request.json());
  if (!parsed.success) {
    return jsonError(400, "invalid_payload", "Review payload is invalid.", requestId);
  }

  const supabase = await createServerSupabaseClient();
  const nowIso = new Date().toISOString();

  const vocabIds = parsed.data.items.map((item) => item.vocabId);

  const dueRowsResult = await supabase
    .from("user_word_progress")
    .select("vocab_id,pair_id,interval_days,next_review_at")
    .eq("user_id", auth.user.id)
    .in("vocab_id", vocabIds)
    .lte("next_review_at", nowIso);

  if (dueRowsResult.error || !dueRowsResult.data) {
    return jsonError(500, "review_load_failed", "Unable to load due review items.", requestId);
  }

  if (dueRowsResult.data.length !== vocabIds.length) {
    return jsonError(400, "review_items_invalid", "One or more items are not due for review.", requestId);
  }

  const translationsResult = await supabase
    .from("translations")
    .select("source_vocab_id,target_vocab_id")
    .in("source_vocab_id", vocabIds);

  if (translationsResult.error || !translationsResult.data) {
    return jsonError(500, "review_translations_failed", "Unable to load translation data.", requestId);
  }

  const targetIds = Array.from(new Set(translationsResult.data.map((row) => row.target_vocab_id)));
  const targetRows = await supabase.from("vocab_items").select("id,lemma").in("id", targetIds);
  const targetLemmaById = new Map((targetRows.data ?? []).map((row) => [row.id, row.lemma]));

  const dueByVocab = new Map(dueRowsResult.data.map((row) => [row.vocab_id, row]));

  const reviewItems = translationsResult.data
    .map((row) => {
      const dueRow = dueByVocab.get(row.source_vocab_id);
      const correctAnswer = targetLemmaById.get(row.target_vocab_id);
      if (!dueRow || !correctAnswer) {
        return null;
      }

      return {
        vocabId: row.source_vocab_id,
        pairId: dueRow.pair_id,
        dueAt: dueRow.next_review_at,
        prompt: "",
        correctAnswer
      };
    })
    .filter((row): row is NonNullable<typeof row> => Boolean(row));

  if (reviewItems.length !== vocabIds.length) {
    return jsonError(400, "review_items_invalid", "One or more review mappings are missing.", requestId);
  }

  const graded = gradeReviewItems(reviewItems, parsed.data.items);
  const xpEarned = calculateReviewXp(graded.correctAnswers, graded.totalAnswers);

  const previousIntervals = new Map(dueRowsResult.data.map((row) => [row.vocab_id, row.interval_days]));
  const progressRows = buildReviewProgressRows(graded.graded, auth.user.id, previousIntervals);

  const today = todayUtcDateString();
  const mutationResult = await supabase.rpc("submit_review_results", {
    p_today: today,
    p_xp_earned: xpEarned,
    p_progress: progressRows
  });

  if (mutationResult.error || !mutationResult.data) {
    trackError("review_submit_failed", mutationResult.error, { requestId, reviewed: graded.totalAnswers });
    return jsonError(500, "review_save_failed", "Unable to save review progress.", requestId);
  }

  const mutation = mutationResult.data as { xp_today: number };

  trackEvent("review_submit_success", { requestId, reviewed: graded.totalAnswers, correct: graded.correctAnswers });
  return NextResponse.json(
    {
      reviewed: graded.totalAnswers,
      correctAnswers: graded.correctAnswers,
      xpEarned,
      xpToday: mutation.xp_today,
      nextDuePreview: progressRows.slice(0, 5).map((row) => ({
        vocabId: row.vocab_id,
        nextReviewAt: row.next_review_at,
        result: row.last_result
      }))
    },
    { headers: { "x-request-id": requestId } }
  );
}
