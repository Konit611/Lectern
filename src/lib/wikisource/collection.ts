// S7: 시집 목차 페이지 HTML → 하위 페이지(시) 제목 목록. 순수 함수.
import * as cheerio from "cheerio";

/**
 * html 안의 모든 <a>를 문서 순서대로 보며, title 속성이 `${collection}/`로 시작하는 것만 고른다.
 * - 같은 제목은 처음 한 번만 (머리말 앞/뒤 링크 등 중복 제거)
 * - title의 `/` 뒤 부분(하위 이름)이 exclude에 있으면 뺀다 (예: "서", "발문")
 * - 돌려주는 값은 전체 제목 (`하늘과 바람과 별과 시 (1948년)/서시`)
 */
export function collectionSubpages(html: string, collection: string, exclude: string[] = []): string[] {
  const $ = cheerio.load(html);
  const seen = new Set<string>();
  const result: string[] = [];
  
  $("a").each((_, el) => {
    const title = $(el).attr("title");
    if (!title?.startsWith(collection + "/")) return;
    
    const sub = title.slice(collection.length + 1);
    if (exclude.includes(sub)) return;
    
    if (seen.has(title)) return;
    seen.add(title);
    result.push(title);
  });
  
  return result;
}
