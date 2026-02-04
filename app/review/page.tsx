import { redirect } from "next/navigation";
import { createServerSupabaseClient } from "@/lib/supabase-server";
import { ReviewSession } from "@/components/review-session";

function addDaysIso(days: number) {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
}

export default async function ReviewPage() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const nowIso = new Date().toISOString();
  const in3Iso = addDaysIso(3);
  const in7Iso = addDaysIso(7);
  const in30Iso = addDaysIso(30);

  const [dueNow, due3, due7, due30, dueLater] = await Promise.all([
    supabase
      .from("user_word_progress")
      .select("vocab_id", { count: "exact", head: true })
      .eq("user_id", user.id)
      .lte("next_review_at", nowIso),
    supabase
      .from("user_word_progress")
      .select("vocab_id", { count: "exact", head: true })
      .eq("user_id", user.id)
      .gt("next_review_at", nowIso)
      .lte("next_review_at", in3Iso),
    supabase
      .from("user_word_progress")
      .select("vocab_id", { count: "exact", head: true })
      .eq("user_id", user.id)
      .gt("next_review_at", in3Iso)
      .lte("next_review_at", in7Iso),
    supabase
      .from("user_word_progress")
      .select("vocab_id", { count: "exact", head: true })
      .eq("user_id", user.id)
      .gt("next_review_at", in7Iso)
      .lte("next_review_at", in30Iso),
    supabase
      .from("user_word_progress")
      .select("vocab_id", { count: "exact", head: true })
      .eq("user_id", user.id)
      .gt("next_review_at", in30Iso)
  ]);

  return (
    <main className="page-stack">
      <section className="card">
        <h1>Review Queue</h1>
        <p className="label">Due words from your spaced repetition schedule.</p>
        <div className="grid stats" style={{ marginTop: "1rem" }}>
          <article className="stat">
            <span className="label">Due now</span>
            <span className="value">{dueNow.count ?? 0}</span>
          </article>
          <article className="stat">
            <span className="label">Due in 1-3 days</span>
            <span className="value">{due3.count ?? 0}</span>
          </article>
          <article className="stat">
            <span className="label">Due in 4-7 days</span>
            <span className="value">{due7.count ?? 0}</span>
          </article>
          <article className="stat">
            <span className="label">Due in 8-30 days</span>
            <span className="value">{due30.count ?? 0}</span>
          </article>
          <article className="stat">
            <span className="label">Due later</span>
            <span className="value">{dueLater.count ?? 0}</span>
          </article>
        </div>
      </section>

      <ReviewSession />
    </main>
  );
}
