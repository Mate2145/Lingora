"use client";

import { useEffect, useState } from "react";
import { useFeedback } from "@/components/feedback-provider";

type DrillItem = {
  vocabId: string;
  pairId: string;
  prompt: string;
  options: string[];
  dueAt: string;
};

export function WeakWordsDrill() {
  const { pushToast } = useFeedback();
  const [items, setItems] = useState<DrillItem[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [result, setResult] = useState<{ reviewed: number; correctAnswers: number; xpEarned: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch("/api/drill/weak-words", { cache: "no-store" });
        const body = await res.json();
        if (!res.ok) {
          const message = getApiMessage(body, "Unable to load drill.");
          setError(message);
          pushToast(message, "error");
          return;
        }
        setItems(body.items ?? []);
        if ((body.items ?? []).length > 0) {
          pushToast(`Drill loaded: ${body.items.length} items`, "info");
        }
      } catch {
        const message = "Unable to load drill.";
        setError(message);
        pushToast(message, "error");
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, [pushToast]);

  async function submit() {
    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch("/api/drill/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: items.map((item) => ({ vocabId: item.vocabId, selected: answers[item.vocabId] ?? "" }))
        })
      });

      const body = await res.json();
      if (!res.ok) {
        const message = getApiMessage(body, "Unable to submit drill.");
        setError(message);
        pushToast(message, "error");
        return;
      }

      setResult(body);
      setItems([]);
      pushToast(`Drill submitted: +${body.xpEarned} XP`, "success");
    } catch {
      const message = "Unable to submit drill.";
      setError(message);
      pushToast(message, "error");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="card">
      <h1>Weak Words Drill</h1>
      <p className="label">Focused practice on words you previously missed.</p>

      {loading ? <p className="label" style={{ marginTop: "0.8rem" }}>Loading drill...</p> : null}
      {error ? <p style={{ color: "#9b1f2a", marginTop: "0.8rem" }}>{error}</p> : null}

      {!loading && items.length === 0 && !result ? (
        <p className="label" style={{ marginTop: "0.8rem" }}>No weak-word items are currently available.</p>
      ) : null}

      {!loading && items.length > 0 ? (
        <div className="grid" style={{ marginTop: "1rem" }}>
          {items.map((item) => (
            <article key={item.vocabId} className="path-node" style={{ display: "block" }}>
              <strong>{item.prompt}</strong>
              <small style={{ display: "block", marginTop: "0.25rem" }}>Due {new Date(item.dueAt).toLocaleString()}</small>
              <div className="row" style={{ marginTop: "0.6rem" }}>
                {item.options.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    className="btn-ghost"
                    style={{
                      cursor: "pointer",
                      borderColor: answers[item.vocabId] === opt ? "rgba(30,49,64,0.55)" : undefined,
                      background: answers[item.vocabId] === opt ? "rgba(134,216,255,0.18)" : undefined
                    }}
                    onClick={() => setAnswers((prev) => ({ ...prev, [item.vocabId]: opt }))}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </article>
          ))}

          <button
            type="button"
            className="btn-primary"
            style={{ border: 0, cursor: submitting ? "wait" : "pointer", opacity: submitting ? 0.8 : 1 }}
            onClick={submit}
            disabled={submitting}
          >
            {submitting ? "Submitting..." : "Submit drill"}
          </button>
        </div>
      ) : null}

      {result ? (
        <article className="stat" style={{ marginTop: "1rem" }}>
          <span className="label">Drill result</span>
          <span className="value" style={{ fontSize: "1.1rem" }}>
            {result.correctAnswers}/{result.reviewed} correct
          </span>
          <small className="label">+{result.xpEarned} XP earned</small>
        </article>
      ) : null}
    </section>
  );
}

function getApiMessage(data: unknown, fallback: string) {
  const errorObj = (data as { error?: { message?: string; requestId?: string } })?.error;
  const message = errorObj?.message ?? fallback;
  const requestId = errorObj?.requestId;
  return requestId ? `${message} (ref: ${requestId})` : message;
}
