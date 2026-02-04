import { randomUUID } from "crypto";
import { NextRequest } from "next/server";

export function getRequestId(request: NextRequest) {
  return request.headers.get("x-request-id") || randomUUID();
}

export function trackEvent(name: string, details: Record<string, unknown>) {
  console.info(`[telemetry] ${name}`, JSON.stringify(sanitize(details)));
}

export function trackError(name: string, error: unknown, details: Record<string, unknown>) {
  const message = error instanceof Error ? error.message : "unknown_error";
  console.error(`[telemetry] ${name}`, JSON.stringify(sanitize({ ...details, error: message })));
}

function sanitize(input: Record<string, unknown>) {
  const blockedKeys = new Set(["password", "token", "authorization", "service_role_key", "anon_key"]);
  const output: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(input)) {
    if (blockedKeys.has(key.toLowerCase())) {
      output[key] = "[redacted]";
    } else {
      output[key] = value;
    }
  }

  return output;
}
