// 한국어 시의 한 행 → 문장들. 산문시나 긴 행은 한 행에 문장이 여럿 있다 (예: 「자화상」, 「소년」).
// 규칙: . ? ! 다음에 공백이 오면 거기서 자른다. 말줄임(…)과 닫는 따옴표 뒤는 자르지 않는다
// (“어머니!” 하고 … 처럼 인용 뒤에 문장이 이어지는 일이 많다).
// 숫자 바로 뒤의 마침표는 자르지 않는다 (날짜 "1941. 11. 20"). 잘린 조각을 공백 하나로 이으면 원래 행이 된다.
const BOUNDARY = /(?<![0-9.…])[.?!]+(?= +\S)/g;

export function splitKoreanLine(line: string): string[] {
  const out: string[] = [];
  let start = 0;
  for (const m of line.matchAll(BOUNDARY)) {
    if (m[0].includes("..")) continue; // 마침표로 쓴 말줄임 "..."
    const end = m.index + m[0].length;
    out.push(line.slice(start, end).trim());
    start = end;
  }
  const rest = line.slice(start).trim();
  if (rest || out.length === 0) out.push(rest);
  return out;
}
