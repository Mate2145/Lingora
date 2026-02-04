import { redirect } from "next/navigation";
import { requireUser } from "@/lib/authz";
import { getProgressSummary } from "@/lib/progress";

export default async function ProgressPage() {
  const auth = await requireUser();
  if (!auth.user) {
    redirect("/login");
  }

  const summary = await getProgressSummary(auth.user.id);

  return (
    <main className="page-stack">
      <section className="card">
        <h1>Progress</h1>
        <p className="label">Your 7/30-day study performance and weak-word signals.</p>
        <div className="grid stats" style={{ marginTop: "1rem" }}>
          <article className="stat">
            <span className="label">Lessons (7d)</span>
            <span className="value">{summary.lessonsCompleted7d}</span>
          </article>
          <article className="stat">
            <span className="label">Lessons (30d)</span>
            <span className="value">{summary.lessonsCompleted30d}</span>
          </article>
          <article className="stat">
            <span className="label">Accuracy estimate</span>
            <span className="value">{summary.reviewAccuracyEstimate}%</span>
          </article>
        </div>
      </section>

      <section className="card">
        <h2>XP trend (30d)</h2>
        <div className="path-list" style={{ marginTop: "0.8rem" }}>
          {summary.xpTrend.length === 0 ? (
            <p className="label">No XP activity in the last 30 days.</p>
          ) : (
            summary.xpTrend.map((row) => (
              <article key={row.date} className="path-node">
                <strong>{row.date}</strong>
                <small>{row.xp} XP</small>
              </article>
            ))
          )}
        </div>
      </section>

      <section className="card">
        <h2>Weak words</h2>
        <div className="path-list" style={{ marginTop: "0.8rem" }}>
          {summary.weakWords.length === 0 ? (
            <p className="label">No weak words detected right now.</p>
          ) : (
            summary.weakWords.slice(0, 15).map((word) => (
              <article key={word.vocabId} className="path-node">
                <strong>{word.lemma}</strong>
                <small>Next review: {new Date(word.nextReviewAt).toLocaleString()}</small>
              </article>
            ))
          )}
        </div>
      </section>
    </main>
  );
}
