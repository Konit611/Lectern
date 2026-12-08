// S3: 문단 하나 → 문장 배열. 원문은 한 글자도 바뀌지 않는다. 스펙: docs/specs/S3.md
import { findCandidates } from "./candidates";
import { japaneseCuts } from "./japanese";
import { primaryCuts } from "./primary";
import { removeCrossRefCuts } from "./rules";
import {
  contextAt,
  LlmUnavailableError,
  type BoundaryChange,
  type LlmChecker,
  type SegmentResult,
} from "./types";

export type { BoundaryChange, LlmChecker, SegmentResult } from "./types";
export { createOllamaChecker } from "./ollama";

/** cuts로 자른 조각(공백 포함). 이어 붙이면 원문과 같아야 한다 */
export function slicePieces(text: string, cuts: number[]): string[] {
  const starts = [0, ...cuts];
  return starts.map((s, i) => text.slice(s, starts[i + 1] ?? text.length));
}

export async function segmentParagraph(
  text: string,
  opts: { llm?: LlmChecker; language?: "en" | "ja" | "ko" } = {},
): Promise<SegmentResult> {
  const { llm } = opts;

  // 일본어: 규칙만 (。！？, 「」 안은 자르지 않음). LLM 없음
  if (opts.language === "ja") {
    const pieces = slicePieces(text, japaneseCuts(text));
    const sentences = pieces.map((p) => p.trim()).filter((s) => s.length > 0);
    return { sentences, changes: [], warnings: [], stats: { candidates: 0, longSentencesSkipped: 0 } };
  }
  const warnings: string[] = [];
  const changes: BoundaryChange[] = [];

  // 1. 라이브러리
  let cuts = primaryCuts(text);
  if (cuts === null) {
    warnings.push("primary split failed; paragraph kept as one sentence");
    cuts = [];
  }

  // 2. 확실한 규칙
  const rule = removeCrossRefCuts(text, cuts);
  cuts = rule.cuts;
  changes.push(...rule.changes);

  // 3. 의심 위치
  const { candidates, longSentencesSkipped } = findCandidates(text, cuts);

  // 4. LLM: 주어진 위치에 예/아니오만. 두 질문이 같을 때만 바꾼다
  if (llm) {
    for (const c of candidates) {
      let verdict;
      try {
        verdict = await llm.judge(text, c.offset);
      } catch (err) {
        if (err instanceof LlmUnavailableError) {
          warnings.push(`LLM unavailable, skipped: ${err.message}`);
          break;
        }
        throw err;
      }
      const base = { offset: c.offset, source: "llm" as const, model: llm.model, context: contextAt(text, c.offset) };
      if (c.kind === "cut" && verdict.kind === "nosplit") {
        cuts = cuts.filter((x) => x !== c.offset);
        changes.push({ ...base, action: "removed", reason: c.reason });
      } else if (c.kind === "missed" && verdict.kind === "split") {
        cuts = [...cuts, c.offset];
        changes.push({ ...base, action: "added", reason: c.reason });
      } else if (verdict.kind === "disagree") {
        changes.push({ ...base, action: "kept", reason: "llm-disagree" });
      } else if (verdict.kind === "error") {
        changes.push({ ...base, action: "kept", reason: "llm-error" });
        warnings.push(`LLM error at offset ${c.offset}: ${verdict.message}`);
      }
    }
  }

  // 5. 코드가 offset으로 자르고, 이어 붙인 결과가 원문과 같은지 확인
  cuts = [...new Set(cuts)].filter((c) => c > 0 && c < text.length).sort((a, b) => a - b);
  let pieces = slicePieces(text, cuts);
  if (pieces.join("") !== text) {
    warnings.push("rejoin check failed; using primary result");
    pieces = slicePieces(text, rule.cuts);
  }

  const sentences = pieces.map((p) => p.trim()).filter((s) => s.length > 0);
  return { sentences, changes, warnings, stats: { candidates: candidates.length, longSentencesSkipped } };
}
