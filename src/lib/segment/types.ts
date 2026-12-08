// S3 문장 분리 공통 타입. 스펙: docs/specs/S3.md
//
// "cut" = 새 문장이 시작하는 글자 위치(offset). 문단의 첫 문장(0)은 넣지 않는다.
// 문장 i = text.slice(cuts[i-1] ?? 0, cuts[i] ?? text.length) 의 앞뒤 공백을 뺀 것.
// 그래서 조각을 공백까지 그대로 이어 붙이면 항상 원문과 같다.

/** 경계를 바꾸거나(또는 바꾸지 않기로) 한 기록. 50문장 검사 때 같이 본다 */
export type BoundaryChange = {
  offset: number;
  /** removed: 1차 경계를 지움 / added: 새 경계 / kept: LLM 두 질문이 엇갈리거나 오류라 1차 결과 유지 */
  action: "removed" | "added" | "kept";
  source: "rule" | "llm";
  /** 예: "cross-ref", "abbrev", "lowercase-next", "unbalanced", "missed-after-abbrev", "llm-disagree", "llm-error" */
  reason: string;
  model?: string;
  /** offset 앞뒤 40자, 경계 자리에 ⟦|⟧ 표시 */
  context: string;
};

/** LLM이 볼 후보 위치 */
export type Candidate = {
  offset: number;
  /** cut: 지금 경계인데 맞는지 / missed: 경계가 아닌데 끊어야 하는지 */
  kind: "cut" | "missed";
  reason: string;
};

export type LlmVerdict =
  | { kind: "split" }
  | { kind: "nosplit" }
  | { kind: "disagree" }
  | { kind: "error"; message: string };

export interface LlmChecker {
  readonly model: string;
  /** `offset`(새 문장이 시작할 자리)에서 문장이 끝나는가. 질문 A·B를 모두 묻고 같을 때만 split/nosplit */
  judge(text: string, offset: number): Promise<LlmVerdict>;
}

/** Ollama에 연결할 수 없을 때 (꺼져 있음). 이때는 LLM 단계를 통째로 건너뛴다 */
export class LlmUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LlmUnavailableError";
  }
}

export type SegmentResult = {
  sentences: string[];
  changes: BoundaryChange[];
  warnings: string[];
  stats: { candidates: number; longSentencesSkipped: number };
};

export const MARKER = "⟦|⟧";

/** 경계 앞뒤 40자 + 표시. 기록용 */
export function contextAt(text: string, offset: number, width = 40): string {
  return (
    text.slice(Math.max(0, offset - width), offset).replace(/\s+$/, "") +
    MARKER +
    " " +
    text.slice(offset, offset + width)
  );
}
