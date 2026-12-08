// 책별 가져오기 설정. 여기 없는 책은 영어 산문으로 모든 장을 가져온다 (저작권 정보가 없으면 가져오지 않는다).
import type { ParseOptions } from "./parse";

export type Language = "en" | "ja" | "ko";

export type BookConfig = Omit<ParseOptions, "language"> & {
  language: Language;
  form: "prose" | "verse";
  /** 서재 필터용 장르 (철학, 소설, 시 …) */
  genre?: string;
  /** 구텐베르크 머리말의 제목 대신 쓸 제목 (널리 알려진 이름) */
  title?: string;
  /** 구텐베르크 머리말의 저자 이름 대신 쓸 이름 (예: 원어 표기) */
  author?: string;
  /** 저작권 확인용 (docs/specs/S6.md "저작권 기준"). 번역서는 번역자도 */
  authorDied?: number;
  translatorDied?: number;
};

/** 한국·일본·미국 모두에서 만료됐다고 보는 마지막 사망 연도 (한국 기준이 가장 늦다) */
export const LAST_SAFE_DEATH_YEAR = 1962;

const ROMAN_CHAPTER = /^[IVXLC]+\.$/;

export const BOOKS: Record<string, BookConfig> = {
  // Meditations (George Long 번역): 본문 12권만. 해설·색인 제외
  "15877": {
    language: "en",
    form: "prose",
    genre: "철학",
    // 구텐베르크 제목은 1862년 판 제목 "Thoughts of Marcus Aurelius Antoninus"
    title: "Meditations",
    author: "Marcus Aurelius",
    chapterFilter: (t) => ROMAN_CHAPTER.test(t),
    authorDied: 180,
    translatorDied: 1879,
  },
  // 羅生門 (芥川龍之介, 1917년 판): 영어 안내문·제목·저자 줄 다음부터, 장 하나
  "1982": {
    language: "ja",
    form: "prose",
    genre: "소설",
    startAfter: "芥川龍之介",
    singleChapter: "羅生門",
    author: "芥川龍之介",
    authorDied: 1927,
  },
};

const DEFAULT: BookConfig = { language: "en", form: "prose" };

export function bookConfig(gutenbergId: string): BookConfig {
  return BOOKS[gutenbergId] ?? DEFAULT;
}

/** 가져와도 되는지. 사망 연도를 모르면 가져오지 않는다 */
export function rightsProblem(config: BookConfig): string | null {
  if (config.authorDied == null) return "author death year is unknown; add it to src/lib/gutenberg/books.ts";
  if (config.authorDied > LAST_SAFE_DEATH_YEAR) return `author died in ${config.authorDied} (after ${LAST_SAFE_DEATH_YEAR})`;
  if (config.translatorDied != null && config.translatorDied > LAST_SAFE_DEATH_YEAR)
    return `translator died in ${config.translatorDied} (after ${LAST_SAFE_DEATH_YEAR})`;
  return null;
}
