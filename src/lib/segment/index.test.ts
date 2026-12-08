import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseGutenbergHtml } from "../gutenberg/parse";
import { segmentParagraph, slicePieces } from "./index";
import { LlmUnavailableError, type LlmChecker, type LlmVerdict } from "./types";

/** 원문에서 offset 뒤에 오는 글자로 답을 정하는 가짜 LLM */
function fakeLlm(decide: (after: string) => LlmVerdict, seen: number[] = []): LlmChecker {
  return {
    model: "fake",
    async judge(text, offset) {
      seen.push(offset);
      return decide(text.slice(offset));
    },
  };
}

describe("slicePieces", () => {
  it("keeps whitespace so that joining gives the original", () => {
    const t = "A b.  C d. E";
    const pieces = slicePieces(t, [6, 11]);
    expect(pieces).toEqual(["A b.  ", "C d. ", "E"]);
    expect(pieces.join("")).toBe(t);
  });
});

describe("segmentParagraph without LLM", () => {
  it("Mr. Smith went home. He slept. → 2 sentences", async () => {
    expect((await segmentParagraph("Mr. Smith went home. He slept.")).sentences).toEqual([
      "Mr. Smith went home.",
      "He slept.",
    ]);
  });

  it("It was A.D. 121. He was born. → 2 sentences", async () => {
    expect((await segmentParagraph("It was A.D. 121. He was born.")).sentences).toEqual([
      "It was A.D. 121.",
      "He was born.",
    ]);
  });

  it("a normal paragraph", async () => {
    const t = "From my grandfather Verus [I learned] good morals and the government of my temper.";
    expect((await segmentParagraph(t)).sentences).toEqual([t]);
  });

  it("does not cut inside a cross reference, only after it", async () => {
    const t = "This is the source of all (vii. 75). Then he left the city.";
    const r = await segmentParagraph(t);
    expect(r.sentences).toEqual(["This is the source of all (vii. 75).", "Then he left the city."]);
    expect(r.changes.some((c) => c.reason === "cross-ref" && c.action === "removed")).toBe(true);
  });

  it("keeps short sentences apart", async () => {
    const t = "Is it the form of the thing? Look at it. Or is it the matter?";
    expect((await segmentParagraph(t)).sentences).toEqual([
      "Is it the form of the thing?",
      "Look at it.",
      "Or is it the matter?",
    ]);
  });

  it("keeps boundaries with no space before them", async () => {
    const t = "It is my duty?—But what of that? Go.";
    const r = await segmentParagraph(t);
    expect(r.sentences.join(" ")).toBe("It is my duty? —But what of that? Go.");
  });
});

describe("segmentParagraph with LLM", () => {
  // wink는 "L."을 이름 약자로 보고 붙인다 → "missed" 후보 하나
  const t = "He spoke to L. Verus the brother of the emperor.";

  it("adds a missed boundary when the LLM says split", async () => {
    const r = await segmentParagraph(t, { llm: fakeLlm(() => ({ kind: "split" })) });
    expect(r.sentences).toEqual(["He spoke to L.", "Verus the brother of the emperor."]);
    expect(r.changes).toContainEqual(
      expect.objectContaining({ action: "added", source: "llm", model: "fake", offset: t.indexOf("Verus") }),
    );
    expect(r.stats.candidates).toBe(1);
  });

  it("removes an existing boundary when the LLM says nosplit", async () => {
    // wink는 소문자 앞에서 자른다 → lowercase-next 후보 → nosplit이면 경계를 지운다
    const v = "He came from the city of many houses. and then he went back again to the hills.";
    expect((await segmentParagraph(v)).sentences).toHaveLength(2);
    const r = await segmentParagraph(v, { llm: fakeLlm(() => ({ kind: "nosplit" })) });
    expect(r.sentences).toEqual([v]);
    expect(r.changes).toContainEqual(expect.objectContaining({ action: "removed", source: "llm" }));
  });

  it("can add and remove boundaries in the same paragraph", async () => {
    const w = "He spoke to L. Verus the brother of the emperor. and then he went back again to the hills.";
    const r = await segmentParagraph(w, {
      llm: fakeLlm((after) => (after.startsWith("Verus") ? { kind: "split" } : { kind: "nosplit" })),
    });
    expect(r.sentences).toEqual([
      "He spoke to L.",
      "Verus the brother of the emperor. and then he went back again to the hills.",
    ]);
  });

  it("keeps the primary result and records it when the prompts disagree or fail", async () => {
    for (const verdict of [{ kind: "disagree" }, { kind: "error", message: "bad json" }] as LlmVerdict[]) {
      const r = await segmentParagraph(t, { llm: fakeLlm(() => verdict) });
      expect(r.sentences).toEqual([t]);
      expect(r.changes).toContainEqual(expect.objectContaining({ action: "kept", source: "llm" }));
      // 오류는 경고로도 남긴다 (모델 이름 오타 등을 눈치챌 수 있게)
      expect(r.warnings).toHaveLength(verdict.kind === "error" ? 1 : 0);
    }
  });

  it("skips the LLM step with one warning when Ollama is down", async () => {
    const seen: number[] = [];
    const down: LlmChecker = {
      model: "down",
      async judge(_t, o) {
        seen.push(o);
        throw new LlmUnavailableError("connection refused");
      },
    };
    const u = "Herod died in 4 B.C. His son ruled. Then in A.D. Many came.";
    const r = await segmentParagraph(u, { llm: down });
    expect(seen).toHaveLength(1);
    expect(r.warnings).toHaveLength(1);
    expect(r.sentences.join(" ")).toBe(u);
  });

  it("never asks the LLM when there are no candidates", async () => {
    const seen: number[] = [];
    await segmentParagraph("He went home. He slept well that night.", { llm: fakeLlm(() => ({ kind: "split" }), seen) });
    expect(seen).toEqual([]);
  });
});

describe("segmentParagraph on real paragraphs (Meditations, 100 sampled, with and without a random LLM)", () => {
  const html = readFileSync("data/raw/15877.html", "utf8");
  const paragraphs = parseGutenbergHtml(html, { chapterFilter: (t) => /^[IVXLC]+\.$/.test(t) }).chapters.flatMap(
    (c) => c.paragraphs.map((p) => p.text),
  );
  // 고정 시드 의사 난수 (mulberry32)
  let seed = 1;
  const rand = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
  const sample = Array.from({ length: 100 }, () => paragraphs[Math.floor(rand() * paragraphs.length)]);
  const randomLlm = fakeLlm(() => (rand() < 0.5 ? { kind: "split" } : { kind: "nosplit" }));

  it("every sentence is non-empty, trimmed, and they appear in order in the paragraph", async () => {
    for (const p of sample) {
      for (const llm of [undefined, randomLlm]) {
        const { sentences } = await segmentParagraph(p, { llm });
        let cursor = 0;
        for (const s of sentences) {
          expect(s.length).toBeGreaterThan(0);
          expect(s).toBe(s.trim());
          const at = p.indexOf(s, cursor);
          expect(at).toBeGreaterThanOrEqual(cursor);
          expect(p.slice(cursor, at).trim()).toBe("");
          cursor = at + s.length;
        }
        expect(p.slice(cursor).trim()).toBe("");
      }
    }
  });
});
