import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/authz";
import { getContentAudit } from "@/lib/content-audit";

export default async function AdminContentPage() {
  const admin = await requireAdmin();
  if (!admin.isAdmin) {
    redirect(admin.error === "Unauthorized" ? "/login" : "/dashboard");
  }

  const audit = await getContentAudit();

  return (
    <main className="page-stack">
      <section className="card">
        <h1>Content Quality</h1>
        <p className="label">Audit translation coverage, example coverage, and lesson balance.</p>
        <div className="grid stats" style={{ marginTop: "1rem" }}>
          <article className="stat">
            <span className="label">Words in lessons</span>
            <span className="value">{audit.summary.sourceWordsInLessons}</span>
          </article>
          <article className="stat">
            <span className="label">Missing translations</span>
            <span className="value">{audit.summary.missingTranslationCount}</span>
          </article>
          <article className="stat">
            <span className="label">Missing examples</span>
            <span className="value">{audit.summary.missingExampleCount}</span>
          </article>
        </div>
      </section>

      <section className="card">
        <h2>Lesson balance</h2>
        <div className="path-list" style={{ marginTop: "0.8rem" }}>
          {audit.issues.lessonBalance.map((lesson) => (
            <article key={lesson.lessonId} className="path-node">
              <div>
                <strong>
                  Unit {lesson.unit} - {lesson.title}
                </strong>
                <small>{lesson.wordCount} words</small>
              </div>
              <span className="badge">{lesson.status}</span>
            </article>
          ))}
        </div>
      </section>

      <section className="card">
        <h2>Top quality issues</h2>
        <div className="grid" style={{ marginTop: "0.8rem" }}>
          <article className="stat">
            <span className="label">Missing translations (first 10)</span>
            <span style={{ fontSize: "0.9rem" }}>
              {audit.issues.missingTranslations.slice(0, 10).map((row) => row.lemma).join(", ") || "None"}
            </span>
          </article>
          <article className="stat">
            <span className="label">Missing examples (first 10)</span>
            <span style={{ fontSize: "0.9rem" }}>
              {audit.issues.missingExamples.slice(0, 10).map((row) => row.lemma).join(", ") || "None"}
            </span>
          </article>
          <article className="stat">
            <span className="label">Duplicate translation mappings (first 10)</span>
            <span style={{ fontSize: "0.9rem" }}>
              {audit.issues.duplicateTranslations
                .slice(0, 10)
                .map((row) => `${row.lemma} (${row.count})`)
                .join(", ") || "None"}
            </span>
          </article>
        </div>
      </section>
    </main>
  );
}
