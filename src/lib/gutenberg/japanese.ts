// S6: 일본어 본문 문단 나누기. 순수 함수.
//
// 구텐베르크 일본어 HTML은 한 <p> 안에 여러 문단이 들어 있고,
// "줄바꿈 + 전각 공백(U+3000)"이 새 문단, 그 밖의 줄바꿈은 줄 맞춤용이다.
// 줄 가운데 전각 공백(`勿論　下人は`)은 원문의 띄어 쓰기라 그대로 둔다.

export const IDEOGRAPHIC_SPACE = "　";

/**
 * raw: cheerio로 꺼낸 <p>의 글자 (줄바꿈 포함).
 * 1. \r\n, \r 을 \n 으로
 * 2. "\n" 바로 뒤에 (ASCII 공백·탭을 건너뛰고) 전각 공백이 오면 거기서 문단을 나눈다
 * 3. 각 문단: 남은 줄바꿈과 그 앞뒤 ASCII 공백·탭을 지운다 (공백으로 바꾸지 않는다)
 * 4. 각 문단 앞뒤의 ASCII 공백과 전각 공백을 뺀다 (들여쓰기는 화면에서)
 * 5. 빈 문단은 버린다
 */
export function splitJapaneseParagraphs(raw: string): string[] {
  const text = raw.replace(/\r\n?/g, '\n');
  const parts = text.split(/\n[ \t]*(?=　)/);
  
  return parts
    .map(part => part.replace(/[ \t]*\n[ \t]*/g, ''))
    .map(part => part.replace(/^[ \t　]+|[ \t　]+$/g, ''))
    .filter(part => part !== '');
}
