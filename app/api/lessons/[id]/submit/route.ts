import { NextRequest, NextResponse } from "next/server";
import { calculateLessonXp, nextIntervalDays } from "@/lib/srs";
import { ensureTrustedOrigin, jsonError } from "@/lib/http";
import { requireUser } from "@/lib/authz";
import { lessonSubmitSchema } from "@/lib/validation";
import { createServerSupabaseClient } from "@/lib/supabase-server";
import { computeStreak, todayUtcDateString } from "@/lib/dates";
import { gradeSession, summarizeGradedByVocab } from "@/lib/lessons";
import { getRequestId, trackError, trackEvent } from "@/lib/telemetry";

type Params = { params: Promise<{ id: string }> };

type SessionQuestion = {
  id: string;
  vocabId: string;
  exerciseType: "mcq" | "type" | "sentence";
  direction: "source_to_target" | "target_to_source";
  prompt: string;
  options?: string[];
  expectedAnswer: string;
};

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

  const parsed = lessonSubmitSchema.safeParse(await request.json());
  if (!parsed.success) {
    return jsonError(400, "invalid_payload", "Answers payload is invalid.", requestId);
  }

  const { id: lessonId } = await context.params;
  const supabase = await createServerSupabaseClient();

  const sessionResult = await supabase
    .from("lesson_sessions")
    .select("id,pair_id,questions,expires_at,consumed_at,canceled_at")
    .eq("id", parsed.data.sessionId)
    .eq("lesson_id", lessonId)
    .eq("user_id", auth.user.id)
    .maybeSingle();

  if (sessionResult.error || !sessionResult.data) {
    return jsonError(404, "session_not_found", "Lesson session not found.", requestId);
  }

  if (sessionResult.data.consumed_at) {
    return jsonError(409, "session_consumed", "This lesson session has already been submitted.", requestId);
  }

  if (sessionResult.data.canceled_at) {
    return jsonError(409, "session_canceled", "This lesson session was canceled. Start a new one.", requestId);
  }

  if (new Date(sessionResult.data.expires_at).getTime() < Date.now()) {
    return jsonError(410, "session_expired", "This lesson session has expired. Start a new one.", requestId);
  }

  const session = sessionResult.data;
  const questions = (session.questions as Array<SessionQuestion & { correct?: string }>).map((question) => ({
    ...question,
    expectedAnswer: question.expectedAnswer ?? question.correct ?? ""
  }));
  const graded = gradeSession(questions, parsed.data.answers);

  if (graded.totalAnswers === 0) {
    return jsonError(400, "session_empty", "Session has no questions.", requestId);
  }

  const score = Math.round((graded.correctAnswers / graded.totalAnswers) * 100);
  const xpEarned = calculateLessonXp(graded.correctAnswers, graded.totalAnswers);
  const today = todayUtcDateString();

  const streakResult = await supabase
    .from("streak_state")
    .select("current_streak,longest_streak,last_active_date")
    .eq("user_id", auth.user.id)
    .maybeSingle();

  if (streakResult.error) {
    return jsonError(500, "streak_load_failed", "Unable to load streak state.", requestId);
  }

  const streakCalc = computeStreak(
    streakResult.data?.current_streak ?? 0,
    streakResult.data?.longest_streak ?? 0,
    streakResult.data?.last_active_date ?? null,
    today
  );

  const perVocabResults = summarizeGradedByVocab(graded.graded);

  const existingProgressResult = await supabase
    .from("user_word_progress")
    .select("vocab_id,interval_days")
    .eq("user_id", auth.user.id)
    .eq("pair_id", session.pair_id)
    .in(
      "vocab_id",
      perVocabResults.map((row) => row.vocabId)
    );

  if (existingProgressResult.error) {
    return jsonError(500, "progress_load_failed", "Unable to load word progress.", requestId);
  }

  const intervalByVocab = new Map((existingProgressResult.data ?? []).map((row) => [row.vocab_id, row.interval_days]));

  const progressRows = perVocabResults.map((result) => {
    const previousInterval = intervalByVocab.get(result.vocabId) ?? 1;
    const intervalDays = nextIntervalDays(previousInterval, result.correct);
    const nextReviewAt = new Date(Date.now() + intervalDays * 24 * 60 * 60 * 1000).toISOString();

    return {
      vocab_id: result.vocabId,
      interval_days: intervalDays,
      next_review_at: nextReviewAt,
      last_result: result.correct ? "correct" : "incorrect"
    };
  });

  const mutationResult = await supabase.rpc("submit_lesson_session", {
    p_session_id: session.id,
    p_lesson_id: lessonId,
    p_score: score,
    p_xp_earned: xpEarned,
    p_today: today,
    p_current_streak: streakCalc.currentStreak,
    p_longest_streak: streakCalc.longestStreak,
    p_progress: progressRows
  });

  if (mutationResult.error || !mutationResult.data) {
    trackError("lesson_submit_failed", mutationResult.error, { requestId, lessonId });
    return jsonError(500, "lesson_submit_failed", "Unable to complete lesson submission.", requestId);
  }

  const activity = mutationResult.data as { xp_today: number; lessons_today: number };

  trackEvent("lesson_submit_success", { requestId, lessonId, score, xpEarned });
  return NextResponse.json(
    {
      lessonId,
      score,
      xpEarned,
      correctAnswers: graded.correctAnswers,
      totalAnswers: graded.totalAnswers,
      streak: {
        current: streakCalc.currentStreak,
        longest: streakCalc.longestStreak
      },
      activity: {
        xpToday: activity.xp_today,
        lessonsToday: activity.lessons_today
      }
    },
    { headers: { "x-request-id": requestId } }
  );
}
