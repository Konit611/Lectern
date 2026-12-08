// 2단계: LLM 없이 확실한 경우를 규칙으로 처리.
import { contextAt, type BoundaryChange } from "./types";

/**
 * 상호 참조(`vi. 28`, `(vii. 75)`, `Epictetus, iii. 24`) 안의 경계를 지운다.
 * cut c가 상호 참조라는 조건: c 앞 글자들의 끝 공백을 뺀 것이 /\b[ivxlc]+\.$/ 에 맞고, text[c]가 숫자.
 * 소문자 로마 숫자만 (대문자 `I.`는 문장 끝일 수 있다).
 */
export function removeCrossRefCuts(
  text: string,
  cuts: number[],
): { cuts: number[]; changes: BoundaryChange[] } {
  const newCuts: number[] = [];
  const changes: BoundaryChange[] = [];
  
  for (const cut of cuts) {
    const before = text.slice(0, cut).replace(/\s+$/, '');
    
    // Check if this cut is inside a cross-reference
    // Condition: before ends with lowercase roman numeral + dot, and text[cut] is a digit
    if (/(\b[ivxlc]+\.$)/.test(before) && /^\d/.test(text.slice(cut))) {
      // This is a cross-reference cut - remove it
      changes.push({
        offset: cut,
        action: 'removed',
        source: 'rule',
        reason: 'cross-ref',
        context: contextAt(text, cut)
      });
    } else {
      // Keep this cut
      newCuts.push(cut);
    }
  }
  
  return { cuts: newCuts, changes };
}
