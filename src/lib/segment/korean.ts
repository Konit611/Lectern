// 한국어 시의 연(stanza) → 문장들. 시도 행이 아니라 문법상 문장으로 나눈다:
// 한 문장이 여러 행에 걸치기도 하고(「서시」), 한 행에 문장이 여럿이기도 하다(「자화상」, 산문시 「소년」).
// 규칙:
// - . ? ! (전각 。？！ 포함) 다음에 공백이나 행 바꿈이 오면 자른다. 전각 부호는 공백 없이 바로 이어져도 자른다
// - 닫는 따옴표가 붙으면(…했다.”) 그 뒤가 행 바꿈일 때만 자른다 (“어머니!” 하고 … 처럼 같은 행에서는 문장이 이어진다)
// - 숫자 뒤(날짜 "1941. 11. 20"), 말줄임(…, ...)에서는 자르지 않는다. 연을 넘어서 잇지는 않는다
// 문장 안의 행 바꿈은 "\n"으로 남기고, 문장 사이가 행 바꿈이 아니라 공백이었으면 continuesLine = true.
const BOUNDARY = /(?<![0-9.…])([.?!]+|[。？！]+)(["'”’」』]*)(?=([ \n]*)\S)/g;

/** 가져올 때 경고하는 문장 길이 (행 수). 마침표가 거의 없는 시는 연 하나가 통째로 한 문장이 된다 */
export const LONG_SENTENCE_LINES = 8;

export type VerseSentence = { text: string; continuesLine: boolean };

export function splitKoreanVerse(lines: string[]): VerseSentence[] {
  const stanza = lines.join("\n");
  const out: VerseSentence[] = [];
  let start = 0;
  let continuesLine = false;
  const push = (end: number) => {
    const text = stanza.slice(start, end).trim();
    if (text) out.push({ text, continuesLine: out.length > 0 && continuesLine });
  };
  for (const m of stanza.matchAll(BOUNDARY)) {
    const [, marks, quote, gap] = m;
    if (marks.includes("..")) continue; // 마침표로 쓴 말줄임 "..."
    const fullwidth = /[。？！]/.test(marks);
    if (!fullwidth && gap === "") continue; // 반각 부호 뒤에는 공백이 있어야 한다 (예: "3.14", "a.b")
    if (quote && !gap.includes("\n")) continue;
    const end = m.index + marks.length + quote.length;
    push(end);
    continuesLine = !gap.includes("\n");
    start = end;
  }
  push(stanza.length);
  return out;
}
