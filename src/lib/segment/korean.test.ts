import { describe, expect, it } from "vitest";
import { splitKoreanVerse } from "./korean";

const texts = (lines: string[]) => splitKoreanVerse(lines).map((s) => s.text);

describe("splitKoreanVerse", () => {
  it("lets one sentence run over several lines (서시)", () => {
    const stanza = [
      "죽는 날까지 하늘을 우르러",
      "한점 부끄럼이 없기를,",
      "잎새에 이는 바람에도",
      "나는 괴로워했다.",
      "별을 노래하는 마음으로",
      "걸어가야겠다.",
    ];
    expect(splitKoreanVerse(stanza)).toEqual([
      { text: "죽는 날까지 하늘을 우르러\n한점 부끄럼이 없기를,\n잎새에 이는 바람에도\n나는 괴로워했다.", continuesLine: false },
      { text: "별을 노래하는 마음으로\n걸어가야겠다.", continuesLine: false },
    ]);
  });

  it("splits sentences inside one line and marks them as continuing the line (자화상)", () => {
    expect(splitKoreanVerse(["돌아가다 생각하니 그 사나이가 가엾어집니다. 도로 가 들여다 보니 사나이는 그대로 있습니다."])).toEqual([
      { text: "돌아가다 생각하니 그 사나이가 가엾어집니다.", continuesLine: false },
      { text: "도로 가 들여다 보니 사나이는 그대로 있습니다.", continuesLine: true },
    ]);
  });

  it("handles a sentence that ends mid-line and goes on to the next line", () => {
    expect(splitKoreanVerse(["거리가 흘러간다. 저 바퀴가", "어디로 가는것일까?", "끝없이"])).toEqual([
      { text: "거리가 흘러간다.", continuesLine: false },
      { text: "저 바퀴가\n어디로 가는것일까?", continuesLine: true },
      { text: "끝없이", continuesLine: false },
    ]);
  });

  it("keeps a stanza without sentence marks as one sentence", () => {
    expect(texts(["내를 건너서 숲으로", "고개를 넘어서 마을로"])).toEqual(["내를 건너서 숲으로\n고개를 넘어서 마을로"]);
  });

  it("does not split dates, ellipses or after a closing quote", () => {
    expect(texts(["(1941. 11. 20)"])).toEqual(["(1941. 11. 20)"]);
    expect(texts(["오늘도…… 내일도……"])).toEqual(["오늘도…… 내일도……"]);
    expect(texts(["그래서... 갔다. 끝"])).toEqual(["그래서... 갔다.", "끝"]);
    expect(texts(["“어머니!” 하고 불러 본다."])).toEqual(["“어머니!” 하고 불러 본다."]);
    expect(texts(["슬픈얼골― 아름다운 順伊의 얼골이 어린다."])).toEqual(["슬픈얼골― 아름다운 順伊의 얼골이 어린다."]);
  });

  it("splits after a closing quote only at a line break", () => {
    expect(splitKoreanVerse(["“그만 가자.”", "그는 말했다."])).toEqual([
      { text: "“그만 가자.”", continuesLine: false },
      { text: "그는 말했다.", continuesLine: false },
    ]);
    expect(texts(["“어머니!” 하고 불러 본다. 그리고 운다."])).toEqual(["“어머니!” 하고 불러 본다.", "그리고 운다."]);
  });

  it("understands full-width marks, even without a space after them", () => {
    expect(splitKoreanVerse(["바람이 분다。나는 간다！ 어디로？", "모른다"])).toEqual([
      { text: "바람이 분다。", continuesLine: false },
      { text: "나는 간다！", continuesLine: true },
      { text: "어디로？", continuesLine: true },
      { text: "모른다", continuesLine: false },
    ]);
  });

  it("does not split a half-width mark with no space after it", () => {
    expect(texts(["3.14와 a.b는 그대로"])).toEqual(["3.14와 a.b는 그대로"]);
  });

  it("rejoins to the stanza (newline or space between sentences)", () => {
    const lines = ["女子는 일어나 옷깃을 여민다. 나는", "성내서는 안된다! 그러나… 또 무엇이?", "“끝.”", "정말"];
    const out = splitKoreanVerse(lines);
    expect(out).toHaveLength(5);
    const joined = out.map((s, i) => (i === 0 ? "" : s.continuesLine ? " " : "\n") + s.text).join("");
    expect(joined).toBe(lines.join("\n"));
  });

  it("returns nothing for an empty stanza", () => {
    expect(splitKoreanVerse([])).toEqual([]);
  });
});
