import { NextRequest, NextResponse } from "next/server";
import { ensureTrustedOrigin, jsonError } from "@/lib/http";
import { requireAdmin } from "@/lib/authz";
import { lessonSplitSchema } from "@/lib/validation";
import { splitLessonIntoParts } from "@/lib/lesson-split";
import { getRequestId, trackError, trackEvent } from "@/lib/telemetry";

export async function POST(request: NextRequest) {
  const requestId = getRequestId(request);
  const originError = ensureTrustedOrigin(request);
  if (originError) {
    return originError;
  }

  const admin = await requireAdmin();
  if (!admin.isAdmin) {
    return jsonError(admin.error === "Unauthorized" ? 401 : 403, "forbidden", "Admin access required.", requestId);
  }

  const parsed = lessonSplitSchema.safeParse(await request.json());
  if (!parsed.success) {
    return jsonError(400, "invalid_payload", "Lesson split payload is invalid.", requestId);
  }

  try {
    const result = await splitLessonIntoParts(parsed.data);
    trackEvent("admin_lesson_split_success", {
      requestId,
      sourceLessonId: result.sourceLessonId,
      lessons: result.createdOrUpdatedLessons,
      words: result.totalWordsProcessed
    });
    return NextResponse.json({ accepted: true, ...result }, { headers: { "x-request-id": requestId } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unexpected split failure.";
    trackError("admin_lesson_split_failed", error, { requestId });
    return jsonError(500, "split_failed", message, requestId);
  }
}
