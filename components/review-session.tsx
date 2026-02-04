"use client";

import { useEffect, useState } from "react";
import { useFeedback } from "@/components/feedback-provider";

type ReviewItem = {
  vocabId: string;
  pairId: string;
  dueAt: string;
  direction: "source_to_target";
  prompt: string;
  options: string[];
};

type SubmitResult = {
  reviewed: number;
  correctAnswers: number;
  xpEarned: number;
  nextDuePreview: Array<{ vocabId: string; nextReviewAt: string; result: string }>;
};

export function ReviewSession() {
  const { pushToast } = useFeedback();
  const [items, setItems] = useState<ReviewItem[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [result, setResult] = useState<SubmitResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    async function loadQueue() {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch("/api/review/next", { cache: "no-store" });
        const data = await res.json();
        if (!res.ok) {
          const message = getApiMessage(data, "Unable to load review queue.");
          setError(message);
          pushToast(message, "error");
          return;
        }
        setItems(data.items ?? []);
        if ((data.items ?? []).length > 0) {
          pushToast(`Review queue loaded: ${data.items.length} items`, "info");
        }
      } catch {
        const message = "Unable to load review queue.";
        setError(message);
        pushToast(message, "error");
      } finally {
        setLoading(false);
      }
    }

    void loadQueue();
  }, [pushToast]);

  async function submitReview() {
    setSubmitting(true);
    setError(null);

    try {
      const payload = {
        items: items.map((item) => ({
          vocabId: item.vocabId,
          selected: answers[item.vocabId] ?? ""
        }))
      };

      const res = await fetch("/api/review/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });

      const data = await res.json();
      if (!res.ok) {
        const message = getApiMessage(data, "Unable to submit review.");
        setError(message);
        pushToast(message, "error");
        return;
      }

      setResult(data);
      setItems([]);
      pushToast(`Review submitted: +${data.xpEarned} XP`, "success");
    } catch {
      const message = "Unable to submit review.";
      setError(message);
      pushToast(message, "error");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="card">
      <h2>Review practice</h2>
      <p className="label">Answer due words and update your spaced repetition schedule.</p>

      {loading ? <p className="label" style={{ marginTop: "0.8rem" }}>Loading review queue...</p> : null}
      {error ? <p style={{ color: "#9b1f2a", marginTop: "0.8rem" }}>{error}</p> : null}

      {!loading && items.length === 0 && !result ? (
        <p className="label" style={{ marginTop: "0.8rem" }}>
          No words are due right now.
        </p>
      ) : null}

      {!loading && items.length > 0 ? (
        <div className="grid" style={{ marginTop: "1rem" }}>
          {items.map((item) => (
            <article key={item.vocabId} className="path-node" style={{ display: "block" }}>
              <strong>{item.prompt}</strong>
              <small style={{ display: "block", marginTop: "0.25rem" }}>
                Due {new Date(item.dueAt).toLocaleString()}
              </small>

              <div className="row" style={{ marginTop: "0.65rem" }}>
                {item.options.map((option) => (
                  <button
                    key={option}
                    type="button"
                    className="btn-ghost"
                    style={{
                      cursor: "pointer",
                      borderColor: answers[item.vocabId] === option ? "rgba(30,49,64,0.55)" : undefined,
                      background: answers[item.vocabId] === option ? "rgba(134,216,255,0.18)" : undefined
                    }}
                    onClick={() => setAnswers((prev) => ({ ...prev, [item.vocabId]: option }))}
                  >
                    {option}
                  </button>
                ))}
              </div>
            </article>
          ))}

          <button
            type="button"
            className="btn-primary"
            style={{ border: 0, cursor: submitting ? "wait" : "pointer", opacity: submitting ? 0.8 : 1 }}
            onClick={submitReview}
            disabled={submitting}
          >
            {submitting ? "Submitting..." : "Submit review"}
          </button>
        </div>
      ) : null}

      {result ? (
        <article className="stat" style={{ marginTop: "1rem" }}>
          <span className="label">Review result</span>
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
