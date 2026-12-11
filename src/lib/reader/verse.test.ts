import { describe, expect, it } from "vitest";
import { isProseLine, lineLength, toVerseLines } from "./verse";

const s = (text: string, continuesLine = false) => ({ text, continuesLine });

describe("toVerseLines", () => {
  it("breaks at newlines inside a sentence and keeps continuing sentences on the same line", () => {
    const lines = toVerseLines([s("가 나\n다."), s("라.", true), s("마")]);
    expect(lines.map((l) => l.map((seg) => seg.text))).toEqual([["가 나"], ["다.", "라."], ["마"]]);
    expect(lines[1].map((seg) => seg.last)).toEqual([true, true]);
    expect(lines[0][0].last).toBe(false);
  });

  it("starts a new line for the first sentence even if marked as continuing", () => {
    expect(toVerseLines([s("가", true)])).toHaveLength(1);
  });
});

describe("isProseLine", () => {
  it("counts the spaces between sentences on one line", () => {
    const [line] = toVerseLines([s("가".repeat(15)), s("나".repeat(15), true)]);
    expect(lineLength(line)).toBe(31);
    expect(isProseLine(line)).toBe(true);
    expect(isProseLine(toVerseLines([s("죽는 날까지 하늘을 우르러")])[0])).toBe(false);
  });
});
