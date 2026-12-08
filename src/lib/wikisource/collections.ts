// 위키문헌에서 가져올 시집 설정. 저작권 기준은 docs/specs/S6.md (1962년 이전 사망)
import type { Language } from "@/lib/gutenberg/books";

export type CollectionConfig = {
  /** 목록에 보일 책 제목 */
  title: string;
  author: string;
  language: Language;
  form: "prose" | "verse";
  genre?: string;
  authorDied: number;
  /** 목차의 하위 페이지 중 가져오지 않을 것 (다른 지은이의 서문·발문 등) */
  exclude: string[];
};

export const COLLECTIONS: Record<string, CollectionConfig> = {
  // 1948 정음사 초판. 서문(정지용)·발문(강처중)은 지은이가 달라 뺀다
  "하늘과 바람과 별과 시 (1948년)": {
    title: "하늘과 바람과 별과 시",
    author: "윤동주",
    language: "ko",
    form: "verse",
    genre: "시",
    authorDied: 1945,
    exclude: ["서", "발문"],
  },
};
