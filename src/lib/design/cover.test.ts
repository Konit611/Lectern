import { describe, expect, it } from "vitest";
import { coverDesign, hash32, PALETTES } from "./cover";

const med = { title: "Meditations", author: "Marcus Aurelius", language: "en", form: "prose" };
const ras = { title: "羅生門", author: "芥川龍之介", language: "ja", form: "prose" };
const yun = { title: "하늘과 바람과 별과 시", author: "윤동주", language: "ko", form: "verse" };

describe("hash32", () => {
  it("is FNV-1a 32-bit", () => {
    expect(hash32("")).toBe(2166136261);
    expect(hash32("a")).toBe(0xe40c292c);
    expect(hash32("foobar")).toBe(0xbf9cf968);
  });
});

describe("coverDesign", () => {
  it("is deterministic and uses a palette", () => {
    expect(coverDesign(med)).toEqual(coverDesign(med));
    const d = coverDesign(med);
    expect(PALETTES).toContainEqual({ bg: d.bg, fg: d.fg, accent: d.accent });
  });

  it("stacks English titles in capitals, splitting long words", () => {
    const d = coverDesign(med);
    expect(d.layout).toBe("stack");
    expect(d.lines).toEqual(["MEDI", "TATI", "ONS"]);
    expect(d.fontSize).toBe(26);
    expect(["sun", "bar"]).toContain(d.shape);
    expect(d.stars).toEqual([]);
  });

  it("caps stacked lines at five", () => {
    const d = coverDesign({ ...med, title: "Thoughts of Marcus Aurelius Antoninus the Emperor" });
    expect(d.lines).toEqual(["THOU", "GHTS", "OF", "MARCUS", "AURE…"]);
  });

  it("uses vertical layout for Japanese", () => {
    const d = coverDesign(ras);
    expect(d.layout).toBe("vertical");
    expect(d.lines).toEqual(["羅生門"]);
    expect(d.fontSize).toBe(30);
    expect(d.shape).toBe("bar");
  });

  it("uses serif lines and stars for Korean poetry", () => {
    const d = coverDesign(yun);
    expect(d.layout).toBe("serif");
    expect(d.lines).toEqual(["하늘과", "바람과", "별과 시"]);
    expect(d.fontSize).toBe(17);
    expect(d.shape).toBe("stars");
    expect(d.stars.length).toBeGreaterThanOrEqual(3);
    expect(d.stars.length).toBeLessThanOrEqual(5);
    for (const s of d.stars) {
      expect(s.x).toBeGreaterThanOrEqual(15);
      expect(s.x).toBeLessThanOrEqual(85);
      expect(s.y).toBeGreaterThanOrEqual(50);
      expect(s.y).toBeLessThanOrEqual(85);
    }
  });

  it("shrinks long lines", () => {
    expect(coverDesign({ ...med, title: "Incomprehensible" }).lines).toEqual(["INCO", "MPRE", "HENS", "IBLE"]);
    expect(coverDesign({ ...ras, title: "吾輩は猫である" }).fontSize).toBe(15.7);
    expect(coverDesign({ ...yun, form: "prose", title: "가나다라마바" }).fontSize).toBeCloseTo(14.3, 1);
  });
});
