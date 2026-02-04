import "server-only";
import { createAdminClient } from "@/lib/supabase-admin";

export async function getAdminStats() {
  const supabase = createAdminClient();
  const now = new Date();
  const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();
  const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();

  const [activityUsers, recentLessons, weeklyActive, reviewsDue] = await Promise.all([
    supabase.from("daily_activity").select("user_id", { count: "exact", head: true }),
    supabase.from("lesson_attempts").select("id", { count: "exact", head: true }).gte("completed_at", oneDayAgo),
    supabase.from("lesson_attempts").select("user_id").gte("completed_at", sevenDaysAgo),
    supabase
      .from("user_word_progress")
      .select("user_id", { count: "exact", head: true })
      .lte("next_review_at", now.toISOString())
  ]);

  return {
    trackedLearners: activityUsers.count ?? 0,
    lessonsCompleted24h: recentLessons.count ?? 0,
    weeklyActiveLearners: new Set((weeklyActive.data ?? []).map((row) => row.user_id)).size,
    reviewsDueNow: reviewsDue.count ?? 0
  };
}

export async function getAdminHealth() {
  const supabase = createAdminClient();
  const start = Date.now();
  const ping = await supabase.from("languages").select("id", { count: "exact", head: true });
  const latencyMs = Date.now() - start;

  return {
    database: {
      reachable: !ping.error,
      latencyMs,
      languagesSeeded: ping.count ?? 0
    },
    api: {
      status: ping.error ? "degraded" : "ok"
    },
    generatedAt: new Date().toISOString()
  };
}
