"use client";

import { useState } from "react";
import type { CSSProperties } from "react";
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
  questions: Question[];
};

type SubmitResult = {
  score: number;
  xpEarned: number;
  correctAnswers: number;
  totalAnswers: number;
  streak: { current: number; longest: number };
};

export function LessonLauncher({ lessonId, lessonTitle }: { lessonId: string; lessonTitle: string }) {
  const { pushToast } = useFeedback();
  const [mode, setMode] = useState<"sr_to_hu" | "hu_to_sr" | "mixed">("mixed");
  const [session, setSession] = useState<SessionState | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [result, setResult] = useState<SubmitResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setLoading] = useState(false);

  async function startLesson() {
    setLoading(true);
    setError(null);
    setResult(null);
    setAnswers({});

    try {
      const res = await fetch(`/api/lessons/${lessonId}/start`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode })
      });

      const data = await res.json();
      if (!res.ok) {
        const message = getApiMessage(data, "Unable to start lesson.");
        setError(message);
        pushToast(message, "error");
        return;
      }

      setSession(data);
      pushToast(`Lesson started: ${lessonTitle}`, "info");
    } catch {
      const message = "Unable to start lesson.";
      setError(message);
      pushToast(message, "error");
    } finally {
      setLoading(false);
    }
  }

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

      const res = await fetch(`/api/lessons/${lessonId}/submit`, {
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
      setSession(null);
      pushToast(`Lesson submitted: +${data.xpEarned} XP`, "success");
    } catch {
      const message = "Unable to submit lesson.";
      setError(message);
      pushToast(message, "error");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="card">
      <h2>{lessonTitle}</h2>
      <label style={{ display: "grid", gap: "0.35rem", marginTop: "0.6rem" }}>
        <span className="label">Direction mode</span>
        <select
          value={mode}
          onChange={(event) => setMode(event.target.value as "sr_to_hu" | "hu_to_sr" | "mixed")}
          disabled={isLoading || Boolean(session)}
          style={selectStyle}
        >
          <option value="mixed">Mixed (both directions)</option>
          <option value="sr_to_hu">Serbian to Hungarian</option>
          <option value="hu_to_sr">Hungarian to Serbian</option>
        </select>
      </label>
      <div className="row" style={{ marginTop: "0.8rem" }}>
        <button type="button" className="btn-primary" style={buttonStyle(isLoading)} onClick={startLesson}>
          {isLoading ? "Loading..." : "Start lesson"}
        </button>
      </div>

      {error ? <p style={{ color: "#9b1f2a", marginTop: "0.6rem" }}>{error}</p> : null}

      {session ? (
        <div className="grid" style={{ marginTop: "1rem" }}>
          {session.questions.map((q) => (
            <article key={q.id} className="path-node" style={{ display: "block" }}>
              <small className="label">
                {q.exerciseType.toUpperCase()} • {q.direction === "source_to_target" ? "SR -> HU" : "HU -> SR"}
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

          <button type="button" className="btn-primary" style={buttonStyle(isLoading)} onClick={submitLesson}>
            Submit lesson
          </button>
        </div>
      ) : null}

      {result ? (
        <article className="stat" style={{ marginTop: "1rem" }}>
          <span className="label">Result</span>
          <span className="value" style={{ fontSize: "1.1rem" }}>
            {result.correctAnswers}/{result.totalAnswers} correct - {result.score}%
          </span>
          <small className="label">
            +{result.xpEarned} XP • Streak {result.streak.current} days
          </small>
        </article>
      ) : null}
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

const selectStyle: CSSProperties = {
  borderRadius: "14px",
  border: "1px solid rgba(30, 49, 64, 0.2)",
  backgroundColor: "rgba(255,255,255,0.96)",
  color: "#1e3140",
  fontWeight: 700,
  padding: "0.58rem 0.8rem",
  maxWidth: "320px"
};

const inputStyle: CSSProperties = {
  borderRadius: "14px",
  border: "1px solid rgba(30, 49, 64, 0.2)",
  backgroundColor: "rgba(255,255,255,0.96)",
  color: "#1e3140",
  padding: "0.66rem 0.8rem",
  font: "inherit"
};
