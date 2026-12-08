// S2: 구텐베르크 HTML → 본문 장·문단. 순수 함수 (네트워크·DB 없음). 스펙: docs/specs/S2.md
import * as cheerio from "cheerio";
import { splitJapaneseParagraphs } from "./japanese";

export type ParsedParagraph = {
  /** 원문의 절 번호 ("2", "IV"). 마침표는 뺀다. 없으면 null */
  label: string | null;
  text: string;
  /** Long이 넣은 원문 훼손 표시 `+`가 있었는지 (text에서는 지운다). v0.1은 DB에 저장하지 않는다 */
  hasCorruptionMark: boolean;
};

export type ParsedChapter = { title: string; paragraphs: ParsedParagraph[] };

export type ParsedBook = { title: string; author: string; chapters: ParsedChapter[] };

export type ParseOptions = {
  chapterFilter?: (title: string) => boolean;
  /** 'ja'면 한 <p> 안을 전각 공백 들여쓰기로 문단을 나누고 줄바꿈은 지운다 (S6). 기본 'en' */
  language?: "en" | "ja" | "ko";
  /** 이 글자와 같은 문단(<p>)까지는 본문이 아니다 (안내문·제목·저자 줄 건너뛰기) */
  startAfter?: string;
  /** 장 제목(h2)이 없는 책: 본문 전체를 이 제목의 장 하나로 */
  singleChapter?: string;
};

/** 줄바꿈·연속 공백 → 공백 하나, 앞뒤 공백 제거. 그 외 글자는 바꾸지 않는다 */
export function normalizeWhitespace(s: string): string {
  return s.replace(/\s+/g, " ").trim();
}

/** 문단 앞의 절 번호를 떼어 낸다. `2. From …` → { label: "2", text: "From …" } */
export function splitLabel(text: string): { label: string | null; text: string } {
  const match = /^(\d+|[IVXLC]+)\.\s+/.exec(text);
  if (match) {
    return { label: match[1], text: text.slice(match[0].length) };
  }
  return { label: null, text };
}

/** `+` 훼손 표시를 지운다. 지운 뒤 공백 정리는 normalizeWhitespace가 한다 */
export function stripCorruptionMarks(text: string): { text: string; hadMark: boolean } {
  const hadMark = text.includes("+");
  return { text: text.replaceAll("+", ""), hadMark };
}

export function parseGutenbergHtml(html: string, opts: ParseOptions = {}): ParsedBook {
  const $ = cheerio.load(html);
  
  // Title/author
  let title = "";
  let author = "";
  const header = $("#pg-machine-header p");
  if (header.length > 0) {
    for (const el of header.toArray()) {
      const text = normalizeWhitespace($(el).text());
      if (text.startsWith("Title:")) {
        title = text.slice(6).trim();
      } else if (text.startsWith("Author:")) {
        author = text.slice(7).trim();
      }
    }
  }
  
  // Boilerplate removal
  const hasHeader = $("#pg-header").length > 0;
  if (hasHeader) {
    $("#pg-header, #pg-footer").remove();
  }
  $("div.footnote, p.caption, a.fnanchor, a[id^='FNanchor_']").remove();
  
  // Split paragraphs that have <br><br> followed by a section label
  $("p").each((_, el) => {
    const inner = $(el).html() ?? '';
    const parts = inner.split(/<br\s*\/?>\s*<br\s*\/?>\s*(?=(?:\d+|[IVXLC]+)\.\s)/);
    
    if (parts.length > 1) {
      const newHtml = parts.map(part => '<p>' + part + '</p>').join('');
      $(el).replaceWith(newHtml);
    }
  });
  
  $("br").replaceWith(" ");
  
  // Process elements
  const chapters: ParsedChapter[] = [];
  let currentChapter: ParsedChapter | null = null;
  let inBody = hasHeader;
  let sawStart = false;
  let sawEnd = false;
  let started = !opts.startAfter;
  
  $("h2, p").each((_, el) => {
    const raw = $(el).text();
    
    if (raw.includes("*** START OF")) {
      inBody = true;
      sawStart = true;
      return;
    }
    
    if (raw.includes("*** END OF")) {
      inBody = false;
      sawEnd = true;
      return;
    }
    
    if (!inBody) return;
    
    const tag = el.tagName;
    if (!started) {
      if (tag === "p" && normalizeWhitespace(raw) === opts.startAfter) started = true;
      return;
    }
    if (opts.singleChapter && !currentChapter) {
      currentChapter = { title: opts.singleChapter, paragraphs: [] };
      chapters.push(currentChapter);
    }
    if (tag === "h2") {
      if (opts.singleChapter) return;
      currentChapter = { title: normalizeWhitespace(raw), paragraphs: [] };
      chapters.push(currentChapter);
    } else if (tag === "p" && currentChapter) {
      if (opts.language === "ja") {
        for (const text of splitJapaneseParagraphs(raw)) {
          currentChapter.paragraphs.push({ label: null, text, hasCorruptionMark: false });
        }
        return;
      }
      const { text: noMarks, hadMark } = stripCorruptionMarks(raw);
      const norm = normalizeWhitespace(noMarks);
      if (norm === "") return;
      
      const { label, text } = splitLabel(norm);
      currentChapter.paragraphs.push({ label, text, hasCorruptionMark: hadMark });
    }
  });
  
  // Check for boilerplate
  if (!hasHeader && !(sawStart && sawEnd)) {
    throw new Error("Gutenberg boilerplate not found: no #pg-header and no START/END markers");
  }
  
  // Filter chapters
  let filteredChapters = chapters.filter(ch => ch.paragraphs.length > 0);
  if (opts.chapterFilter) {
    filteredChapters = filteredChapters.filter(ch => opts.chapterFilter!(ch.title));
  }
  
  return { title, author, chapters: filteredChapters };
}
