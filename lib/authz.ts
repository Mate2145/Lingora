import "server-only";
import { createAdminClient } from "@/lib/supabase-admin";
import { createServerSupabaseClient } from "@/lib/supabase-server";

export async function requireUser() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
    error
  } = await supabase.auth.getUser();

  if (error || !user) {
    return { user: null, error: "Unauthorized" };
  }

  return { user, error: null };
}

export async function requireAdmin() {
  const authResult = await requireUser();
  if (!authResult.user) {
    return { user: null, isAdmin: false, error: "Unauthorized" };
  }

  const adminClient = createAdminClient();
  const { data, error } = await adminClient
    .from("user_roles")
    .select("role")
    .eq("user_id", authResult.user.id)
    .eq("role", "admin")
    .maybeSingle();

  if (error || !data) {
    return { user: authResult.user, isAdmin: false, error: "Forbidden" };
  }

  return { user: authResult.user, isAdmin: true, error: null };
}
