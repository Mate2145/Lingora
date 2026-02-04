import { redirect } from "next/navigation";
import { createServerSupabaseClient } from "@/lib/supabase-server";
import { LessonSessionPlayer } from "@/components/lesson-session-player";

type Params = { params: Promise<{ sessionId: string }> };

export default async function LearnSessionPage({ params }: Params) {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { sessionId } = await params;

  return (
    <main className="page-stack">
      <LessonSessionPlayer sessionId={sessionId} />
    </main>
  );
}
