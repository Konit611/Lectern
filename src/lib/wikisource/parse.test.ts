import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { cacheFile } from "./api";
import { collectionSubpages } from "./collection";
import { COLLECTIONS } from "./collections";
import { applyPoemFixes, parseOriginalTitle, parsePoemHtml, splitPoemDate } from "./poem";

const COLLECTION = "하늘과 바람과 별과 시 (1948년)";
const cached = (title: string) => JSON.parse(readFileSync(cacheFile("data/raw/wikisource", title), "utf8")).html as string;

describe("collectionSubpages", () => {
  it("lists the 31 poems in order without the preface and afterword", () => {
    const pages = collectionSubpages(cached(COLLECTION), COLLECTION, ["서", "발문"]);
    expect(pages).toHaveLength(31);
    expect(pages[0]).toBe(`${COLLECTION}/서시`);
    expect(pages[18]).toBe(`${COLLECTION}/별 헤는 밤`);
    expect(pages.at(-1)).toBe(`${COLLECTION}/참회록`);
  });

  it("dedupes and ignores unrelated links", () => {
    const html = `<a title="X/a">a</a><a title="Other/b">b</a><a title="X/a">a</a><a title="X/c">c</a><a title="X">x</a>`;
    expect(collectionSubpages(html, "X", ["c"])).toEqual(["X/a"]);
  });
});

describe("parsePoemHtml", () => {
  it("서시: 8-line stanza, 1-line stanza, date; no scan headers", () => {
    expect(parsePoemHtml(cached(`${COLLECTION}/서시`))).toEqual([
      [
        "죽는 날까지 하늘을 우르러",
        "한점 부끄럼이 없기를,",
        "잎새에 이는 바람에도",
        "나는 괴로워했다.",
        "별을 노래하는 마음으로",
        "모든 죽어가는것을 사랑해야지",
        "그리고 나한테 주어진 길을",
        "걸어가야겠다.",
      ],
      ["오늘 밤에도 별이 바람에 스치운다."],
      ["(1941. 11. 20)"],
    ]);
  });

  it("별 헤는 밤: joins lines across page breaks, date in <dd>", () => {
    const stanzas = parsePoemHtml(cached(`${COLLECTION}/별 헤는 밤`));
    const lines = stanzas.flat();
    expect(lines[0]).toBe("季節이 지나가는 하늘에는");
    // 쪽이 바뀌어도 같은 연: "별 하나에 사랑과" 다음 줄이 "별 하나에 쓸쓸함과"
    const s = stanzas.find((st) => st.includes("별 하나에 사랑과"))!;
    expect(s[s.indexOf("별 하나에 사랑과") + 1]).toBe("별 하나에 쓸쓸함과");
    const t = stanzas.find((st) => st.includes("어머님,"))!;
    expect(t[t.indexOf("어머님,") + 1]).toBe("그리고 당신은 멀리 北間島에 계십니다.");
    expect(stanzas.at(-1)).toEqual(["(1941. 11. 5)"]);
    expect(lines).not.toContain("별 헤는 밤");
    expect(lines.at(-2)).toBe("자랑처럼 풀이 무성할게외다.");
  });

  it("handles a small synthetic poem with multiple <p> and no date", () => {
    const html = `<div class="prp-pages-output"><div class="tiInherit"><p>제목</p></div>
      <div class="poem"><p>가<br/>나&nbsp;&nbsp;다<br/><br/><br/>라</p><p>마</p></div></div>`;
    expect(parsePoemHtml(html)).toEqual([["가", "나 다"], ["라"], ["마"]]);
  });

  it("흐르는 거리: a prose poem without div.poem, one stanza per paragraph", () => {
    const stanzas = parsePoemHtml(cached(`${COLLECTION}/흐르는 거리`));
    expect(stanzas).toHaveLength(4);
    expect(stanzas[0][0].startsWith("으스럼이 안개가 흐른다.")).toBe(true);
    expect(stanzas.at(-1)).toEqual(["이 밤을 하염없이 안개가 흐른다."]);
    expect(stanzas.flat()).not.toContain("흐르는 거리");
  });

  it("참회록: keeps the first edition's printed date (1924) and drops template CSS", () => {
    const stanzas = parsePoemHtml(cached(`${COLLECTION}/참회록`));
    expect(stanzas.at(-1)).toEqual(["(1924)"]);
    expect(stanzas.flat().join("\n")).not.toMatch(/mw-parser-output|tooltip|\{/);
  });

  it("throws when there is no poem text", () => {
    expect(() => parsePoemHtml("<div>nothing</div>")).toThrow();
  });
});

describe("parseOriginalTitle", () => {
  it("reads the title printed in the 1948 edition", () => {
    expect(parseOriginalTitle(cached(`${COLLECTION}/자화상`))).toBe("自畵像");
    expect(parseOriginalTitle(cached(`${COLLECTION}/서시`))).toBe("序詩");
    expect(parseOriginalTitle(cached(`${COLLECTION}/태초의 아침`))).toBe("太初의 아츰");
    expect(parseOriginalTitle(cached(`${COLLECTION}/별 헤는 밤`))).toBe("별 헤는 밤");
    expect(parseOriginalTitle("<div class=\"prp-pages-output\"><p>x</p></div>")).toBeNull();
  });
});

describe("splitPoemDate", () => {
  it("takes a one-line date stanza off the end", () => {
    expect(splitPoemDate([["가"], ["(1941. 11. 20)"]])).toEqual({ stanzas: [["가"]], date: "(1941. 11. 20)" });
    expect(splitPoemDate([["가"], ["나"]])).toEqual({ stanzas: [["가"], ["나"]], date: null });
    expect(splitPoemDate([["가", "(1941)"]])).toEqual({ stanzas: [["가", "(1941)"]], date: null });
  });
});

describe("applyPoemFixes", () => {
  it("starts a new stanza or joins a word cut at a page break", () => {
    const st = [["a", "b", "c"], ["d", "e"]];
    expect(applyPoemFixes(st, [{ stanzaBreakBefore: "b", note: "" }])).toEqual([["a"], ["b", "c"], ["d", "e"]]);
    expect(applyPoemFixes(st, [{ joinBefore: "e", note: "" }])).toEqual([["a", "b", "c"], ["de"]]);
    expect(st).toEqual([["a", "b", "c"], ["d", "e"]]); // 원본은 그대로
  });

  it("throws when the line is missing, ambiguous or already starts a stanza", () => {
    expect(() => applyPoemFixes([["a"]], [{ joinBefore: "z", note: "" }])).toThrow(/found 0/);
    expect(() => applyPoemFixes([["a", "ab"]], [{ joinBefore: "a", note: "" }])).toThrow(/found 2/);
    expect(() => applyPoemFixes([["a", "b"]], [{ stanzaBreakBefore: "a", note: "" }])).toThrow(/already/);
  });

  it("fixes the 1948 collection's page breaks", () => {
    const fixes = COLLECTIONS[COLLECTION].fixes!;
    const fixed = (t: string) => applyPoemFixes(parsePoemHtml(cached(`${COLLECTION}/${t}`)), fixes[t]);
    expect(fixed("병원").flat().some((l) => l.endsWith("健康도 速히 回復되기를 바라며 그가 누웠던 자리에 누워 본다."))).toBe(true);
    expect(fixed("사랑스런 추억").flat().some((l) => l.includes("下宿房에서, 옛거리에"))).toBe(true);
    const cross = fixed("십자가");
    expect(cross.find((s) => s[0] === "목아지를 드리우고")).toHaveLength(4);
    // 모든 교정이 원문에서 정확히 한 줄을 찾는다
    for (const t of Object.keys(fixes)) expect(() => fixed(t)).not.toThrow();
  });
});
