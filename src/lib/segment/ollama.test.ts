import { describe, expect, it } from "vitest";
import { buildSnippet, createOllamaChecker, PROMPT_A, PROMPT_B } from "./ollama";
import { LlmUnavailableError } from "./types";

type Call = { url: string; body: Record<string, unknown> };

/** prompt A와 B에 각각 줄 응답 문자열(Ollama의 response 필드)을 받는 가짜 fetch */
function fakeFetch(answers: { A: string; B: string }, calls: Call[] = []): typeof fetch {
  return (async (url: string | URL | Request, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body));
    calls.push({ url: String(url), body });
    const response = body.system === PROMPT_A ? answers.A : answers.B;
    return new Response(JSON.stringify({ response }), { status: 200 });
  }) as typeof fetch;
}

describe("buildSnippet", () => {
  it("puts the marker right after the punctuation, before the space", () => {
    expect(buildSnippet("Mr. Smith went home.", 4)).toBe("Mr.⟦|⟧ Smith went home.");
  });

  it("keeps at most 200 characters on each side", () => {
    const text = "a".repeat(300) + ". " + "b".repeat(300);
    const s = buildSnippet(text, 302);
    expect(s).toBe("a".repeat(199) + ".⟦|⟧ " + "b".repeat(199));
  });
});

describe("createOllamaChecker", () => {
  const text = "Herod died in 4 B.C. His son ruled.";
  const offset = text.indexOf("His");

  it("sends both prompts to /api/generate with JSON format, no thinking, temperature 0", async () => {
    const calls: Call[] = [];
    const c = createOllamaChecker({ model: "m1", baseUrl: "http://x:1", fetchImpl: fakeFetch({ A: '{"split":true}', B: '{"split":true}' }, calls) });
    expect(c.model).toBe("m1");
    await c.judge(text, offset);
    expect(calls).toHaveLength(2);
    for (const call of calls) {
      expect(call.url).toBe("http://x:1/api/generate");
      expect(call.body).toMatchObject({ model: "m1", format: "json", stream: false, think: false, options: { temperature: 0 } });
      expect(call.body.prompt).toBe("Text: " + buildSnippet(text, offset));
    }
    expect(calls.map((c) => c.body.system).sort()).toEqual([PROMPT_A, PROMPT_B].sort());
  });

  it("returns split / nosplit only when both prompts agree", async () => {
    const judge = (A: string, B: string) =>
      createOllamaChecker({ fetchImpl: fakeFetch({ A, B }) }).judge(text, offset);
    expect(await judge('{"split":true}', '{"abbreviation":true,"split":true}')).toEqual({ kind: "split" });
    expect(await judge('{"split":false}', '{"split":false}')).toEqual({ kind: "nosplit" });
    expect(await judge('{"split":true}', '{"split":false}')).toEqual({ kind: "disagree" });
  });

  it("returns error for broken JSON or a missing boolean", async () => {
    const judge = (A: string, B: string) =>
      createOllamaChecker({ fetchImpl: fakeFetch({ A, B }) }).judge(text, offset);
    expect((await judge("not json", '{"split":true}')).kind).toBe("error");
    expect((await judge('{"split":"yes"}', '{"split":true}')).kind).toBe("error");
  });

  it("returns error for a non-200 response", async () => {
    const f = (async () => new Response("server error", { status: 500 })) as typeof fetch;
    expect((await createOllamaChecker({ fetchImpl: f }).judge(text, offset)).kind).toBe("error");
  });

  it("throws LlmUnavailableError when the model does not exist (404)", async () => {
    const f = (async () => new Response('{"error":"model not found"}', { status: 404 })) as typeof fetch;
    await expect(createOllamaChecker({ model: "nope", fetchImpl: f }).judge(text, offset)).rejects.toBeInstanceOf(
      LlmUnavailableError,
    );
  });

  it("passes an abort signal so a hung Ollama times out", async () => {
    let signal: AbortSignal | null | undefined;
    const f = (async (_u: string | URL | Request, init?: RequestInit) => {
      signal = init?.signal;
      return new Response(JSON.stringify({ response: '{"split":true}' }), { status: 200 });
    }) as typeof fetch;
    await createOllamaChecker({ fetchImpl: f }).judge(text, offset);
    expect(signal).toBeInstanceOf(AbortSignal);
  });

  it("throws LlmUnavailableError when Ollama cannot be reached", async () => {
    const f = (async () => {
      throw new TypeError("fetch failed");
    }) as typeof fetch;
    await expect(createOllamaChecker({ fetchImpl: f }).judge(text, offset)).rejects.toBeInstanceOf(LlmUnavailableError);
  });

  it("defaults to qwen3:30b on localhost:11434, or SEGMENT_MODEL", async () => {
    const calls: Call[] = [];
    const prev = process.env.SEGMENT_MODEL;
    delete process.env.SEGMENT_MODEL;
    const c = createOllamaChecker({ fetchImpl: fakeFetch({ A: '{"split":true}', B: '{"split":true}' }, calls) });
    expect(c.model).toBe("qwen3:30b");
    await c.judge(text, offset);
    expect(calls[0].url).toBe("http://localhost:11434/api/generate");
    process.env.SEGMENT_MODEL = "qwen3:14b";
    expect(createOllamaChecker().model).toBe("qwen3:14b");
    if (prev === undefined) delete process.env.SEGMENT_MODEL;
    else process.env.SEGMENT_MODEL = prev;
  });
});
