import { NextResponse } from "next/server";
import { jsonError } from "@/lib/http";
import { requireUser } from "@/lib/authz";
import { createServerSupabaseClient } from "@/lib/supabase-server";
import { todayUtcDateString } from "@/lib/dates";

export async function GET() {
  const auth = await requireUser();
  if (!auth.user) {
    return jsonError(401, "unauthorized", "Sign in is required.");
  }

  const today = todayUtcDateString();
  const supabase = await createServerSupabaseClient();

  const [streakResult, activityResult, goalResult, dueResult, lessonsResult] = await Promise.all([
    supabase
      .from("streak_state")
      .select("current_streak,longest_streak,last_active_date")
      .eq("user_id", auth.user.id)
      .maybeSingle(),
    supabase
      .from("daily_activity")
      .select("xp_earned,lessons_completed")
      .eq("user_id", auth.user.id)
      .eq("activity_date", today)
      .maybeSingle(),
    supabase.from("daily_goals").select("xp_goal").eq("user_id", auth.user.id).maybeSingle(),
    supabase
      .from("user_word_progress")
      .select("vocab_id", { count: "exact", head: true })
      .eq("user_id", auth.user.id)
      .lte("next_review_at", new Date().toISOString()),
    supabase.from("lessons").select("id,title,order_index,lesson_words(count)").order("order_index", { ascending: true })
  ]);

  if (streakResult.error || activityResult.error || goalResult.error || dueResult.error || lessonsResult.error) {
    return jsonError(500, "dashboard_load_failed", "Unable to load dashboard data.");
  }

  const nextLesson = (lessonsResult.data ?? []).find((lesson) => lesson.lesson_words?.[0]?.count);

  const xpGoal = goalResult.data?.xp_goal ?? 50;
  const xpEarned = activityResult.data?.xp_earned ?? 0;

  return NextResponse.json({
    streak: {
      current: streakResult.data?.current_streak ?? 0,
      longest: streakResult.data?.longest_streak ?? 0,
      lastActiveDate: streakResult.data?.last_active_date ?? null
    },
    dailyGoal: {
      xpGoal,
      xpEarnedToday: xpEarned,
      completed: xpEarned >= xpGoal
    },
    review: {
      dueCount: dueResult.count ?? 0
    },
    nextLesson: nextLesson
      ? {
          id: nextLesson.id,
          title: nextLesson.title
        }
      : null
  });
}
