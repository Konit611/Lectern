// 1차 분리: wink-nlp. 결과가 항상 같고 빠르다.
import winkNLP from "wink-nlp";
import model from "wink-eng-lite-web-model";

const nlp = winkNLP(model);

/**
 * wink-nlp로 나눈 문장의 시작 위치(첫 문장 제외).
 * wink가 돌려준 문장 문자열을 원문에서 앞에서부터 차례로 찾아 offset을 얻는다.
 * 하나라도 못 찾으면 null (호출한 쪽에서 문단 전체를 한 문장으로 두고 경고).
 */
export function primaryCuts(text: string): number[] | null {
  const sentences = nlp.readDoc(text).sentences().out() as string[];
  const cuts: number[] = [];
  let cursor = 0;
  for (const [i, s] of sentences.entries()) {
    const at = text.indexOf(s, cursor);
    if (at < 0) return null;
    if (i > 0) cuts.push(at);
    cursor = at + s.length;
  }
  return cuts;
}
