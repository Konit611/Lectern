// 2단계: LLM 없이 확실한 경우를 규칙으로 처리.
import { contextAt, type BoundaryChange } from "./types";

/**
 * 상호 참조(`vi. 28`, `(vii. 75)`, `Epictetus, iii. 24`) 안의 경계를 지운다.
 * cut c가 상호 참조라는 조건: c 앞 글자들의 끝 공백을 뺀 것이 로마 숫자 + `.`(ROMAN_REF_END)로 끝나고, text[c]가 숫자.
 * 소문자 로마 숫자만 (대문자 `I.`는 문장 끝일 수 있다).
 */
/**
 * 끝이 올바른 소문자 로마 숫자 + 마침표 (`vi.`, `xii.`, `(vii.`).
 * `civil.`, `ill.`처럼 i·v·x·l·c로만 된 영어 단어는 로마 숫자 형식이 아니라 걸리지 않는다.
 */
const ROMAN_REF_END = /(?:^|[^a-z])(?=[ivxlc])c{0,3}(?:xc|xl|l?x{0,3})(?:ix|iv|v?i{0,3})\.$/;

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
    if (ROMAN_REF_END.test(before) && /^\d/.test(text.slice(cut))) {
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
