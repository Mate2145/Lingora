import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/authz";
import { ensureTrustedOrigin, jsonError } from "@/lib/http";
import { todayUtcDateString } from "@/lib/dates";
import { submitWeakWordsDrill } from "@/lib/drill";
import { reviewSubmitSchema } from "@/lib/validation";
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
    return jsonError(400, "invalid_payload", "Drill payload is invalid.", requestId);
  }

  try {
    const result = await submitWeakWordsDrill(auth.user.id, parsed.data.items, todayUtcDateString());
    trackEvent("drill_submit_success", { requestId, reviewed: result.reviewed, correct: result.correctAnswers });
    return NextResponse.json(result, { headers: { "x-request-id": requestId } });
  } catch (error) {
    trackError("drill_submit_failed", error, { requestId });
    return jsonError(500, "drill_submit_failed", error instanceof Error ? error.message : "Unknown error", requestId);
  }
}
