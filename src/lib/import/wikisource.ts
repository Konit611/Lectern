// S7: 위키문헌 시집 가져오기. 시 한 편 = 장, 연 = 문단.
// 문장은 행이 아니라 문법상 문장: 여러 행에 걸치면 문장 안에 "\n"을 두고, 한 행에 여럿이면 나눈다 (segment/korean)
import { and, eq } from "drizzle-orm";
import * as schema from "@/db/schema";
import { rightsProblem } from "@/lib/gutenberg/books";
import { LONG_SENTENCE_LINES, splitKoreanVerse } from "@/lib/segment/korean";
import { fetchParsedHtml } from "@/lib/wikisource/api";
import { collectionSubpages } from "@/lib/wikisource/collection";
import { COLLECTIONS, type CollectionConfig } from "@/lib/wikisource/collections";
import { applyPoemFixes, parseOriginalTitle, parsePoemHtml, splitPoemDate } from "@/lib/wikisource/poem";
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

export type WikisourceImportSummary = SaveSummary & {
  title: string;
  downloaded: number;
  seconds: number;
  /** LONG_SENTENCE_LINES행이 넘는 문장 (마침표가 거의 없는 시). 가져온 뒤 눈으로 확인한다 */
  longSentences: { poem: string; lines: number }[];
};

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
  const longSentences: { poem: string; lines: number }[] = [];
  for (const [i, page] of pages.entries()) {
    const r = await fetchParsedHtml(page, fetchOpts);
    if (r.downloaded) downloaded++;
    const title = page.slice(collection.length + 1);
    const fixes = config.fixes?.[title] ?? [];
    const { stanzas, date } = splitPoemDate(applyPoemFixes(parsePoemHtml(r.html), fixes));
    // 초판 제목은 한자가 있을 때만 (띄어쓰기만 다른 것은 같은 제목)
    const printed = parseOriginalTitle(r.html);
    const originalTitle = printed && /\p{Script=Han}/u.test(printed) ? printed : null;
    const paragraphs = stanzas.map((lines) => {
      const ss = splitKoreanVerse(lines);
      return { label: null, sentences: ss.map((s) => s.text), continuesLine: ss.map((s) => s.continuesLine) };
    });
    chapters.push({ title, originalTitle, date, paragraphs });
    log(
      `  ${i + 1}/${pages.length} ${title}${originalTitle ? ` (${originalTitle})` : ""}: ${stanzas.length} stanzas` +
        `${date ? ` ${date}` : ""}${fixes.length ? `, ${fixes.length} fix` : ""}${r.downloaded ? " (downloaded)" : ""}`,
    );
    // 마침표가 거의 없으면 연 하나가 통째로 한 문장이 된다 → 눈으로 확인할 수 있게 알린다
    for (const text of paragraphs.flatMap((p) => p.sentences)) {
      const n = text.split("\n").length;
      if (n > LONG_SENTENCE_LINES) {
        longSentences.push({ poem: title, lines: n });
        log(`    ! long sentence (${n} lines): ${text.split("\n")[0]} …`);
      }
    }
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
  return { ...saved, title: config.title, downloaded, seconds: (Date.now() - started) / 1000, longSentences };
}
