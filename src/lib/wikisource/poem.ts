// S7: 시 한 편의 렌더링된 HTML → 연(stanza)마다 행(line) 배열. 순수 함수.
import * as cheerio from "cheerio";
// cheerio가 다시 내보내지 않는 DOM 노드 타입
type Element = ReturnType<cheerio.CheerioAPI>[number];

/**
 * 1. `div.prp-pages-output` 안만 본다 (없으면 Error). `div.tiInherit`(가운데 정렬 스캔 머리글: 제목, "하늘과 바람과 별과 詩")은 무시
 * 2. 본문 덩어리를 문서 순서대로 모은다:
 *    - `div.poem` 안의 <p> (p가 없으면 div.poem 자체)
 *    - `div.poem` 바깥의 <p>, 가장 안쪽 <dd> (산문시와 날짜 줄)
 * 3. 각 덩어리는 `<br>`로 줄을 나누고 normalizeLine. 빈 줄은 연 구분
 *    - 같은 div.poem 안의 다음 <p>는 새 연
 *    - 다른 div.poem으로 넘어가는 것은 쪽이 바뀐 것뿐 → 같은 연을 잇는다
 *    - div.poem 바깥의 <p>(산문시 「흐르는 거리」)는 덩어리 하나가 한 연
 * 4. 날짜 줄(DATE_LINE에 맞는 한 줄짜리 덩어리)은 어디 있든 마지막 연 [날짜]로
 * 5. 결과: string[][] (연마다 행). 행이 하나도 없으면 Error
 */
// `(1941. 11. 20)`, 연도만 있는 `(1924)`도 (참회록: 초판의 오식 그대로, 위키문헌 주석은 1942)
export const DATE_LINE = /^\(\s*\d{4}(\s*\.[\d\s.]*)?\)$/;

/** 줄 안 공백(nbsp, 연속 공백) → 공백 하나, 앞뒤 공백 제거. 그 외 글자는 그대로 */
export function normalizeLine(s: string): string {
  return s.replace(/[\s ]+/g, " ").trim();
}

export function parsePoemHtml(html: string): string[][] {
  const $ = cheerio.load(html);
  const root = $("div.prp-pages-output").first();
  if (root.length === 0) throw new Error("no poem text (div.prp-pages-output not found)");
  // 틀(template)이 끼워 넣는 CSS와 쪽 번호는 본문이 아니다
  root.find("style, script, span.pagenum").remove();

  type Block = { el: Element; poem: Element | null };
  const blocks: Block[] = [];
  root.find("div.poem, p, dd").each((_, el) => {
    const $el = $(el);
    if ($el.closest("div.tiInherit").length) return;
    const poem = $el.closest("div.poem").get(0) ?? null;
    if ($el.is("div.poem")) {
      if ($el.children("p").length === 0) blocks.push({ el, poem: el });
      return;
    }
    if ($el.is("dd") && $el.find("dd").length) return; // 가장 안쪽 dd만
    if ($el.is("p") && $el.parent().is("dd")) return; // dd 안의 p는 dd로 처리
    blocks.push({ el, poem });
  });

  const toLines = (el: Element) =>
    ($(el).html() ?? "").split(/<br\s*\/?>/i).map((piece) => normalizeLine(cheerio.load(piece).text()));

  const lines: string[] = [];
  let date: string | null = null;
  let prevPoem: Element | null | undefined;
  for (const { el, poem } of blocks) {
    const own = toLines(el).filter((l) => l !== "");
    if (own.length === 1 && DATE_LINE.test(own[0])) {
      date ??= own[0];
      continue;
    }
    if (poem) {
      // 같은 div.poem의 다음 <p>는 새 연, 다른 div.poem은 쪽이 바뀐 것 (같은 연)
      if (prevPoem === poem) lines.push("");
    } else {
      lines.push("");
    }
    lines.push(...toLines(el));
    if (!poem) lines.push("");
    prevPoem = poem;
  }

  const stanzas: string[][] = [];
  let cur: string[] = [];
  for (const line of lines) {
    if (line === "") {
      if (cur.length) stanzas.push(cur);
      cur = [];
    } else cur.push(line);
  }
  if (cur.length) stanzas.push(cur);
  if (stanzas.length === 0) throw new Error("no poem lines found");
  if (date) stanzas.push([date]);
  return stanzas;
}

/** 시 앞의 스캔 머리글(div.tiInherit 첫 줄) = 초판에 인쇄된 제목. 예: 自畵像, (序 詩) → 序詩. 없으면 null */
export function parseOriginalTitle(html: string): string | null {
  const $ = cheerio.load(html);
  const root = $("div.prp-pages-output").first();
  root.find("style, script, span.pagenum").remove();
  const first = root.find("div.tiInherit").first();
  if (first.length === 0) return null;
  const t = normalizeLine(first.text())
    .replace(/^\((.*)\)$/, "$1")
    .replace(/(?<=\p{Script=Han}) (?=\p{Script=Han})/gu, "")
    .trim();
  return t || null;
}

/** 마지막 연이 날짜 한 줄이면 떼어 낸다 (날짜는 문장이 아니라 시의 정보) */
export function splitPoemDate(stanzas: string[][]): { stanzas: string[][]; date: string | null } {
  const last = stanzas[stanzas.length - 1];
  if (last && last.length === 1 && DATE_LINE.test(last[0])) return { stanzas: stanzas.slice(0, -1), date: last[0] };
  return { stanzas, date: null };
}

/**
 * 원문 전사의 문제를 고친다 (시집 설정의 fixes). 위키문헌은 쪽이 넘어가는 곳에서 연 구분이나
 * 단어 이어짐을 잃는데, 모양만으로는 연 구분·행 바꿈·단어 이어짐을 가릴 수 없어서 하나씩 적어 둔다.
 * - stanzaBreakBefore: 이 글로 시작하는 행에서 새 연을 시작한다
 * - joinBefore: 이 글로 시작하는 행을 앞 행에 붙인다 (공백 없이: 쪽 넘김에서 잘린 단어)
 * 고칠 행이 정확히 하나가 아니면 Error (원문이 바뀌었으면 설정을 다시 본다)
 */
export type PoemFix = { stanzaBreakBefore: string; note: string } | { joinBefore: string; note: string };

export function applyPoemFixes(stanzas: string[][], fixes: PoemFix[]): string[][] {
  const out = stanzas.map((s) => [...s]);
  for (const fix of fixes) {
    const target = "stanzaBreakBefore" in fix ? fix.stanzaBreakBefore : fix.joinBefore;
    const hits: [number, number][] = [];
    out.forEach((st, si) => st.forEach((l, li) => l.startsWith(target) && hits.push([si, li])));
    if (hits.length !== 1) throw new Error(`poem fix "${target}": expected one matching line, found ${hits.length}`);
    const [si, li] = hits[0];
    if (li === 0) throw new Error(`poem fix "${target}": the line already starts a stanza`);
    if ("stanzaBreakBefore" in fix) out.splice(si, 1, out[si].slice(0, li), out[si].slice(li));
    else out[si].splice(li - 1, 2, out[si][li - 1] + out[si][li]);
  }
  return out;
}
