import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/authz";
import { jsonError } from "@/lib/http";
import { getWeakWordsDrill } from "@/lib/drill";
import { getRequestId, trackError, trackEvent } from "@/lib/telemetry";

export async function GET(request: NextRequest) {
  const requestId = getRequestId(request);
  const auth = await requireUser();
  if (!auth.user) {
    return jsonError(401, "unauthorized", "Sign in is required.", requestId);
  }

  try {
    const items = await getWeakWordsDrill(auth.user.id);
    trackEvent("drill_load_success", { requestId, itemCount: items.length });
    return NextResponse.json({ items }, { headers: { "x-request-id": requestId } });
  } catch (error) {
    trackError("drill_load_failed", error, { requestId });
    return jsonError(500, "drill_load_failed", error instanceof Error ? error.message : "Unknown error", requestId);
  }
}
