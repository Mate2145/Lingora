import { NextResponse } from "next/server";
import { requireUser } from "@/lib/authz";
import { jsonError } from "@/lib/http";
import { getProgressSummary } from "@/lib/progress";

export async function GET() {
  const auth = await requireUser();
  if (!auth.user) {
    return jsonError(401, "unauthorized", "Sign in is required.");
  }

  try {
    const summary = await getProgressSummary(auth.user.id);
    return NextResponse.json(summary);
  } catch (error) {
    return jsonError(500, "progress_summary_failed", error instanceof Error ? error.message : "Unknown error");
  }
}
