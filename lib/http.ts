import { NextRequest, NextResponse } from "next/server";
import { serverEnv } from "@/lib/env-server";

export function jsonError(status: number, code: string, message: string, requestId?: string) {
  return NextResponse.json({ error: { code, message, requestId: requestId ?? null } }, { status });
}

export function ensureTrustedOrigin(request: NextRequest) {
  const origin = request.headers.get("origin");

  if (!origin) {
    return null;
  }

  if (serverEnv.allowedOrigins.has(origin)) {
    return null;
  }

  return jsonError(403, "untrusted_origin", "Request origin is not allowed.");
}
