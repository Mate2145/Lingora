import Link from "next/link";
import type { Route } from "next";
import { createServerSupabaseClient } from "@/lib/supabase-server";

async function getSessionState() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();

  if (!user) {
    return { user: null, isAdmin: false, currentStreak: 0 };
  }

  const { data } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", user.id)
    .eq("role", "admin")
    .maybeSingle();

  const streakResult = await supabase
    .from("streak_state")
    .select("current_streak")
    .eq("user_id", user.id)
    .maybeSingle();

  return {
    user,
    isAdmin: Boolean(data),
    currentStreak: streakResult.data?.current_streak ?? 0
  };
}

export async function BubbleShell({ children }: { children: React.ReactNode }) {
  const { user, isAdmin, currentStreak } = await getSessionState();

  return (
    <div className="shell">
      <div className="bubble bubble-a" aria-hidden />
      <div className="bubble bubble-b" aria-hidden />
      <div className="bubble bubble-c" aria-hidden />

      <div className="container">
        {user ? (
          <div className="streak-corner" aria-label={`Current streak ${currentStreak} days`}>
            <span className="streak-flame" aria-hidden>
              🔥
            </span>
            <span>{currentStreak} day streak</span>
          </div>
        ) : null}
        <nav className="top-nav" aria-label="Main navigation">
          <Link href="/" className="brand">
            <span className="brand-dot" aria-hidden />
            Lingora
          </Link>
          <div className="nav-links">
            <Link href="/dashboard" className="nav-pill">
              Dashboard
            </Link>
            <Link href="/learn" className="nav-pill">
              Learn
            </Link>
            <Link href="/review" className="nav-pill">
              Review
            </Link>
            <Link href={"/drill/weak-words" as Route} className="nav-pill">
              Drill
            </Link>
            <Link href={"/progress" as Route} className="nav-pill">
              Progress
            </Link>
            <Link href="/profile" className="nav-pill">
              Profile
            </Link>
            {isAdmin ? (
              <Link href={"/admin" as Route} className="nav-pill">
                Admin
              </Link>
            ) : null}
            {user ? (
              <form action="/api/auth/signout" method="post">
                <button type="submit" className="btn-link nav-pill" title={user.email ?? "Signed in"}>
                  Sign out
                </button>
              </form>
            ) : (
              <Link href="/login" className="nav-pill">
                Sign in
              </Link>
            )}
          </div>
        </nav>
        {children}
      </div>
    </div>
  );
}
