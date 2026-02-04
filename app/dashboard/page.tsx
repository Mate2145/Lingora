import Link from "next/link";
import { redirect } from "next/navigation";
import { createServerSupabaseClient } from "@/lib/supabase-server";
import { todayUtcDateString } from "@/lib/dates";

export default async function DashboardPage() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const today = todayUtcDateString();
  const [streakResult, activityResult, goalResult, dueResult, lessonsResult] = await Promise.all([
    supabase
      .from("streak_state")
      .select("current_streak")
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase
      .from("daily_activity")
      .select("xp_earned")
      .eq("user_id", user.id)
      .eq("activity_date", today)
      .maybeSingle(),
    supabase.from("daily_goals").select("xp_goal").eq("user_id", user.id).maybeSingle(),
    supabase
      .from("user_word_progress")
      .select("vocab_id", { count: "exact", head: true })
      .eq("user_id", user.id)
      .lte("next_review_at", new Date().toISOString()),
    supabase.from("lessons").select("id,title,order_index,lesson_words(count)").order("order_index", { ascending: true })
  ]);

  const nextLesson = (lessonsResult.data ?? []).find((lesson) => lesson.lesson_words?.[0]?.count);

  const streak = streakResult.data?.current_streak ?? 0;
  const xpToday = activityResult.data?.xp_earned ?? 0;
  const xpGoal = goalResult.data?.xp_goal ?? 50;
  const dueCount = dueResult.count ?? 0;

  return (
    <main className="page-stack">
      <section className="card">
        <h1>Dashboard</h1>
        <p className="label">Your daily learning pulse.</p>
        <div className="grid stats" style={{ marginTop: "1rem" }}>
          <article className="stat">
            <span className="label">Current streak</span>
            <span className="value">{streak} days</span>
          </article>
          <article className="stat">
            <span className="label">XP today</span>
            <span className="value">
              {xpToday} / {xpGoal}
            </span>
          </article>
          <article className="stat">
            <span className="label">Reviews due</span>
            <span className="value">{dueCount}</span>
          </article>
        </div>
      </section>

      <section className="card">
        <h2>Next steps</h2>
        <div className="row" style={{ marginTop: "0.8rem" }}>
          <Link href="/learn" className="btn-primary">
            {nextLesson ? `Continue: ${nextLesson.title}` : "Continue lesson path"}
          </Link>
          <Link href="/review" className="btn-ghost">
            Clear review queue
          </Link>
        </div>
      </section>
    </main>
  );
}
