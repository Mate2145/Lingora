import { redirect } from "next/navigation";
import { createServerSupabaseClient } from "@/lib/supabase-server";
import { LearnWorkbench } from "@/components/learn-workbench";
import { todayUtcDateString } from "@/lib/dates";

export default async function LearnPage() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const today = todayUtcDateString();

  const [lessonsResult, attemptsResult, sessionsResult] = await Promise.all([
    supabase
      .from("lessons")
      .select("id,title,unit,order_index,lesson_words(count)")
      .order("order_index", { ascending: true }),
    supabase
      .from("lesson_attempts")
      .select("lesson_id")
      .eq("user_id", user.id)
      .gte("completed_at", `${today}T00:00:00.000Z`),
    supabase
      .from("lesson_sessions")
      .select("id,lesson_id,expires_at")
      .eq("user_id", user.id)
      .is("consumed_at", null)
      .is("canceled_at", null)
      .gt("expires_at", new Date().toISOString())
      .order("expires_at", { ascending: false })
      .limit(1)
  ]);

  const attemptsByLesson = new Map<string, number>();
  for (const row of attemptsResult.data ?? []) {
    attemptsByLesson.set(row.lesson_id, (attemptsByLesson.get(row.lesson_id) ?? 0) + 1);
  }

  const activeSessionRow = (sessionsResult.data ?? [])[0] ?? null;
  let activeSession: {
    sessionId: string;
    lessonId: string;
    lessonTitle: string;
    expiresAt: string;
  } | null = null;

  if (activeSessionRow) {
    const lessonForSession = (lessonsResult.data ?? []).find((lesson) => lesson.id === activeSessionRow.lesson_id);
    activeSession = {
      sessionId: activeSessionRow.id,
      lessonId: activeSessionRow.lesson_id,
      lessonTitle: lessonForSession?.title ?? "Lesson",
      expiresAt: activeSessionRow.expires_at
    };
  }

  const lessons = (lessonsResult.data ?? [])
    .map((lesson) => ({
      id: lesson.id,
      title: lesson.title,
      unit: lesson.unit,
      orderIndex: lesson.order_index,
      wordCount: lesson.lesson_words?.[0]?.count ?? 0,
      attemptsToday: attemptsByLesson.get(lesson.id) ?? 0
    }))
    .filter((lesson) => lesson.wordCount > 0)
      .sort((a, b) => a.orderIndex - b.orderIndex);

  return (
    <main className="page-stack">
      <LearnWorkbench lessons={lessons} activeSession={activeSession} />
    </main>
  );
}
