import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import {
  normalizeWhitespace,
  parseGutenbergHtml,
  splitLabel,
  stripCorruptionMarks,
  type ParsedBook,
} from "./parse";

const HTML = readFileSync("data/raw/15877.html", "utf8");
const MEDITATIONS = { chapterFilter: (t: string) => /^[IVXLC]+\.$/.test(t) };

describe("normalizeWhitespace", () => {
  it("collapses newlines and runs of spaces, trims ends", () => {
    expect(normalizeWhitespace("  a\n b \t\t c  ")).toBe("a b c");
  });
  it("keeps other characters as they are", () => {
    expect(normalizeWhitespace("?—But [I learned] Ἐπικτείοις")).toBe("?—But [I learned] Ἐπικτείοις");
  });
});

describe("splitLabel", () => {
  it("splits arabic numbers", () => {
    expect(splitLabel("2. From the reputation")).toEqual({ label: "2", text: "From the reputation" });
    expect(splitLabel("49. Be like the promontory")).toEqual({ label: "49", text: "Be like the promontory" });
  });
  it("splits roman numerals", () => {
    expect(splitLabel("IV. Some text")).toEqual({ label: "IV", text: "Some text" });
  });
  it("leaves text without a label alone", () => {
    expect(splitLabel("From my grandfather")).toEqual({ label: null, text: "From my grandfather" });
    expect(splitLabel("2.5 is a number")).toEqual({ label: null, text: "2.5 is a number" });
    expect(splitLabel("I am here.")).toEqual({ label: null, text: "I am here." });
  });
});

describe("stripCorruptionMarks", () => {
  it("removes + marks and reports them", () => {
    expect(stripCorruptionMarks("consideration:+ he had")).toEqual({ text: "consideration: he had", hadMark: true });
    expect(stripCorruptionMarks("plain text")).toEqual({ text: "plain text", hadMark: false });
  });
});

describe("parseGutenbergHtml (Meditations #15877)", () => {
  let book: ParsedBook;
  let allText: string;
  beforeAll(() => {
    book = parseGutenbergHtml(HTML, MEDITATIONS);
    allText = book.chapters.flatMap((c) => c.paragraphs.map((p) => p.text)).join("\n");
  });

  it("reads title and author from the header", () => {
    expect(book.title).toBe("Thoughts of Marcus Aurelius Antoninus");
    expect(book.author).toBe("Emperor of Rome Marcus Aurelius");
  });

  it("has the 12 books I. to XII.", () => {
    expect(book.chapters.map((c) => c.title)).toEqual([
      "I.", "II.", "III.", "IV.", "V.", "VI.", "VII.", "VIII.", "IX.", "X.", "XI.", "XII.",
    ]);
  });

  it("first paragraph of book I keeps translator brackets and has no label", () => {
    expect(book.chapters[0].paragraphs[0]).toEqual({
      label: null,
      text: "From my grandfather Verus [I learned] good morals and the government of my temper.",
      hasCorruptionMark: false,
    });
  });

  it("second paragraph of book I has label 2", () => {
    const p = book.chapters[0].paragraphs[1];
    expect(p.label).toBe("2");
    expect(p.text.startsWith("From the reputation and remembrance of my father, modesty")).toBe(true);
  });

  // 12/8 시험 파서는 530이었지만 이미지 캡션 3개를 문단으로 셌다. 캡션을 빼고 XI 30·31절을 나누면 527
  it("has 527 paragraphs in total", () => {
    expect(book.chapters.reduce((n, c) => n + c.paragraphs.length, 0)).toBe(527);
  });

  it("splits sections joined by <br><br> inside one <p> (XI 30 and 31)", () => {
    const xi = book.chapters[10].paragraphs;
    const i30 = xi.findIndex((p) => p.label === "30");
    expect(xi[i30].text).toBe("A slave thou art: free speech is not for thee.");
    expect(xi[i30 + 1].label).toBe("31");
    expect(xi[i30 + 1].text.startsWith("And my heart laughed within.")).toBe(true);
  });

  it("every book has consecutive section labels 2..N", () => {
    for (const c of book.chapters) {
      const nums = c.paragraphs.filter((p) => p.label).map((p) => Number(p.label));
      const max = Math.max(...nums);
      for (let i = 2; i <= max; i++) expect(nums, `${c.title} missing ${i}`).toContain(i);
    }
  });

  it("contains no boilerplate, footnote markers, footnotes, captions or + marks", () => {
    expect(allText).not.toMatch(/\[[A-Z]\]/);
    expect(allText).not.toContain("Project Gutenberg");
    expect(allText).not.toContain("Footnote");
    expect(allText).not.toContain("His mother was Domitia Calvilla");
    expect(allText).not.toContain("INTERIOR OF THE PARTHENON");
    expect(allText).not.toContain("+");
    expect(book.chapters.some((c) => c.paragraphs.some((p) => p.hasCorruptionMark))).toBe(true);
  });

  it("keeps the original letters of transcriber corrections", () => {
    expect(allText).toContain("enioyment");
  });

  it("has no empty paragraphs and no paragraph starting with a label", () => {
    for (const c of book.chapters)
      for (const p of c.paragraphs) {
        expect(p.text.length).toBeGreaterThan(0);
        expect(p.text).not.toMatch(/^\d+\.\s/);
      }
  });

  it("drops headings without paragraphs when no filter is given", () => {
    const all = parseGutenbergHtml(HTML);
    expect(all.chapters.every((c) => c.paragraphs.length > 0)).toBe(true);
    expect(all.chapters.map((c) => c.title)).not.toContain("OF");
  });
});

describe("parseGutenbergHtml without pg-header/pg-footer", () => {
  // 오래된 구텐베르크 HTML처럼: 안내문이 평범한 문단이고 START/END 표시만 있다
  const stripped = HTML.replace(
    /<header[^>]*id="pg-header"[\s\S]*?<\/header>/,
    "<p>Project Gutenberg boilerplate before.</p><p>*** START OF THE PROJECT GUTENBERG EBOOK THOUGHTS ***</p>",
  ).replace(
    /<footer[^>]*id="pg-footer"[\s\S]*?<\/footer>/,
    "<p>*** END OF THE PROJECT GUTENBERG EBOOK THOUGHTS ***</p><h2>LICENSE</h2><p>Project Gutenberg license after.</p>",
  );

  it("cuts by START/END markers", () => {
    const book = parseGutenbergHtml(stripped, MEDITATIONS);
    expect(book.chapters).toHaveLength(12);
    expect(book.chapters.reduce((n, c) => n + c.paragraphs.length, 0)).toBe(527);
    const all = parseGutenbergHtml(stripped);
    const text = all.chapters.flatMap((c) => c.paragraphs.map((p) => p.text)).join("\n");
    expect(text).not.toContain("Project Gutenberg");
  });

  it("throws when there is neither a header nor START/END markers", () => {
    expect(() => parseGutenbergHtml("<html><body><h2>I.</h2><p>Text.</p></body></html>")).toThrow();
  });
});

describe("parseGutenbergHtml (羅生門 #1982, Japanese)", () => {
  const html = readFileSync("data/raw/1982.html", "utf8");
  const book = parseGutenbergHtml(html, { language: "ja", startAfter: "芥川龍之介", singleChapter: "羅生門" });
  const paragraphs = book.chapters.flatMap((c) => c.paragraphs.map((p) => p.text));

  it("is one chapter titled 羅生門 without the English note, title or author lines", () => {
    expect(book.chapters.map((c) => c.title)).toEqual(["羅生門"]);
    const all = paragraphs.join("\n");
    // 원문에 "Sentimentalisme"이 있으므로 영어 글자 자체가 아니라 안내문을 확인한다
    for (const s of ["digitizer", "Gutenberg", "RASHOMON", "AKUTAGAWA", "Japanese-capable"]) expect(all).not.toContain(s);
    expect(all).toContain("Sentimentalisme");
    expect(paragraphs[0].startsWith("或日の暮方の事である。")).toBe(true);
  });

  it("splits paragraphs at the indent and removes wrapping newlines", () => {
    expect(paragraphs).toHaveLength(34);
    for (const p of paragraphs) {
      expect(p).not.toMatch(/\n/);
      expect(p.startsWith("　")).toBe(false);
    }
    expect(paragraphs[1].startsWith("何故かと云うと")).toBe(true);
    // 1917년 판의 끝 문장 (「下人の行方は、誰も知らない。」는 나중 개정판)
    expect(paragraphs.at(-1)).toBe("下人は、既に、雨を冒して、京都の町へ強盗を働きに急いでいた。");
  });

  it("keeps mid-line ideographic spaces and reading parentheses", () => {
    const all = paragraphs.join("");
    expect(all).toContain("勿論　下人は");
    expect(all).toContain("鴉の糞（くそ）");
  });

  it("leaves Meditations unchanged when language is not given", () => {
    const m = parseGutenbergHtml(HTML, MEDITATIONS);
    expect(m.chapters.reduce((n, c) => n + c.paragraphs.length, 0)).toBe(527);
  });
});
