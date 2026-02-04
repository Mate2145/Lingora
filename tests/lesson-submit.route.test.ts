import { beforeEach, describe, expect, it, vi } from "vitest";

const requireUserMock = vi.fn();
const createServerSupabaseClientMock = vi.fn();

vi.mock("@/lib/authz", () => ({
  requireUser: requireUserMock
}));

vi.mock("@/lib/supabase-server", () => ({
  createServerSupabaseClient: createServerSupabaseClientMock
}));

vi.mock("@/lib/http", () => ({
  ensureTrustedOrigin: vi.fn(() => null),
  jsonError: (status: number, code: string, message: string) =>
    new Response(JSON.stringify({ error: { code, message } }), { status, headers: { "Content-Type": "application/json" } })
}));

describe("lesson submit route guards", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    requireUserMock.mockResolvedValue({ user: { id: "user-1" } });
  });

  it("blocks duplicate submit when session already consumed", async () => {
    const lessonSessionsBuilder = makeLessonSessionBuilder({
      id: "session-1",
      pair_id: "pair-1",
      questions: [],
      expires_at: new Date(Date.now() + 60_000).toISOString(),
      consumed_at: new Date().toISOString(),
      canceled_at: null
    });

    createServerSupabaseClientMock.mockResolvedValue({
      from: vi.fn((table: string) => {
        if (table === "lesson_sessions") {
          return lessonSessionsBuilder;
        }

        throw new Error(`Unexpected table: ${table}`);
      })
    });

    const { POST } = await import("../app/api/lessons/[id]/submit/route");
    const request = new Request("http://localhost/api/lessons/lesson-1/submit", {
      method: "POST",
      headers: { "Content-Type": "application/json", origin: "http://localhost:3000" },
      body: JSON.stringify({ sessionId: "11111111-1111-1111-1111-111111111111", answers: [{ questionId: "q1", selected: "x" }] })
    });

    const response = await POST(request as never, { params: Promise.resolve({ id: "lesson-1" }) });
    expect(response.status).toBe(409);
  });

  it("blocks expired session before any write operations", async () => {
    const lessonSessionsBuilder = makeLessonSessionBuilder({
      id: "session-1",
      pair_id: "pair-1",
      questions: [{ id: "q1", vocabId: "v1", correct: "x", options: ["x"], prompt: "p" }],
      expires_at: new Date(Date.now() - 60_000).toISOString(),
      consumed_at: null,
      canceled_at: null
    });

    const fromSpy = vi.fn((table: string) => {
      if (table === "lesson_sessions") {
        return lessonSessionsBuilder;
      }

      throw new Error(`Unexpected table: ${table}`);
    });

    createServerSupabaseClientMock.mockResolvedValue({ from: fromSpy });

    const { POST } = await import("../app/api/lessons/[id]/submit/route");
    const request = new Request("http://localhost/api/lessons/lesson-1/submit", {
      method: "POST",
      headers: { "Content-Type": "application/json", origin: "http://localhost:3000" },
      body: JSON.stringify({ sessionId: "11111111-1111-1111-1111-111111111111", answers: [{ questionId: "q1", selected: "x" }] })
    });

    const response = await POST(request as never, { params: Promise.resolve({ id: "lesson-1" }) });
    expect(response.status).toBe(410);
    expect(fromSpy).toHaveBeenCalledTimes(1);
    expect(fromSpy).toHaveBeenCalledWith("lesson_sessions");
  });

  it("blocks canceled sessions before write operations", async () => {
    const lessonSessionsBuilder = makeLessonSessionBuilder({
      id: "session-1",
      pair_id: "pair-1",
      questions: [{ id: "q1", vocabId: "v1", expectedAnswer: "x", options: ["x"], prompt: "p" }],
      expires_at: new Date(Date.now() + 60_000).toISOString(),
      consumed_at: null,
      canceled_at: new Date().toISOString()
    });

    createServerSupabaseClientMock.mockResolvedValue({
      from: vi.fn((table: string) => {
        if (table === "lesson_sessions") {
          return lessonSessionsBuilder;
        }

        throw new Error(`Unexpected table: ${table}`);
      })
    });

    const { POST } = await import("../app/api/lessons/[id]/submit/route");
    const request = new Request("http://localhost/api/lessons/lesson-1/submit", {
      method: "POST",
      headers: { "Content-Type": "application/json", origin: "http://localhost:3000" },
      body: JSON.stringify({ sessionId: "11111111-1111-1111-1111-111111111111", answers: [{ questionId: "q1", selected: "x" }] })
    });

    const response = await POST(request as never, { params: Promise.resolve({ id: "lesson-1" }) });
    expect(response.status).toBe(409);
  });
});

function makeLessonSessionBuilder(data: Record<string, unknown>) {
  return {
    select() {
      return this;
    },
    eq() {
      return this;
    },
    maybeSingle: vi.fn(async () => ({ data, error: null }))
  };
}
