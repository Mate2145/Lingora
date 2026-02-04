"use client";

import { useState } from "react";
import { useFeedback } from "@/components/feedback-provider";

const SAMPLE_PAYLOAD = {
  source_lesson_id: "00000000-0000-0000-0000-000000000000",
  words_per_lesson: 20,
  title_prefix: "Core 100",
  unit: 1,
  order_start: 2,
  lesson_word_weight: 1,
  remove_source_mappings: true
};

export function AdminLessonSplitForm() {
  const { pushToast } = useFeedback();
  const [payloadText, setPayloadText] = useState(JSON.stringify(SAMPLE_PAYLOAD, null, 2));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Record<string, unknown> | null>(null);

  async function submitSplit() {
    setLoading(true);
    setError(null);
    setResult(null);

    try {
      const parsed = JSON.parse(payloadText) as unknown;
      const res = await fetch("/api/admin/lessons/split", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed)
      });

      const body = await res.json();
      if (!res.ok) {
        const message = getApiMessage(body, "Split failed.");
        setError(message);
        pushToast(message, "error");
        return;
      }

      setResult(body);
      pushToast(`Split success: ${String(body.createdOrUpdatedLessons ?? 0)} lessons updated`, "success");
    } catch (err) {
      if (err instanceof SyntaxError) {
        const message = "Payload must be valid JSON.";
        setError(message);
        pushToast(message, "error");
      } else {
        const message = "Split request failed.";
        setError(message);
        pushToast(message, "error");
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="card">
      <h2>Split lesson words</h2>
      <p className="label">Split one source lesson into N part lessons by frequency rank.</p>

      <textarea
        value={payloadText}
        onChange={(event) => setPayloadText(event.target.value)}
        rows={14}
        style={{
          width: "100%",
          marginTop: "0.8rem",
          borderRadius: 14,
          border: "1px solid rgba(30,49,64,0.2)",
          padding: "0.8rem",
          fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
          fontSize: "0.85rem"
        }}
      />

      <div className="row" style={{ marginTop: "0.8rem" }}>
        <button
          type="button"
          className="btn-primary"
          style={{ border: 0, cursor: loading ? "wait" : "pointer", opacity: loading ? 0.8 : 1 }}
          onClick={submitSplit}
          disabled={loading}
        >
          {loading ? "Splitting..." : "Split lesson"}
        </button>
      </div>

      {error ? <p style={{ color: "#9b1f2a", marginTop: "0.8rem" }}>{error}</p> : null}
      {result ? (
        <article className="stat" style={{ marginTop: "0.8rem" }}>
          <span className="label">Split result</span>
          <pre style={{ margin: 0, whiteSpace: "pre-wrap", fontSize: "0.8rem" }}>{JSON.stringify(result, null, 2)}</pre>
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
