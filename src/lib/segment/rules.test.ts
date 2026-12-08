import { describe, expect, it } from "vitest";
import { removeCrossRefCuts } from "./rules";

const at = (text: string, s: string) => text.indexOf(s);

describe("removeCrossRefCuts", () => {
  it("removes cuts inside a parenthesised cross reference", () => {
    const t = "the source of all (vii. 75). Then he left.";
    const r = removeCrossRefCuts(t, [at(t, "75)."), at(t, "Then")]);
    expect(r.cuts).toEqual([at(t, "Then")]);
    expect(r.changes).toHaveLength(1);
    expect(r.changes[0]).toMatchObject({ offset: at(t, "75)."), action: "removed", source: "rule", reason: "cross-ref" });
    expect(r.changes[0].context).toContain("⟦|⟧");
  });

  it("removes every cut in a chain of references", () => {
    const t = "See Epictetus, iii. 24; and vii. 29; ix. 38. Then go.";
    const r = removeCrossRefCuts(t, [at(t, "24;"), at(t, "29;"), at(t, "38."), at(t, "Then")]);
    expect(r.cuts).toEqual([at(t, "Then")]);
    expect(r.changes).toHaveLength(3);
  });

  it("keeps cuts that are not cross references", () => {
    const t = "He said I. 21 men came. Then go. vi. Next";
    const cuts = [at(t, "21"), at(t, "Then"), at(t, "Next")];
    expect(removeCrossRefCuts(t, cuts)).toEqual({ cuts, changes: [] });
  });

  it("does not treat English words made of i, v, x, l, c as roman numerals", () => {
    for (const word of ["civil", "civic", "ill", "vivi"]) {
      const t = `We are ${word}. 3 men came to the house. Then went.`;
      const cuts = [at(t, "3 men"), at(t, "Then")];
      expect(removeCrossRefCuts(t, cuts).cuts, word).toEqual(cuts);
    }
  });

  it("accepts the roman numerals used in references", () => {
    for (const n of ["i", "iv", "vi", "ix", "xii", "xxxix", "xl", "lxxv"]) {
      const t = `see ${n}. 12 and more.`;
      expect(removeCrossRefCuts(t, [at(t, "12")]).cuts, n).toEqual([]);
    }
  });
});
