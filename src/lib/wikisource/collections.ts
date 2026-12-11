// 위키문헌에서 가져올 시집 설정. 저작권 기준은 docs/specs/S6.md (1962년 이전 사망)
import type { Language } from "@/lib/gutenberg/books";
import type { PoemFix } from "./poem";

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
  /** 원문 전사 교정: 시 제목 → 교정 목록 (poem.ts applyPoemFixes) */
  fixes?: Record<string, PoemFix[]>;
};

// 쪽 넘김에서 잃은 연 구분: 연 구분은 정음사 초판 스캔과 통용본으로 확인 (2026-12-11)
const PAGE_STANZA = "쪽 넘김에서 연 구분이 빠짐";
const PAGE_WORD = "쪽 넘김에서 단어가 잘림";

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
    fixes: {
      십자가: [{ stanzaBreakBefore: "목아지를 드리우고", note: PAGE_STANZA }],
      간: [{ stanzaBreakBefore: "푸로메디어쓰 불상한", note: PAGE_STANZA }],
      참회록: [{ stanzaBreakBefore: "밤이면 밤마다", note: PAGE_STANZA }],
      길: [{ stanzaBreakBefore: "돌담을 더듬어", note: PAGE_STANZA }],
      "바람이 불어": [{ stanzaBreakBefore: "강물이 자꼬 흐르는데", note: PAGE_STANZA }],
      "또 다른 고향": [{ stanzaBreakBefore: "어둠을 짖는 개는", note: PAGE_STANZA }],
      병원: [{ joinBefore: "히 回復되기를", note: `${PAGE_WORD}: 速 / 히 → 速히` }],
      "사랑스런 추억": [{ joinBefore: "서, 옛거리에", note: `${PAGE_WORD}: 下宿房에 / 서 → 下宿房에서` }],
    },
  },
};
