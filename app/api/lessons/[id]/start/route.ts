import { NextRequest, NextResponse } from "next/server";
import { ensureTrustedOrigin, jsonError } from "@/lib/http";
import { requireUser } from "@/lib/authz";
import { createServerSupabaseClient } from "@/lib/supabase-server";
import { buildLessonQuestions, sanitizeQuestions } from "@/lib/lessons";
import { lessonStartSchema } from "@/lib/validation";
import { getRequestId, trackError, trackEvent } from "@/lib/telemetry";

type Params = { params: Promise<{ id: string }> };

export async function POST(request: NextRequest, context: Params) {
  const requestId = getRequestId(request);
  const originError = ensureTrustedOrigin(request);
  if (originError) {
    return originError;
  }

  const auth = await requireUser();
  if (!auth.user) {
    return jsonError(401, "unauthorized", "Sign in is required.", requestId);
  }

  let rawBody: unknown = {};
  try {
    rawBody = await request.json();
  } catch {
    rawBody = {};
  }

  const startInput = lessonStartSchema.safeParse(rawBody);
  if (!startInput.success) {
    return jsonError(400, "invalid_payload", "Lesson start payload is invalid.", requestId);
  }

  const { id: lessonId } = await context.params;
  const supabase = await createServerSupabaseClient();
  const nowIso = new Date().toISOString();

  // Mark stale sessions as canceled so one-active-session policy does not block new starts.
  await supabase
    .from("lesson_sessions")
    .update({ canceled_at: nowIso })
    .eq("user_id", auth.user.id)
    .is("consumed_at", null)
    .is("canceled_at", null)
    .lte("expires_at", nowIso);

  const activeSessionResult = await supabase
    .from("lesson_sessions")
    .select("id,lesson_id,expires_at")
    .eq("user_id", auth.user.id)
    .is("consumed_at", null)
    .is("canceled_at", null)
    .gt("expires_at", nowIso)
    .order("expires_at", { ascending: false })
    .limit(1);

  if (activeSessionResult.error) {
    trackError("lesson_start_active_session_lookup_failed", activeSessionResult.error, { requestId, lessonId });
    return jsonError(500, "active_session_lookup_failed", "Unable to check active sessions.", requestId);
  }

  const activeSession = activeSessionResult.data?.[0];
  if (activeSession) {
    return NextResponse.json(
      {
        error: {
          code: "active_session_exists",
          message: "You already have an active lesson session.",
          requestId
        },
        activeSession: {
          sessionId: activeSession.id,
          lessonId: activeSession.lesson_id,
          expiresAt: activeSession.expires_at
        }
      },
      { status: 409, headers: { "x-request-id": requestId } }
    );
  }

  const lessonResult = await supabase
    .from("lessons")
    .select("id,pair_id,title")
    .eq("id", lessonId)
    .maybeSingle();

  if (lessonResult.error || !lessonResult.data) {
    trackEvent("lesson_start_not_found", { requestId, lessonId });
    return jsonError(404, "lesson_not_found", "Lesson not found.", requestId);
  }

  const lessonWordsResult = await supabase
    .from("lesson_words")
    .select("vocab_id")
    .eq("lesson_id", lessonId);

  if (lessonWordsResult.error || !lessonWordsResult.data || lessonWordsResult.data.length === 0) {
    return jsonError(400, "lesson_empty", "Lesson has no words configured.", requestId);
  }

  const vocabIds = lessonWordsResult.data.map((row) => row.vocab_id);
  const lessonVocabResult = await supabase.from("vocab_items").select("id,lemma").in("id", vocabIds);

  if (lessonVocabResult.error || !lessonVocabResult.data || lessonVocabResult.data.length === 0) {
    return jsonError(400, "lesson_vocab_missing", "Lesson vocabulary could not be loaded.", requestId);
  }

  const lessonVocab = lessonVocabResult.data;

  const translationsResult = await supabase
    .from("translations")
    .select("source_vocab_id,target_vocab_id")
    .eq("pair_id", lessonResult.data.pair_id)
    .in("source_vocab_id", vocabIds);

  if (translationsResult.error || !translationsResult.data) {
    return jsonError(400, "translations_missing", "No translations found for this lesson.", requestId);
  }

  const targetIds = Array.from(new Set(translationsResult.data.map((row) => row.target_vocab_id)));
  const targetPoolResult = await supabase
    .from("vocab_items")
    .select("id,lemma")
    .in("id", targetIds);

  if (targetPoolResult.error || !targetPoolResult.data || targetPoolResult.data.length === 0) {
    return jsonError(400, "targets_missing", "No target vocabulary found for this lesson.", requestId);
  }

  const targetLemmaById = new Map(targetPoolResult.data.map((item) => [item.id, item.lemma]));
  const sourceLemmaById = new Map(lessonVocab.map((item) => [item.id, item.lemma]));
  const translationRows = translationsResult.data
    .map((row) => ({
      source_vocab_id: row.source_vocab_id,
      source_lemma: sourceLemmaById.get(row.source_vocab_id) ?? "",
      target_vocab_id: row.target_vocab_id,
      target_lemma: targetLemmaById.get(row.target_vocab_id) ?? ""
    }))
    .filter((row) => row.source_lemma.length > 0 && row.target_lemma.length > 0);

  const examplesResult = await supabase
    .from("example_sentences")
    .select("id,vocab_id,text,translation_text")
    .in("vocab_id", vocabIds)
    .limit(300);

  if (examplesResult.error) {
    trackError("lesson_start_example_load_failed", examplesResult.error, { requestId, lessonId });
    return jsonError(500, "examples_load_failed", "Unable to load example sentences.", requestId);
  }

  const questions = buildLessonQuestions(
    lessonVocab,
    translationRows,
    targetPoolResult.data,
    examplesResult.data ?? [],
    startInput.data.mode
  );

  if (questions.length === 0) {
    return jsonError(400, "questions_missing", "Could not generate lesson questions.", requestId);
  }

  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  const sessionInsert = await supabase
    .from("lesson_sessions")
    .insert({
      user_id: auth.user.id,
      lesson_id: lessonId,
      pair_id: lessonResult.data.pair_id,
      questions,
      expires_at: expiresAt
    })
    .select("id")
    .single();

  if (sessionInsert.error) {
    trackError("lesson_start_session_create_failed", sessionInsert.error, { requestId, lessonId });
    return jsonError(500, "session_create_failed", "Unable to create lesson session.", requestId);
  }

  trackEvent("lesson_start_success", {
    requestId,
    lessonId,
    mode: startInput.data.mode,
    questionCount: questions.length
  });
  return NextResponse.json(
    {
      lesson: { id: lessonResult.data.id, title: lessonResult.data.title },
      sessionId: sessionInsert.data.id,
      expiresAt,
      questions: sanitizeQuestions(questions)
    },
    { headers: { "x-request-id": requestId } }
  );
}
