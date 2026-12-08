export const LANGUAGE_LABELS: Record<string, string> = { en: "English", ja: "日本語", ko: "한국어" };

/** 책 언어에 맞는 제목 글꼴 클래스 (일본어만 명조, 나머지는 고딕) */
export const titleFont = (language: string) => (language === "ja" ? "font-serif-ja" : "font-sans");
