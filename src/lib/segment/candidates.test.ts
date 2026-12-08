import { describe, expect, it } from "vitest";
import { endsWithAbbreviation, findCandidates, wordCount } from "./candidates";

const at = (text: string, s: string) => text.indexOf(s);

describe("wordCount", () => {
  it("counts whitespace separated words", () => {
    expect(wordCount("  Short is life. ")).toBe(3);
    expect(wordCount("")).toBe(0);
  });
});

describe("endsWithAbbreviation", () => {
  it("detects listed abbreviations case-insensitively and single capitals", () => {
    expect(endsWithAbbreviation("Herod died in 4 B.C.")).toBe(true);
    expect(endsWithAbbreviation("the impression, i.e.")).toBe(true);
    expect(endsWithAbbreviation("He went to St.")).toBe(true);
    expect(endsWithAbbreviation("son of L.")).toBe(true);
    expect(endsWithAbbreviation("He went home.")).toBe(false);
    expect(endsWithAbbreviation("He said I.")).toBe(true);
  });
});

describe("findCandidates", () => {
  it("flags an existing cut right after an abbreviation", () => {
    const t = "Born in the year M. Antoninus was a good man and ruled well.";
    const { candidates } = findCandidates(t, [at(t, "Antoninus")]);
    expect(candidates).toEqual([{ offset: at(t, "Antoninus"), kind: "cut", reason: "abbrev" }]);
  });

  it("flags an existing cut when the next sentence starts with lowercase or a digit", () => {
    const t = "He came from the city of many houses. and then he went back again to the hills.";
    const { candidates } = findCandidates(t, [at(t, "and then")]);
    expect(candidates).toEqual([{ offset: at(t, "and then"), kind: "cut", reason: "lowercase-next" }]);
  });

  it("flags an existing cut when quotes or parentheses are left open", () => {
    const t = 'He said, "Do this thing now. And he did it at once with joy.';
    const { candidates } = findCandidates(t, [at(t, "And he")]);
    expect(candidates).toEqual([{ offset: at(t, "And he"), kind: "cut", reason: "unbalanced" }]);
  });

  it("does not flag cuts next to short sentences unless an abbreviation is involved", () => {
    const t = "Is it the form of the thing? look at it. Or is it the matter?";
    expect(findCandidates(t, [at(t, "look"), at(t, "Or")]).candidates).toEqual([]);
  });

  it("still flags a cut next to a short sentence when it follows an abbreviation", () => {
    const t = "He was born in A.D. Then he died.";
    const { candidates } = findCandidates(t, [at(t, "Then")]);
    expect(candidates).toEqual([{ offset: at(t, "Then"), kind: "cut", reason: "abbrev" }]);
  });

  it("flags a missed boundary after an abbreviation followed by a capital", () => {
    const t = "Herod died in 4 B.C. His son Archelaus ruled Judaea.";
    const { candidates } = findCandidates(t, []);
    expect(candidates).toEqual([{ offset: at(t, "His"), kind: "missed", reason: "missed-after-abbrev" }]);
  });

  it("does not ask about titles like Mr. or St. as missed boundaries", () => {
    const t = "Mr. Smith went to St. Paul's to pray.";
    expect(findCandidates(t, []).candidates).toEqual([]);
  });

  it("does not look for missed boundaries inside sentences of 80+ words, but counts them", () => {
    const long = "word ".repeat(80) + "in 4 B.C. His son ruled.";
    const r = findCandidates(long, []);
    expect(r.candidates).toEqual([]);
    expect(r.longSentencesSkipped).toBe(1);
  });

  it("returns candidates sorted by offset", () => {
    const t = "Herod died in 4 B.C. His son ruled in A.D. Then he died. and so on until the end of days.";
    const offs = findCandidates(t, [at(t, "and so")]).candidates.map((c) => c.offset);
    expect(offs).toEqual([...offs].sort((a, b) => a - b));
    expect(offs).toHaveLength(3);
  });
});
