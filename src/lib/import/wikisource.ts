// S7: 위키문헌 시집 가져오기. 시 한 편 = 장, 연 = 문단, 행 = 문장.
// 한 행에 문장이 여럿이면(산문시 등) 마침표 규칙으로 나누고, 같은 행이라고 표시한다
import { and, eq } from "drizzle-orm";
import * as schema from "@/db/schema";
import { rightsProblem } from "@/lib/gutenberg/books";
import { splitKoreanLine } from "@/lib/segment/korean";
import { fetchParsedHtml } from "@/lib/wikisource/api";
import { collectionSubpages } from "@/lib/wikisource/collection";
import { COLLECTIONS, type CollectionConfig } from "@/lib/wikisource/collections";
import { parsePoemHtml } from "@/lib/wikisource/poem";
import { RightsError } from "./index";
import { BookExistsError, saveBook, type BookToSave, type Db, type SaveSummary } from "./save";

export const WIKISOURCE = "wikisource";

export type WikisourceImportOptions = {
  db: Db;
  replace?: boolean;
  dir?: string;
  fetchImpl?: typeof fetch;
  minIntervalMs?: number;
  log?: (line: string) => void;
  /** 기본은 collections.ts (테스트에서 바꿔 끼운다) */
  config?: CollectionConfig;
};

export type WikisourceImportSummary = SaveSummary & { title: string; downloaded: number; seconds: number };

export async function importWikisourceCollection(
  collection: string,
  opts: WikisourceImportOptions,
): Promise<WikisourceImportSummary> {
  const log = opts.log ?? (() => {});
  const started = Date.now();
  const config = opts.config ?? COLLECTIONS[collection];
  if (!config) throw new Error(`unknown collection: ${collection} (add it to src/lib/wikisource/collections.ts)`);
  const rights = rightsProblem({ language: config.language, form: config.form, authorDied: config.authorDied });
  if (rights) throw new RightsError(`${collection} is not imported: ${rights}`);

  if (!opts.replace) {
    const [existing] = await opts.db
      .select({ id: schema.books.id })
      .from(schema.books)
      .where(and(eq(schema.books.source, WIKISOURCE), eq(schema.books.sourceId, collection)))
      .limit(1);
    if (existing) throw new BookExistsError(WIKISOURCE, collection, existing.id);
  }

  const fetchOpts = { dir: opts.dir, fetchImpl: opts.fetchImpl, minIntervalMs: opts.minIntervalMs };
  let downloaded = 0;
  const index = await fetchParsedHtml(collection, fetchOpts);
  if (index.downloaded) downloaded++;
  const pages = collectionSubpages(index.html, collection, config.exclude);
  if (pages.length === 0) throw new Error(`no pages found in ${collection}`);
  log(`${collection}: ${pages.length} pages`);

  const chapters: BookToSave["chapters"] = [];
  for (const [i, page] of pages.entries()) {
    const r = await fetchParsedHtml(page, fetchOpts);
    if (r.downloaded) downloaded++;
    const stanzas = parsePoemHtml(r.html);
    chapters.push({
      title: page.slice(collection.length + 1),
      // 한 행에 문장이 여럿이면 나누고, 이어지는 문장은 같은 행에 그리도록 표시한다
      paragraphs: stanzas.map((lines) => {
        const pieces = lines.flatMap((line) => splitKoreanLine(line).map((text, i) => ({ text, continues: i > 0 })));
        return { label: null, sentences: pieces.map((p) => p.text), continuesLine: pieces.map((p) => p.continues) };
      }),
    });
    log(`  ${i + 1}/${pages.length} ${page.slice(collection.length + 1)}: ${stanzas.length} stanzas${r.downloaded ? " (downloaded)" : ""}`);
  }

  const saved = await saveBook(
    opts.db,
    {
      source: WIKISOURCE,
      sourceId: collection,
      title: config.title,
      author: config.author,
      language: config.language,
      form: config.form,
      genre: config.genre ?? null,
      chapters,
    },
    { replace: opts.replace },
  );
  return { ...saved, title: config.title, downloaded, seconds: (Date.now() - started) / 1000 };
}
