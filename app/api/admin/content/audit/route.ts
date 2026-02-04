import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/authz";
import { jsonError } from "@/lib/http";
import { getContentAudit } from "@/lib/content-audit";

export async function GET() {
  const admin = await requireAdmin();
  if (!admin.isAdmin) {
    return jsonError(admin.error === "Unauthorized" ? 401 : 403, "forbidden", "Admin access required.");
  }

  try {
    const audit = await getContentAudit();
    return NextResponse.json(audit);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to audit content.";
    return jsonError(500, "content_audit_failed", message);
  }
}
