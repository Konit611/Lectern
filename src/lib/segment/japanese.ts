// S6: 일본어 문장 분리. 규칙만 쓴다 (LLM 없음). 순수 함수.

/** 문장 끝 */
export const TERMINATORS = ["。", "！", "？", "!", "?"];
/** 여는 괄호 → 이 안에서는 자르지 않는다 */
export const OPENERS = ["「", "『", "（", "(", "【", "〔"];
export const CLOSERS = ["」", "』", "）", ")", "】", "〕"];

const isHiragana = (c: string | undefined) => c !== undefined && c >= 'ぁ' && c <= 'ゟ';

/**
 * 새 문장이 시작하는 위치(첫 문장 0은 빼고). 다른 언어와 같은 cut 형식.
 *
 * 왼쪽부터 한 글자씩:
 * - OPENERS면 depth+1, CLOSERS면 depth-1 (0 밑으로 내려가지 않는다)
 * - depth가 0일 때 TERMINATORS를 만나면: 그 뒤에 이어지는 TERMINATORS(예: `！？`)와 `…`는 함께 끝으로 묶고,
 *   경계 후보 = 그 다음 위치
 * - depth가 1에서 0으로 내려가는 CLOSERS 바로 앞 글자가 TERMINATORS면(`…た。」`), 경계 후보 = CLOSERS 다음 위치
 *   (단, 이때 CLOSERS 다음 글자가 히라가나(UTF-8 U+3041~U+309F) 또는 、或。이 아니어야 함)
 * - 경계 후보에서 공백(ASCII 공백, 전각 공백, 줄바꿈)을 건너뛴 위치가 cut. 그 위치가 글 끝이면 cut 없음
 * - 같은 cut은 한 번만, 오름차순
 */
export function japaneseCuts(text: string): number[] {
  const cuts = new Set<number>();
  let depth = 0;
  let i = 0;
  
  const isSpace = (c: string) => c === ' ' || c === '\t' || c === '\n' || c === '　';
  
  function addCut(pos: number) {
    let j = pos;
    while (j < text.length && isSpace(text[j])) j++;
    if (j < text.length) cuts.add(j);
  }
  
  while (i < text.length) {
    const ch = text[i];
    
    if (OPENERS.includes(ch)) {
      depth++;
      i++;
      continue;
    }
    
    if (CLOSERS.includes(ch)) {
      const wasOne = depth === 1;
      depth = Math.max(0, depth - 1);
      if (wasOne && i > 0 && TERMINATORS.includes(text[i - 1])) {
        // Only add cut if the character after the closer is not hiragana or 、 or 。 
        const nextChar = text[i + 1];
        if (!isHiragana(nextChar) && nextChar !== '、' && nextChar !== '。') {
          addCut(i + 1);
        }
      }
      i++;
      continue;
    }
    
    if (depth === 0 && TERMINATORS.includes(ch)) {
      let j = i + 1;
      while (j < text.length && (TERMINATORS.includes(text[j]) || text[j] === '…')) j++;
      addCut(j);
      i = j;
      continue;
    }
    
    i++;
  }
  
  return [...cuts].sort((a, b) => a - b);
}
