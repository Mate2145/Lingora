import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/authz";
import { jsonError } from "@/lib/http";
import { getAdminHealth } from "@/lib/admin-metrics";

export async function GET() {
  const admin = await requireAdmin();
  if (!admin.isAdmin) {
    return jsonError(admin.error === "Unauthorized" ? 401 : 403, "forbidden", "Admin access required.");
  }

  const health = await getAdminHealth();
  return NextResponse.json(health);
}
