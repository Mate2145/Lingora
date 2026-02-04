import "server-only";
import { z } from "zod";
import { env } from "@/lib/env";

const serverEnvSchema = z.object({
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
  LINGORA_ALLOWED_ORIGINS: z.string().optional()
});

const parsed = serverEnvSchema.safeParse({
  SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
  LINGORA_ALLOWED_ORIGINS: process.env.LINGORA_ALLOWED_ORIGINS
});

if (!parsed.success) {
  console.error("Invalid server environment variables", parsed.error.flatten().fieldErrors);
  throw new Error("Invalid server environment configuration");
}

const configuredOrigins = (parsed.data.LINGORA_ALLOWED_ORIGINS ?? "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

export const serverEnv = {
  ...env,
  supabaseServiceRoleKey: parsed.data.SUPABASE_SERVICE_ROLE_KEY,
  allowedOrigins: new Set([env.appUrl, ...configuredOrigins])
};
