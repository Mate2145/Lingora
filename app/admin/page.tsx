import Link from "next/link";
import type { Route } from "next";
import { redirect } from "next/navigation";
import { getAdminHealth, getAdminStats } from "@/lib/admin-metrics";
import { requireAdmin } from "@/lib/authz";

export default async function AdminPage() {
  const admin = await requireAdmin();
  if (!admin.isAdmin) {
    redirect(admin.error === "Unauthorized" ? "/login" : "/dashboard");
  }

  const [stats, health] = await Promise.all([getAdminStats(), getAdminHealth()]);

  return (
    <main className="page-stack">
      <section className="card">
        <h1>Admin Console</h1>
        <p className="label">Operational and usage metrics for the Lingora beta.</p>
        <div className="grid stats" style={{ marginTop: "1rem" }}>
          <article className="stat">
            <span className="label">Tracked learners</span>
            <span className="value">{stats.trackedLearners}</span>
          </article>
          <article className="stat">
            <span className="label">Lessons (24h)</span>
            <span className="value">{stats.lessonsCompleted24h}</span>
          </article>
          <article className="stat">
            <span className="label">Active learners (7d)</span>
            <span className="value">{stats.weeklyActiveLearners}</span>
          </article>
        </div>
      </section>

      <section className="card">
        <h2>Database and API health</h2>
        <div className="grid stats" style={{ marginTop: "1rem" }}>
          <article className="stat">
            <span className="label">DB reachable</span>
            <span className="value">{health.database.reachable ? "Yes" : "No"}</span>
          </article>
          <article className="stat">
            <span className="label">DB latency</span>
            <span className="value">{health.database.latencyMs} ms</span>
          </article>
          <article className="stat">
            <span className="label">Review queue due</span>
            <span className="value">{stats.reviewsDueNow}</span>
          </article>
        </div>
        <p className="label" style={{ marginTop: "0.75rem" }}>
          API status: {health.api.status} • updated {new Date(health.generatedAt).toLocaleString()}
        </p>
        <div className="row" style={{ marginTop: "0.8rem" }}>
          <Link href="/admin/import" className="btn-primary">
            Open import panel
          </Link>
          <Link href={"/admin/lessons" as Route} className="btn-ghost">
            Open lesson tools
          </Link>
          <Link href={"/admin/content" as Route} className="btn-ghost">
            Open content audit
          </Link>
        </div>
      </section>
    </main>
  );
}
