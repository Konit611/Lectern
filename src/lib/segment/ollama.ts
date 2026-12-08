// 4단계: 로컬 LLM(Ollama)에게 후보 위치에서 문장이 끝나는지 묻는다.
// 프롬프트는 12/8 시험(~/Konit/_lectern-raw/boundary_test.py)에서 qwen3:30b 10~11/12를 낸 것 그대로.
import { LlmUnavailableError, MARKER, type LlmChecker } from "./types";

export const PROMPT_A =
  "You judge sentence boundaries in English prose (19th-century translations of classical texts). " +
  `The marker ${MARKER} shows one candidate position. Decide whether a NEW SENTENCE begins right after the marker. ` +
  'Answer only JSON: {"split": true} or {"split": false}.';

export const PROMPT_B =
  "You judge sentence boundaries in English prose (19th-century translations of classical texts). " +
  `The marker ${MARKER} shows one candidate position, right after a punctuation mark. Reason in this order:\n` +
  "1. Is the period before the marker part of an abbreviation (titles like Mr., St.; Roman first-name initials like M., L.; " +
  "era marks like A.D., B.C.; Latin abbreviations like i.e., e.g., cf., viz.; ch., p.)?\n" +
  "2. Even if it is an abbreviation, does the sentence ALSO end there (the next words start a new independent sentence)?\n" +
  "3. Question marks, exclamation marks, and closing quotes after a full sentence usually end the sentence.\n" +
  'Answer only JSON: {"abbreviation": true|false, "split": true|false}.';

export const CONTEXT_CHARS = 200;

/** 요청 하나의 최대 대기 시간. 첫 요청은 모델을 메모리에 올리느라 1분 가까이 걸릴 수 있다 */
export const REQUEST_TIMEOUT_MS = 180_000;

export type OllamaOptions = {
  model?: string;
  baseUrl?: string;
  /** 테스트에서 바꿔 끼운다 */
  fetchImpl?: typeof fetch;
};

/**
 * 후보 위치 앞뒤 200자 + 표시를 만든다.
 * 표시는 offset 바로 앞의 공백을 건너뛴 자리(= 문장부호 바로 뒤)에 넣는다.
 * 예: text="Mr. Smith", offset=4 → "Mr.⟦|⟧ Smith"
 */
export function buildSnippet(text: string, offset: number): string {
  const q = text.slice(0, offset).replace(/\s+$/, '').length;
  const before = text.slice(Math.max(0, q - CONTEXT_CHARS), q);
  const after = text.slice(q, q + CONTEXT_CHARS);
  return before + MARKER + after;
}

export function createOllamaChecker(opts: OllamaOptions = {}): LlmChecker {
  const { model = process.env.SEGMENT_MODEL || 'qwen3:30b', baseUrl = 'http://localhost:11434', fetchImpl = globalThis.fetch } = opts;
  
  async function ask(system: string, snippet: string): Promise<boolean | null> {
    const url = baseUrl + '/api/generate';
    const body = JSON.stringify({
      model,
      system,
      prompt: 'Text: ' + snippet,
      format: 'json',
      stream: false,
      think: false,
      options: { temperature: 0, num_ctx: 4096 }
    });
    
    let res;
    try {
      res = await fetchImpl(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
        // Ollama가 멈춰 있으면 끝없이 기다리지 않는다 (모델을 처음 올리는 시간 포함)
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (err) {
      throw new LlmUnavailableError(String(err));
    }

    // 모델이 없음(잘못 쓴 이름, 아직 안 받은 모델): 후보마다 실패하지 말고 LLM 단계를 통째로 건너뛴다
    if (res.status === 404) {
      throw new LlmUnavailableError(`model not found: ${model}`);
    }

    if (!res.ok) {
      return null;
    }
    
    try {
      const data = await res.json();
      const parsed = JSON.parse(data.response);
      
      if (parsed === null || typeof parsed !== 'object' || typeof parsed.split !== 'boolean') {
        return null;
      }
      
      return parsed.split;
    } catch {
      return null;
    }
  }
  
  return {
    model,
    async judge(text, offset) {
      const snippet = buildSnippet(text, offset);
      const a = await ask(PROMPT_A, snippet);
      const b = await ask(PROMPT_B, snippet);
      
      if (a === null || b === null) {
        return { kind: 'error', message: 'invalid LLM response' };
      }
      
      if (a === b) {
        return a ? { kind: 'split' } : { kind: 'nosplit' };
      }
      
      return { kind: 'disagree' };
    }
  };
}
