// 대략 읽는 시간. 영어는 단어(≈ 글자 5.7개) 분당 230개, 일본어 분당 500자, 한국어 분당 600자
const CHARS_PER_MINUTE: Record<string, number> = { en: 230 * 5.7, ja: 500, ko: 600 };

export function readingMinutes(chars: number, language: string): number {
  if (chars <= 0) return 0;
  return Math.max(1, Math.round(chars / (CHARS_PER_MINUTE[language] ?? CHARS_PER_MINUTE.en)));
}

/** 75 → "1시간 15분", 40 → "40분", 120 → "2시간" */
export function formatMinutes(minutes: number): string {
  if (minutes < 60) return `${minutes}분`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h}시간` : `${h}시간 ${m}분`;
}
