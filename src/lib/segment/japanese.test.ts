import { describe, expect, it } from "vitest";
import { japaneseCuts } from "./japanese";

const split = (t: string) => {
  const cuts = japaneseCuts(t);
  return [0, ...cuts].map((c, i) => t.slice(c, cuts[i] ?? t.length).trim());
};

describe("japaneseCuts", () => {
  it("splits after 。", () => {
    expect(split("或日の暮方の事である。一人の下人が、羅生門の下で雨やみを待っていた。")).toEqual([
      "或日の暮方の事である。",
      "一人の下人が、羅生門の下で雨やみを待っていた。",
    ]);
  });

  it("skips the ideographic space after a sentence", () => {
    const t = "待っていた。　広い門の下には、誰もいない。";
    expect(split(t)).toEqual(["待っていた。", "広い門の下には、誰もいない。"]);
    expect(t[japaneseCuts(t)[0]]).toBe("広");
  });

  it("does not split inside 「」", () => {
    expect(split("作者はさっき、「下人が雨やみを待っていた。」と書いた。しかし、下人は困った。")).toEqual([
      "作者はさっき、「下人が雨やみを待っていた。」と書いた。",
      "しかし、下人は困った。",
    ]);
  });

  it("splits after a quote that ends a sentence", () => {
    expect(split("「何をしていた。云え。云わぬと、これだぞよ。」下人は、老婆をつき放すと云った。")).toEqual([
      "「何をしていた。云え。云わぬと、これだぞよ。」",
      "下人は、老婆をつき放すと云った。",
    ]);
  });

  it("does not split inside reading parentheses", () => {
    expect(split("鴉の糞（くそ）が、点々と白く見える。次の文。")).toEqual(["鴉の糞（くそ）が、点々と白く見える。", "次の文。"]);
  });

  it("groups ！？ and … with the end", () => {
    expect(split("何だと！？ そうか……。")).toEqual(["何だと！？", "そうか……。"]);
  });

  it("returns no cuts for one sentence or a trailing terminator", () => {
    expect(japaneseCuts("一つの文。")).toEqual([]);
    expect(japaneseCuts("終わりのない文")).toEqual([]);
  });

  it("tolerates unbalanced closing brackets", () => {
    expect(split("あ」い。う。")).toEqual(["あ」い。", "う。"]);
  });
});
