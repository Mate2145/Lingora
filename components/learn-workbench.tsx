"use client";

import { useState } from "react";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useFeedback } from "@/components/feedback-provider";

type LessonItem = {
  id: string;
  title: string;
  unit: number;
  orderIndex: number;
  wordCount: number;
  attemptsToday: number;
};

type ActiveSession = {
  sessionId: string;
  lessonId: string;
  lessonTitle: string;
  expiresAt: string;
};

export function LearnWorkbench({ lessons, activeSession }: { lessons: LessonItem[]; activeSession: ActiveSession | null }) {
  const router = useRouter();
  const { pushToast } = useFeedback();
  const [selectedLessonId, setSelectedLessonId] = useState<string>(getRecommendedLessonId(lessons));
  const [isLoading, setLoading] = useState(false);

  if (lessons.length === 0) {
    return (
      <section className="card">
        <h1>Lesson Path</h1>
        <p className="label">No lessons available yet. Seed lessons in Supabase to begin.</p>
      </section>
    );
  }

  const selected = lessons.find((lesson) => lesson.id === selectedLessonId) ?? lessons[0];
  async function startOrResumeSelected() {
    if (activeSession) {
      router.push(`/learn/session/${activeSession.sessionId}` as Route);
      return;
    }

    setLoading(true);
    try {
      const res = await fetch(`/api/lessons/${selected.id}/start`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "mixed" })
      });

      const data = await res.json();
      if (!res.ok) {
        const active = (data as { activeSession?: { sessionId: string } }).activeSession;
        if (res.status === 409 && active?.sessionId) {
          pushToast("Resuming active lesson session.", "info");
          router.push(`/learn/session/${active.sessionId}` as Route);
          return;
        }
        pushToast(getApiMessage(data, "Unable to start lesson."), "error");
        return;
      }

      router.push(`/learn/session/${data.sessionId}` as Route);
    } catch {
      pushToast("Unable to start lesson.", "error");
    } finally {
      setLoading(false);
    }
  }

  async function cancelActiveSession() {
    if (!activeSession) {
      return;
    }

    setLoading(true);
    try {
      const res = await fetch(`/api/lessons/session/${activeSession.sessionId}/cancel`, {
        method: "POST"
      });

      const data = await res.json();
      if (!res.ok) {
        pushToast(getApiMessage(data, "Unable to cancel active session."), "error");
        return;
      }

      pushToast("Session canceled.", "success");
      router.refresh();
    } catch {
      pushToast("Unable to cancel active session.", "error");
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      {activeSession ? (
        <section className="card">
          <h2>Session in progress</h2>
          <p className="label">
            {activeSession.lessonTitle} • resumes until {formatIsoUtc(activeSession.expiresAt)}
          </p>
          <div className="row" style={{ marginTop: "0.8rem" }}>
            <button type="button" className="btn-primary" style={{ cursor: "pointer" }} onClick={startOrResumeSelected}>
              Resume session
            </button>
            <button type="button" className="btn-ghost" style={{ cursor: "pointer" }} onClick={cancelActiveSession}>
              Cancel session
            </button>
          </div>
        </section>
      ) : null}

      <section className="card">
        <h1>Lesson Path</h1>
        <p className="label">Serbian &lt;-&gt; Hungarian vocabulary progression.</p>
        <div className="path-list" style={{ marginTop: "1rem" }}>
          {lessons.map((lesson, idx) => (
            <article
              key={lesson.id}
              className="path-node"
              style={{ borderColor: lesson.id === selected.id ? "rgba(30,49,64,0.4)" : undefined }}
            >
              <div>
                <strong>
                  Unit {lesson.unit} - {lesson.title}
                </strong>
                <small>
                  {lesson.wordCount} focus words • {lesson.attemptsToday > 0 ? "done today" : "not done today"}
                  {activeSession?.lessonId === lesson.id ? " • in progress" : ""}
                </small>
              </div>
              <div className="row">
                <span className="badge">Step {idx + 1}</span>
                <button
                  type="button"
                  className="btn-ghost"
                  style={{ cursor: "pointer" }}
                  onClick={() => setSelectedLessonId(lesson.id)}
                >
                  {lesson.id === selected.id ? "Selected" : "Choose"}
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>
      <section className="card">
        <h2>{selected.title}</h2>
        <p className="label">Start opens a dedicated learning page with progress, submit, and cancel controls.</p>
        <div className="row" style={{ marginTop: "0.8rem" }}>
          <button type="button" className="btn-primary" style={{ cursor: isLoading ? "wait" : "pointer" }} onClick={startOrResumeSelected}>
            {activeSession ? "Resume active lesson" : "Start lesson"}
          </button>
        </div>
      </section>
    </>
  );
}

function getRecommendedLessonId(lessons: LessonItem[]) {
  return lessons.find((lesson) => lesson.attemptsToday === 0)?.id ?? lessons[0]?.id ?? "";
}

function getApiMessage(data: unknown, fallback: string) {
  const errorObj = (data as { error?: { message?: string; requestId?: string } })?.error;
  const message = errorObj?.message ?? fallback;
  const requestId = errorObj?.requestId;
  return requestId ? `${message} (ref: ${requestId})` : message;
}

function formatIsoUtc(input: string) {
  return `${input.slice(0, 16).replace("T", " ")} UTC`;
}
