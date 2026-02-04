"use client";

import { useEffect, useState } from "react";
import type { CSSProperties } from "react";
import { useRouter } from "next/navigation";
import { useFeedback } from "@/components/feedback-provider";

type Question = {
  id: string;
  exerciseType: "mcq" | "type" | "sentence";
  direction: "source_to_target" | "target_to_source";
  prompt: string;
  options: string[];
};

type SessionState = {
  sessionId: string;
  lesson: { id: string; title: string };
  expiresAt: string;
  questions: Question[];
};

type SubmitResult = {
  score: number;
  xpEarned: number;
  correctAnswers: number;
  totalAnswers: number;
  streak: { current: number; longest: number };
};

export function LessonSessionPlayer({ sessionId }: { sessionId: string }) {
  const router = useRouter();
  const { pushToast } = useFeedback();
  const [session, setSession] = useState<SessionState | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [result, setResult] = useState<SubmitResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;

    async function loadSession() {
      setLoading(true);
      try {
        const res = await fetch(`/api/lessons/session/${sessionId}`);
        const data = await res.json();
        if (!res.ok) {
          const message = getApiMessage(data, "Unable to load session.");
          if (isMounted) {
            setError(message);
          }
          pushToast(message, "error");
          return;
        }

        if (isMounted) {
          setSession(data);
        }
      } catch {
        const message = "Unable to load session.";
        if (isMounted) {
          setError(message);
        }
        pushToast(message, "error");
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    }

    void loadSession();
    return () => {
      isMounted = false;
    };
  }, [sessionId, pushToast]);

  async function submitLesson() {
    if (!session) {
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const payload = {
        sessionId: session.sessionId,
        answers: session.questions.map((q) => ({
          questionId: q.id,
          selected: answers[q.id] ?? ""
        }))
      };

      const res = await fetch(`/api/lessons/${session.lesson.id}/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });

      const data = await res.json();
      if (!res.ok) {
        const message = getApiMessage(data, "Unable to submit lesson.");
        setError(message);
        pushToast(message, "error");
        return;
      }

      setResult(data);
      pushToast(`Lesson submitted: +${data.xpEarned} XP`, "success");
      router.refresh();
    } catch {
      const message = "Unable to submit lesson.";
      setError(message);
      pushToast(message, "error");
    } finally {
      setLoading(false);
    }
  }

  async function cancelSession() {
    if (!session) {
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/lessons/session/${session.sessionId}/cancel`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        const message = getApiMessage(data, "Unable to cancel session.");
        setError(message);
        pushToast(message, "error");
        return;
      }

      pushToast("Session canceled.", "success");
      router.push("/learn");
    } catch {
      const message = "Unable to cancel session.";
      setError(message);
      pushToast(message, "error");
    } finally {
      setLoading(false);
    }
  }

  if (isLoading && !session) {
    return (
      <section className="card">
        <h1>Loading lesson...</h1>
      </section>
    );
  }

  if (error && !session) {
    return (
      <section className="card">
        <h1>Session unavailable</h1>
        <p className="label">{error}</p>
      </section>
    );
  }

  if (!session) {
    return null;
  }

  return (
    <section className="card">
      <h1>{session.lesson.title}</h1>
      <p className="label">Progress {result ? "complete" : `${Object.keys(answers).length}/${session.questions.length}`}</p>
      <p className="label">Expires: {formatIsoUtc(session.expiresAt)}</p>

      {error ? <p style={{ color: "#9b1f2a", marginTop: "0.6rem" }}>{error}</p> : null}

      {!result ? (
        <div className="grid" style={{ marginTop: "1rem" }}>
          {session.questions.map((q, idx) => (
            <article key={q.id} className="path-node" style={{ display: "block" }}>
              <small className="label">
                Q{idx + 1} • {q.exerciseType.toUpperCase()} • {q.direction === "source_to_target" ? "SR -> HU" : "HU -> SR"}
              </small>
              <strong>{q.prompt}</strong>
              {q.exerciseType === "mcq" ? (
                <div className="row" style={{ marginTop: "0.6rem" }}>
                  {q.options.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      className="btn-ghost"
                      style={{
                        borderColor: answers[q.id] === opt ? "rgba(30,49,64,0.55)" : undefined,
                        background: answers[q.id] === opt ? "rgba(134,216,255,0.18)" : undefined,
                        cursor: "pointer"
                      }}
                      onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: opt }))}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              ) : (
                <label style={{ display: "grid", gap: "0.35rem", marginTop: "0.65rem" }}>
                  <span className="label">{q.exerciseType === "sentence" ? "Type the full sentence" : "Type the translation"}</span>
                  <input
                    type="text"
                    value={answers[q.id] ?? ""}
                    onChange={(event) => setAnswers((prev) => ({ ...prev, [q.id]: event.target.value }))}
                    style={inputStyle}
                    placeholder={q.exerciseType === "sentence" ? "Write the matching sentence..." : "Write your answer..."}
                  />
                </label>
              )}
            </article>
          ))}

          <div className="row">
            <button type="button" className="btn-primary" style={buttonStyle(isLoading)} onClick={submitLesson}>
              Submit lesson
            </button>
            <button type="button" className="btn-ghost" style={buttonStyle(isLoading)} onClick={cancelSession}>
              Cancel session
            </button>
          </div>
        </div>
      ) : (
        <article className="stat" style={{ marginTop: "1rem" }}>
          <span className="label">Result</span>
          <span className="value" style={{ fontSize: "1.1rem" }}>
            {result.correctAnswers}/{result.totalAnswers} correct - {result.score}%
          </span>
          <small className="label">
            +{result.xpEarned} XP • Streak {result.streak.current} days
          </small>
        </article>
      )}
    </section>
  );
}

function buttonStyle(isLoading: boolean) {
  return {
    border: 0,
    cursor: isLoading ? "wait" : "pointer",
    opacity: isLoading ? 0.85 : 1
  };
}

function getApiMessage(data: unknown, fallback: string) {
  const errorObj = (data as { error?: { message?: string; requestId?: string } })?.error;
  const message = errorObj?.message ?? fallback;
  const requestId = errorObj?.requestId;
  return requestId ? `${message} (ref: ${requestId})` : message;
}

const inputStyle: CSSProperties = {
  borderRadius: "14px",
  border: "1px solid rgba(30, 49, 64, 0.2)",
  backgroundColor: "rgba(255,255,255,0.96)",
  color: "#1e3140",
  padding: "0.66rem 0.8rem",
  font: "inherit"
};

function formatIsoUtc(input: string) {
  return `${input.slice(0, 16).replace("T", " ")} UTC`;
}
