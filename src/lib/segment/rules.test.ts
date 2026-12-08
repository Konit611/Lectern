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
});
