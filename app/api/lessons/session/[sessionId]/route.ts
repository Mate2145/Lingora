import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/authz";
import { jsonError } from "@/lib/http";
import { sanitizeQuestions, type SessionQuestion } from "@/lib/lessons";
import { createServerSupabaseClient } from "@/lib/supabase-server";
import { getRequestId } from "@/lib/telemetry";

type Params = { params: Promise<{ sessionId: string }> };

export async function GET(request: NextRequest, context: Params) {
  const requestId = getRequestId(request);
  const auth = await requireUser();
  if (!auth.user) {
    return jsonError(401, "unauthorized", "Sign in is required.", requestId);
  }

  const { sessionId } = await context.params;
  const supabase = await createServerSupabaseClient();
  const sessionResult = await supabase
    .from("lesson_sessions")
    .select("id,lesson_id,questions,expires_at,consumed_at,canceled_at")
    .eq("id", sessionId)
    .eq("user_id", auth.user.id)
    .maybeSingle();

  if (sessionResult.error || !sessionResult.data) {
    return jsonError(404, "session_not_found", "Lesson session not found.", requestId);
  }

  if (sessionResult.data.consumed_at) {
    return jsonError(409, "session_consumed", "This lesson session has already been submitted.", requestId);
  }

  if (sessionResult.data.canceled_at) {
    return jsonError(409, "session_canceled", "This lesson session was canceled.", requestId);
  }

  if (new Date(sessionResult.data.expires_at).getTime() < Date.now()) {
    return jsonError(410, "session_expired", "This lesson session has expired. Start a new one.", requestId);
  }

  const lessonResult = await supabase.from("lessons").select("id,title").eq("id", sessionResult.data.lesson_id).maybeSingle();
  if (lessonResult.error || !lessonResult.data) {
    return jsonError(404, "lesson_not_found", "Lesson not found for this session.", requestId);
  }

  return NextResponse.json(
    {
      sessionId: sessionResult.data.id,
      lesson: lessonResult.data,
      expiresAt: sessionResult.data.expires_at,
      questions: sanitizeQuestions(sessionResult.data.questions as SessionQuestion[])
    },
    { headers: { "x-request-id": requestId } }
  );
}
