import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/authz";
import { ensureTrustedOrigin, jsonError } from "@/lib/http";
import { createServerSupabaseClient } from "@/lib/supabase-server";
import { getRequestId } from "@/lib/telemetry";

type Params = { params: Promise<{ sessionId: string }> };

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

  const { sessionId } = await context.params;
  const supabase = await createServerSupabaseClient();

  const updateResult = await supabase
    .from("lesson_sessions")
    .update({ canceled_at: new Date().toISOString() })
    .eq("id", sessionId)
    .eq("user_id", auth.user.id)
    .is("consumed_at", null)
    .is("canceled_at", null)
    .gt("expires_at", new Date().toISOString())
    .select("id")
    .maybeSingle();

  if (updateResult.error) {
    return jsonError(500, "session_cancel_failed", "Unable to cancel lesson session.", requestId);
  }

  if (!updateResult.data) {
    return jsonError(404, "session_not_active", "No active lesson session found to cancel.", requestId);
  }

  return NextResponse.json({ canceled: true, sessionId }, { headers: { "x-request-id": requestId } });
}
