// 시의 화면 행 계산 (읽기 화면과 목차가 함께 쓴다)

/** 시에서 이보다 긴 행은 산문시의 문단으로 본다 (「소년」, 「흐르는 거리」): 내어쓰기 없이 짜고, 목차에는 "산문시" */
export const PROSE_LINE_CHARS = 30;

export type VerseSegment<T> = { s: T; text: string; part: number; last: boolean };

/** 시의 연 → 화면의 행들. 문장 안의 "\n"에서 행을 바꾸고, continuesLine이 아닌 문장은 새 행에서 시작한다 */
export function toVerseLines<T extends { text: string; continuesLine: boolean }>(sentences: T[]): VerseSegment<T>[][] {
  const lines: VerseSegment<T>[][] = [];
  sentences.forEach((s, i) => {
    const parts = s.text.split("\n");
    parts.forEach((text, part) => {
      if (part > 0 || i === 0 || !s.continuesLine) lines.push([]);
      lines[lines.length - 1].push({ s, text, part, last: part === parts.length - 1 });
    });
  });
  return lines;
}

/** 화면 행의 글자 수 (같은 행의 문장 사이 공백 포함) */
export function lineLength(line: VerseSegment<unknown>[]): number {
  return line.reduce((n, seg, i) => n + seg.text.length + (i > 0 ? 1 : 0), 0);
}

export function isProseLine(line: VerseSegment<unknown>[]): boolean {
  return lineLength(line) > PROSE_LINE_CHARS;
}
