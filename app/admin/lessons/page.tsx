import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/authz";
import { AdminLessonSplitForm } from "@/components/admin-lesson-split-form";

export default async function AdminLessonToolsPage() {
  const admin = await requireAdmin();
  if (!admin.isAdmin) {
    redirect(admin.error === "Unauthorized" ? "/login" : "/dashboard");
  }

  return (
    <main className="page-stack">
      <section className="card">
        <h1>Lesson Tools</h1>
        <p className="label">Administrative tools for balancing and splitting lesson word mappings.</p>
        <p style={{ marginTop: "0.75rem" }}>
          Use this to split a large source lesson into equal parts (for example: 100 words into 5 lessons of 20).
        </p>
      </section>
      <AdminLessonSplitForm />
    </main>
  );
}
