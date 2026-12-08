import { describe, expect, it } from "vitest";
import { sentenceSpans } from "./eval-sentences";

describe("sentenceSpans", () => {
  it("finds repeated sentences at their own positions", () => {
    const p = "Look at it. He said: look at it. Look at it.";
    const spans = sentenceSpans(p, ["Look at it.", "He said: look at it.", "Look at it."]);
    expect(spans.map((s) => s.start)).toEqual([0, 12, 33]);
    for (const s of spans) expect(p.slice(s.start, s.end)).toBe(s.text);
  });

  it("throws when a sentence is not in the paragraph", () => {
    expect(() => sentenceSpans("A b. C d.", ["A b.", "X y."])).toThrow();
  });
});
