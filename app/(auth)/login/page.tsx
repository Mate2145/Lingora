"use client";

import type { CSSProperties, FormEvent } from "react";
import { useMemo, useState } from "react";
import type { Route } from "next";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase-browser";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setSubmitting] = useState(false);

  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = useMemo(() => searchParams.get("next") || "/dashboard", [searchParams]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      const supabase = createClient();
      const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });

      if (signInError) {
        setError(signInError.message);
        return;
      }

      const safeNextPath = nextPath.startsWith("/") ? nextPath : "/dashboard";
      router.replace(safeNextPath as Route);
      router.refresh();
    } catch {
      setError("Unable to sign in right now. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="page-stack">
      <section className="card" style={{ maxWidth: "560px", margin: "0 auto" }}>
        <h1>Sign in to Lingora</h1>
        <p className="label">Use your invited account to access learning and admin tools.</p>
        <form className="grid" style={{ marginTop: "1rem" }} onSubmit={handleSubmit}>
          <label className="label" htmlFor="email">
            Email
          </label>
          <input
            id="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@example.com"
            style={inputStyle}
            required
          />
          <label className="label" htmlFor="password">
            Password
          </label>
          <input
            id="password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="********"
            style={inputStyle}
            required
          />

          {error ? (
            <p role="alert" style={{ color: "#9b1f2a", margin: 0 }}>
              {error}
            </p>
          ) : null}

          <button
            type="submit"
            className="btn-primary"
            style={{ border: 0, cursor: isSubmitting ? "wait" : "pointer", opacity: isSubmitting ? 0.8 : 1 }}
            disabled={isSubmitting}
          >
            {isSubmitting ? "Signing in..." : "Continue"}
          </button>
        </form>
      </section>
    </main>
  );
}

const inputStyle: CSSProperties = {
  width: "100%",
  borderRadius: 14,
  border: "1px solid rgba(30,49,64,0.18)",
  padding: "0.72rem 0.85rem",
  font: "inherit"
};
