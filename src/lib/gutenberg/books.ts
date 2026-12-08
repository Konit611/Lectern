// 책별 가져오기 설정. 여기 없는 책은 모든 장을 가져온다.
export type BookConfig = {
  /** 본문으로 가져올 장 제목 */
  chapterFilter?: (title: string) => boolean;
};

const ROMAN_CHAPTER = /^[IVXLC]+\.$/;

export const BOOKS: Record<string, BookConfig> = {
  // Meditations (George Long 번역): 본문 12권만. 해설·색인 제외
  "15877": { chapterFilter: (t) => ROMAN_CHAPTER.test(t) },
};

export function bookConfig(gutenbergId: string): BookConfig {
  return BOOKS[gutenbergId] ?? {};
}
