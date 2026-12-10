import { describe, expect, it } from "vitest";
import { splitKoreanLine } from "./korean";

describe("splitKoreanLine", () => {
  it("keeps a line with one sentence (or none) as is", () => {
    expect(splitKoreanLine("죽는 날까지 하늘을 우르러")).toEqual(["죽는 날까지 하늘을 우르러"]);
    expect(splitKoreanLine("나는 괴로워했다.")).toEqual(["나는 괴로워했다."]);
    expect(splitKoreanLine("")).toEqual([""]);
  });

  it("splits sentences inside one line", () => {
    expect(splitKoreanLine("돌아가다 생각하니 그 사나이가 가엾어집니다. 도로 가 들여다 보니 사나이는 그대로 있습니다.")).toEqual([
      "돌아가다 생각하니 그 사나이가 가엾어집니다.",
      "도로 가 들여다 보니 사나이는 그대로 있습니다.",
    ]);
  });

  it("splits on ? and ! too, and keeps a trailing fragment", () => {
    expect(splitKoreanLine("거리가 흘러간다. 모든 바퀴가 어디로 흘리워 가는것일까? 碇泊할 아무 港口도 없이,")).toEqual([
      "거리가 흘러간다.",
      "모든 바퀴가 어디로 흘리워 가는것일까?",
      "碇泊할 아무 港口도 없이,",
    ]);
  });

  it("does not split at an ellipsis", () => {
    expect(splitKoreanLine("오늘도…… 내일도……")).toEqual(["오늘도…… 내일도……"]);
    expect(splitKoreanLine("그래서... 갔다. 끝")).toEqual(["그래서... 갔다.", "끝"]);
  });

  it("does not split dates or a dash", () => {
    expect(splitKoreanLine("(1941. 11. 20)")).toEqual(["(1941. 11. 20)"]);
    expect(splitKoreanLine("슬픈얼골― 아름다운 順伊의 얼골이 어린다.")).toEqual(["슬픈얼골― 아름다운 順伊의 얼골이 어린다."]);
  });

  it("does not split after a closing quote (the sentence goes on)", () => {
    expect(splitKoreanLine("“어머니!” 하고 불러 본다.")).toEqual(["“어머니!” 하고 불러 본다."]);
  });

  it("rejoins to the original line", () => {
    const line = "女子는 자리에서 일어나 옷깃을 여민다. 나는 성내서는 안된다! 그러나… 또 무엇이? 끝";
    expect(splitKoreanLine(line).join(" ")).toBe(line);
  });
});
