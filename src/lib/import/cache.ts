// S4-2: 문단별 문장 분리 결과를 jsonl에 한 줄씩 쌓는다. 중간에 멈춰도 다시 실행하면 끝난 문단은 건너뛴다.
import { createHash } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { BoundaryChange } from "@/lib/segment";

export type CachedParagraph = {
  /** `<장 번호>:<장 안 문단 번호>` (0부터) */
  key: string;
  /** 문단 원문의 sha256 앞 16자리. 파서가 바뀌어 원문이 달라졌으면 다시 나눈다 */
  hash: string;
  sentences: string[];
  changes: BoundaryChange[];
  warnings: string[];
};

export function paragraphKey(chapterIndex: number, paragraphIndex: number): string {
  return `${chapterIndex}:${paragraphIndex}`;
}

export function textHash(text: string): string {
  return createHash("sha256").update(text).digest("hex").slice(0, 16);
}

/** `qwen3:30b` → `qwen3-30b`. 파일 이름에 쓸 수 없는 글자를 `-`로 */
export function safeModelName(model: string): string {
  return model.replace(/[^A-Za-z0-9._-]/g, '-');
}

/** `<dir>/<id>.<safeModelName(model)>.jsonl` */
export function cachePath(dir: string, id: string, model: string): string {
  return join(dir, id + '.' + safeModelName(model) + '.jsonl');
}

export class SegmentCache {
  constructor(readonly path: string) {}

  /**
   * 파일의 모든 줄을 읽어 key → 항목. 파일이 없으면 빈 Map.
   * 빈 줄은 무시. JSON이 깨진 줄(예: Ctrl+C로 마지막 줄이 잘림)은 건너뛴다. 같은 key가 여러 번이면 마지막 것.
   */
  load(): Map<string, CachedParagraph> {
    if (!existsSync(this.path)) {
      return new Map();
    }
    
    const content = readFileSync(this.path, 'utf8');
    const lines = content.split('\n');
    const map = new Map<string, CachedParagraph>();
    
    for (const line of lines) {
      if (line.trim() === '') {
        continue;
      }
      
      try {
        const e = JSON.parse(line);
        if (e && typeof e.key === 'string' && Array.isArray(e.sentences)) {
          map.set(e.key, e);
        }
      } catch {
        // Skip invalid JSON lines
      }
    }
    
    return map;
  }

  /**
   * 한 줄 추가 (JSON + "\n"). 폴더가 없으면 만든다.
   * 파일이 있는데 줄바꿈으로 끝나지 않으면(잘린 줄) 먼저 "\n"을 넣어 새 줄이 잘린 줄에 붙지 않게 한다.
   */
  append(entry: CachedParagraph): void {
    mkdirSync(dirname(this.path), { recursive: true });
    
    let prefix = '';
    if (existsSync(this.path)) {
      const cur = readFileSync(this.path, 'utf8');
      if (cur.length > 0 && !cur.endsWith('\n')) {
        prefix = '\n';
      }
    }
    
    appendFileSync(this.path, prefix + JSON.stringify(entry) + '\n');
  }
}
