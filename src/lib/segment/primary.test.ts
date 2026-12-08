import { describe, expect, it } from "vitest";
import { primaryCuts } from "./primary";

const split = (text: string, cuts: number[]) =>
  [0, ...cuts].map((c, i) => text.slice(c, cuts[i] ?? text.length).trim());

describe("primaryCuts", () => {
  it("splits plain sentences and keeps abbreviations", () => {
    const t = "Mr. Smith went home. He slept.";
    expect(split(t, primaryCuts(t)!)).toEqual(["Mr. Smith went home.", "He slept."]);
  });

  it("returns offsets that point at the start of each sentence", () => {
    const t = "It is my duty?—But what of that? Go.";
    const cuts = primaryCuts(t)!;
    expect(cuts.map((c) => t[c])).toEqual(["—", "G"]);
  });

  it("returns no cuts for one sentence", () => {
    expect(primaryCuts("Only one sentence here.")).toEqual([]);
  });

  it("maps repeated sentences to their own positions", () => {
    const t = "Look at it. He said: look at it. Look at it.";
    const cuts = primaryCuts(t)!;
    expect(split(t, cuts)).toEqual(["Look at it.", "He said: look at it.", "Look at it."]);
    expect(cuts[cuts.length - 1]).toBe(t.lastIndexOf("Look at it."));
  });

  it("keeps offsets right with tabs, double spaces, curly quotes and accents", () => {
    const t = "He said, \u201cGo.\u201d\tThen  he went to Ath\u0113nai. Done.";
    const cuts = primaryCuts(t);
    expect(cuts).not.toBeNull();
    for (const c of cuts!) expect(t[c]).toMatch(/\S/);
    expect(split(t, cuts!).join(" ").replace(/\s+/g, " ")).toBe(t.replace(/\s+/g, " "));
  });
});
