"use client";

import { useState } from "react";
import { useFeedback } from "@/components/feedback-provider";

const SAMPLE_PAYLOAD = {
  source_code: "sr",
  target_code: "hu",
  lesson_title: "Everyday Basics",
  unit: 1,
  order_index: 1,
  lesson_word_weight: 1,
  assign_to_lesson: true,
  entries: [
    {
      source_lemma: "grad",
      target_lemma: "varos",
      pos: "noun",
      frequency_rank: 220,
      quality_status: "reviewed"
    }
  ]
};

export function AdminImportForm() {
  const { pushToast } = useFeedback();
  const [payloadText, setPayloadText] = useState(JSON.stringify(SAMPLE_PAYLOAD, null, 2));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Record<string, unknown> | null>(null);

  async function submitImport() {
    setLoading(true);
    setError(null);
    setResult(null);

    try {
      const parsed = JSON.parse(payloadText) as unknown;
      const res = await fetch("/api/content/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed)
      });

      const body = await res.json();
      if (!res.ok) {
        const message = getApiMessage(body, "Import failed.");
        setError(message);
        pushToast(message, "error");
        return;
      }

      setResult(body);
      pushToast(`Import success: ${String(body.acceptedRows ?? 0)} rows`, "success");
    } catch (err) {
      if (err instanceof SyntaxError) {
        const message = "Payload must be valid JSON.";
        setError(message);
        pushToast(message, "error");
      } else {
        const message = "Import request failed.";
        setError(message);
        pushToast(message, "error");
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="card">
      <h2>Run import</h2>
      <p className="label">Paste JSON payload and import curated words into vocab, translations, and lesson words.</p>

      <textarea
        value={payloadText}
        onChange={(event) => setPayloadText(event.target.value)}
        rows={18}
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
          onClick={submitImport}
          disabled={loading}
        >
          {loading ? "Importing..." : "Import words"}
        </button>
      </div>

      {error ? <p style={{ color: "#9b1f2a", marginTop: "0.8rem" }}>{error}</p> : null}
      {result ? (
        <article className="stat" style={{ marginTop: "0.8rem" }}>
          <span className="label">Import result</span>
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
