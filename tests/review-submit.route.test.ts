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

describe("review submit route", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    requireUserMock.mockResolvedValue({ user: { id: "user-1" } });
  });

  it("updates review progress and returns summary payload", async () => {
    let rpcName = "";
    let rpcPayload: Record<string, unknown> | null = null;

    createServerSupabaseClientMock.mockResolvedValue({
      from: vi.fn((table: string) => {
        if (table === "user_word_progress") {
          return {
            select() {
              return this;
            },
            eq() {
              return this;
            },
            in() {
              return this;
            },
            async lte() {
              return {
                data: [
                  {
                    vocab_id: "11111111-1111-1111-1111-111111111111",
                    pair_id: "00000000-0000-0000-0000-000000000001",
                    interval_days: 1,
                    next_review_at: "2026-02-03T00:00:00.000Z"
                  },
                  {
                    vocab_id: "22222222-2222-2222-2222-222222222222",
                    pair_id: "00000000-0000-0000-0000-000000000001",
                    interval_days: 7,
                    next_review_at: "2026-02-03T00:00:00.000Z"
                  }
                ],
                error: null
              };
            }
          };
        }

        if (table === "translations") {
          return {
            select() {
              return this;
            },
            async in() {
              return {
                data: [
                  { source_vocab_id: "11111111-1111-1111-1111-111111111111", target_vocab_id: "33333333-3333-3333-3333-333333333333" },
                  { source_vocab_id: "22222222-2222-2222-2222-222222222222", target_vocab_id: "44444444-4444-4444-4444-444444444444" }
                ],
                error: null
              };
            }
          };
        }

        if (table === "vocab_items") {
          return {
            select() {
              return this;
            },
            async in() {
              return {
                data: [
                  { id: "33333333-3333-3333-3333-333333333333", lemma: "haz" },
                  { id: "44444444-4444-4444-4444-444444444444", lemma: "viz" }
                ],
                error: null
              };
            }
          };
        }

        throw new Error(`Unexpected table: ${table}`);
      }),
      rpc: vi.fn(async (name: string, payload: Record<string, unknown>) => {
        rpcName = name;
        rpcPayload = payload;
        return { error: null, data: { xp_today: 25 } };
      })
    });

    const { POST } = await import("../app/api/review/submit/route");
    const request = new Request("http://localhost/api/review/submit", {
      method: "POST",
      headers: { "Content-Type": "application/json", origin: "http://localhost:3000" },
      body: JSON.stringify({
        items: [
          { vocabId: "11111111-1111-1111-1111-111111111111", selected: "haz" },
          { vocabId: "22222222-2222-2222-2222-222222222222", selected: "wrong" }
        ]
      })
    });

    const response = await POST(request as never);
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.reviewed).toBe(2);
    expect(body.correctAnswers).toBe(1);
    expect(body.xpEarned).toBe(5);
    expect(body.xpToday).toBe(25);
    expect(rpcName).toBe("submit_review_results");
    const progress = ((rpcPayload as { p_progress?: Array<Record<string, unknown>> } | null)?.p_progress ?? []);
    expect(progress).toHaveLength(2);
    expect(progress.map((row) => row.last_result)).toEqual(["correct", "incorrect"]);
    expect(progress.map((row) => row.interval_days)).toEqual([3, 1]);
  });
});
