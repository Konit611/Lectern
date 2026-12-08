// S4: 받기 → 파싱 → 문장 분리(이어하기) → DB 저장. CLI(scripts/import.ts)와 나중의 작업 프로그램이 같이 쓴다.
import { and, eq } from "drizzle-orm";
import * as schema from "@/db/schema";
import { bookConfig, rightsProblem, type BookConfig } from "@/lib/gutenberg/books";
import { parseGutenbergHtml } from "@/lib/gutenberg/parse";
import { segmentParagraph, type BoundaryChange, type LlmChecker } from "@/lib/segment";
import { cachePath, paragraphKey, SegmentCache, textHash, type CachedParagraph } from "./cache";
import { loadRawHtml } from "./raw";
import { BookExistsError, saveBook, type BookToSave, type Db, type SaveSummary } from "./save";

export { BookExistsError } from "./save";

export const SOURCE = "gutenberg";

export type ImportOptions = {
  db: Db;
  /** null이면 라이브러리 + 규칙만 */
  llm: LlmChecker | null;
  replace?: boolean;
  rawDir?: string;
  segmentsDir?: string;
  fetchImpl?: typeof fetch;
  log?: (line: string) => void;
  /** 기본은 books.ts의 설정 (테스트에서 바꿔 끼운다) */
  config?: BookConfig;
};

export type ImportSummary = SaveSummary & {
  title: string;
  model: string;
  downloaded: boolean;
  /** 이번 실행에서 새로 나눈 문단 수 (나머지는 캐시에서) */
  segmentedNow: number;
  llmAdded: number;
  llmRemoved: number;
  llmKept: number;
  ruleRemoved: number;
  warnings: string[];
  seconds: number;
  cacheFile: string;
};

/** 가져오기 도중 Ollama가 꺼짐. 끝난 문단은 캐시에 있으니 다시 실행하면 이어진다 */
export class LlmStoppedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LlmStoppedError";
  }
}

/** 저작권 기준(docs/specs/S6.md)을 넘는 책 */
export class RightsError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RightsError";
  }
}

export async function importGutenbergBook(id: string, opts: ImportOptions): Promise<ImportSummary> {
  const log = opts.log ?? (() => {});
  const config = opts.config ?? bookConfig(id);
  const rights = rightsProblem(config);
  if (rights) throw new RightsError(`book ${id} is not imported: ${rights}`);
  // 영어만 LLM 확인을 쓴다
  const llm = config.language === "en" ? opts.llm : null;
  const started = Date.now();
  const elapsed = () => Math.round((Date.now() - started) / 1000);

  // 0. 같은 책이 있으면 오래 걸리는 문장 분리 전에 멈춘다 (저장할 때 트랜잭션 안에서 한 번 더 확인)
  if (!opts.replace) {
    const [existing] = await opts.db
      .select({ id: schema.books.id })
      .from(schema.books)
      .where(and(eq(schema.books.source, SOURCE), eq(schema.books.sourceId, id)))
      .limit(1);
    if (existing) throw new BookExistsError(SOURCE, id, existing.id);
  }

  // 1. 받기
  const raw = await loadRawHtml(id, { dir: opts.rawDir, fetchImpl: opts.fetchImpl });
  log(raw.downloaded ? `downloaded ${raw.path}` : `using saved ${raw.path}`);

  // 2. 파싱
  const parsed = parseGutenbergHtml(raw.html, config);
  const total = parsed.chapters.reduce((n, c) => n + c.paragraphs.length, 0);
  if (total === 0) throw new Error(`no paragraphs found in book ${id} (check chapterFilter in books.ts)`);
  log(`parsed "${parsed.title}" by ${parsed.author}: ${parsed.chapters.length} chapters, ${total} paragraphs`);

  // 3. 문장 분리: 문단마다 캐시에 한 줄. 원문 hash가 같으면 다시 나누지 않는다
  const model = config.language === "en" ? (llm?.model ?? "library") : `${config.language}-rules`;
  const cache = new SegmentCache(cachePath(opts.segmentsDir ?? "data/segments", id, model));
  const done = cache.load();
  log(`segmenting with ${model}; cache ${cache.path} has ${done.size} paragraphs`);

  const results: CachedParagraph[][] = [];
  let index = 0;
  let segmentedNow = 0;
  for (const [ci, chapter] of parsed.chapters.entries()) {
    const chapterResults: CachedParagraph[] = [];
    for (const [pi, paragraph] of chapter.paragraphs.entries()) {
      const key = paragraphKey(ci, pi);
      const hash = textHash(paragraph.text);
      let entry = done.get(key);
      if (!entry || entry.hash !== hash) {
        const r = await segmentParagraph(paragraph.text, { llm: llm ?? undefined, language: config.language });
        const unavailable = r.warnings.find((w) => w.startsWith("LLM unavailable"));
        if (unavailable) {
          // 라이브러리 결과를 캐시에 남기면 다시 실행해도 이 문단은 LLM 확인 없이 지나간다 → 여기서 멈춘다
          throw new LlmStoppedError(`${unavailable} (at paragraph ${key}; ${index}/${total} done, rerun to resume)`);
        }
        entry = { key, hash, sentences: r.sentences, changes: r.changes, warnings: r.warnings };
        cache.append(entry);
        segmentedNow++;
      }
      chapterResults.push(entry);
      index++;
      if (index % 25 === 0 || index === total) log(`segmented ${index}/${total} paragraphs (${elapsed()}s)`);
    }
    results.push(chapterResults);
  }

  // 4. 저장 (한 트랜잭션)
  const book: BookToSave = {
    source: SOURCE,
    sourceId: id,
    title: config.title ?? (parsed.title || `Gutenberg #${id}`),
    author: config.author ?? (parsed.author || "Unknown"),
    language: config.language,
    form: config.form,
    genre: config.genre ?? null,
    chapters: parsed.chapters.map((c, ci) => ({
      title: c.title,
      paragraphs: c.paragraphs.map((p, pi) => ({ label: p.label, sentences: results[ci][pi].sentences })),
    })),
  };
  const saved = await saveBook(opts.db, book, { replace: opts.replace });
  log(`saved book #${saved.bookId}${saved.replaced ? " (replaced)" : ""}`);

  // 5. 요약
  const all = results.flat();
  const changes: BoundaryChange[] = all.flatMap((e) => e.changes);
  const count = (source: string, action: string) =>
    changes.filter((c) => c.source === source && c.action === action).length;
  return {
    ...saved,
    title: book.title,
    model,
    downloaded: raw.downloaded,
    segmentedNow,
    llmAdded: count("llm", "added"),
    llmRemoved: count("llm", "removed"),
    llmKept: count("llm", "kept"),
    ruleRemoved: count("rule", "removed"),
    warnings: all.flatMap((e) => e.warnings.map((w) => `${e.key}: ${w}`)),
    seconds: (Date.now() - started) / 1000,
    cacheFile: cache.path,
  };
}

/** Ollama가 켜져 있고 모델이 받아져 있는지. 가져오기 시작 전에 한 번 확인 */
export async function checkOllama(
  model: string,
  opts: { baseUrl?: string; fetchImpl?: typeof fetch } = {},
): Promise<{ ok: true } | { ok: false; reason: string }> {
  const baseUrl = opts.baseUrl ?? "http://localhost:11434";
  const fetchImpl = opts.fetchImpl ?? globalThis.fetch;
  try {
    const res = await fetchImpl(`${baseUrl}/api/tags`, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) return { ok: false, reason: `Ollama returned HTTP ${res.status}` };
    const data = (await res.json()) as { models?: { name: string }[] };
    const names = (data.models ?? []).map((m) => m.name);
    if (!names.includes(model)) return { ok: false, reason: `model ${model} is not pulled (have: ${names.join(", ")})` };
    return { ok: true };
  } catch (err) {
    return { ok: false, reason: `Ollama is not reachable at ${baseUrl} (${String(err)})` };
  }
}
