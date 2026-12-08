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
});
