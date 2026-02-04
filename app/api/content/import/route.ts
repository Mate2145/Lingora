import { NextRequest, NextResponse } from "next/server";
import { ensureTrustedOrigin, jsonError } from "@/lib/http";
import { requireAdmin } from "@/lib/authz";
import { importPayloadSchema } from "@/lib/validation";
import { importVocabulary } from "@/lib/content-import";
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

  const parsed = importPayloadSchema.safeParse(await request.json());
  if (!parsed.success) {
    return jsonError(400, "invalid_payload", "Import payload does not match required schema.", requestId);
  }

  try {
    const result = await importVocabulary(parsed.data);
    trackEvent("admin_import_success", {
      requestId,
      rows: result.acceptedRows,
      source: result.sourceLanguageCode,
      target: result.targetLanguageCode
    });
    return NextResponse.json(
      {
        accepted: true,
        ...result
      },
      { headers: { "x-request-id": requestId } }
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unexpected import failure.";
    trackError("admin_import_failed", error, { requestId });
    return jsonError(500, "import_failed", message, requestId);
  }
}
