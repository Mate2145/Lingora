import { NextRequest, NextResponse } from "next/server";
import { jsonError } from "@/lib/http";
import { requireUser } from "@/lib/authz";
import { createServerSupabaseClient } from "@/lib/supabase-server";
import { buildReviewOptions } from "@/lib/review";
import { getRequestId, trackError, trackEvent } from "@/lib/telemetry";

export async function GET(request: NextRequest) {
  const requestId = getRequestId(request);
  const auth = await requireUser();
  if (!auth.user) {
    return jsonError(401, "unauthorized", "Sign in is required.", requestId);
  }

  const supabase = await createServerSupabaseClient();
  const nowIso = new Date().toISOString();

  const dueRows = await supabase
    .from("user_word_progress")
    .select("vocab_id,pair_id,next_review_at")
    .eq("user_id", auth.user.id)
    .lte("next_review_at", nowIso)
    .order("next_review_at", { ascending: true })
    .limit(20);

  if (dueRows.error || !dueRows.data) {
    trackError("review_next_load_failed", dueRows.error, { requestId });
    return jsonError(500, "review_load_failed", "Unable to load review queue.", requestId);
  }

  const vocabIds = dueRows.data.map((row) => row.vocab_id);
  if (vocabIds.length === 0) {
    return NextResponse.json({ items: [] });
  }

  const vocabRows = await supabase.from("vocab_items").select("id,lemma").in("id", vocabIds);
  const promptById = new Map((vocabRows.data ?? []).map((row) => [row.id, row.lemma]));

  const translations = await supabase
    .from("translations")
    .select("source_vocab_id,target_vocab_id")
    .in("source_vocab_id", vocabIds);

  if (translations.error || !translations.data) {
    return jsonError(500, "review_translations_failed", "Unable to load review translations.", requestId);
  }

  const targetIds = Array.from(new Set(translations.data.map((row) => row.target_vocab_id)));
  const targetRows = await supabase.from("vocab_items").select("id,lemma").in("id", targetIds);
  const targetLemmaById = new Map((targetRows.data ?? []).map((row) => [row.id, row.lemma]));

  const candidatePool = (targetRows.data ?? []).map((row) => row.lemma);
  const targetBySourceId = new Map<string, string>();
  for (const row of translations.data) {
    const targetLemma = targetLemmaById.get(row.target_vocab_id);
    if (targetLemma) {
      targetBySourceId.set(row.source_vocab_id, targetLemma);
    }
  }

  const items = dueRows.data
    .map((row) => {
      const correctAnswer = targetBySourceId.get(row.vocab_id);
      const prompt = promptById.get(row.vocab_id);
      if (!correctAnswer || !prompt) {
        return null;
      }

      return {
        vocabId: row.vocab_id,
        pairId: row.pair_id,
        dueAt: row.next_review_at,
        direction: "source_to_target" as const,
        prompt,
        options: buildReviewOptions(correctAnswer, candidatePool)
      };
    })
    .filter((row): row is NonNullable<typeof row> => Boolean(row));

  trackEvent("review_next_success", { requestId, itemCount: items.length });
  return NextResponse.json({ items }, { headers: { "x-request-id": requestId } });
}
