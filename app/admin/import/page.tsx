import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/authz";
import { AdminImportForm } from "@/components/admin-import-form";

export default async function AdminImportPage() {
  const admin = await requireAdmin();
  if (!admin.isAdmin) {
    redirect(admin.error === "Unauthorized" ? "/login" : "/dashboard");
  }

  return (
    <main className="page-stack">
      <section className="card">
        <h1>Vocabulary Import</h1>
        <p className="label">JSON import endpoint for curated and QA-reviewed entries.</p>
        <p style={{ marginTop: "0.75rem" }}>
          Includes upsert for <code>vocab_items</code>, insert for <code>translations</code>, and lesson mapping via{" "}
          <code>lesson_words</code>.
        </p>
      </section>
      <AdminImportForm />
    </main>
  );
}
