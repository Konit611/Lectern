import { describe, expect, it } from "vitest";
import { splitJapaneseParagraphs } from "./japanese";

describe("splitJapaneseParagraphs", () => {
  it("splits at newline + ideographic space and removes wrapping newlines", () => {
    const raw = "　或日の暮方の事である。一人の\n下人が待っていた。\n　何故かと云うと、\nこの二三年。";
    expect(splitJapaneseParagraphs(raw)).toEqual(["或日の暮方の事である。一人の下人が待っていた。", "何故かと云うと、この二三年。"]);
  });

  it("keeps ideographic spaces in the middle of a line", () => {
    expect(splitJapaneseParagraphs("　勿論　下人は　さっき迄\nいた。")).toEqual(["勿論　下人は　さっき迄いた。"]);
  });

  it("handles CRLF and ASCII spaces around newlines", () => {
    expect(splitJapaneseParagraphs("　一行目 \r\n 二行目。\r\n  　次の段落。")).toEqual(["一行目二行目。", "次の段落。"]);
  });

  it("drops empty paragraphs and surrounding whitespace", () => {
    expect(splitJapaneseParagraphs("\n　\n　本文。\n")).toEqual(["本文。"]);
    expect(splitJapaneseParagraphs("   ")).toEqual([]);
  });

  it("returns one paragraph when there is no indent", () => {
    expect(splitJapaneseParagraphs("羅生門")).toEqual(["羅生門"]);
  });
});
