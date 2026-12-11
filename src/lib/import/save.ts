// S4-3: 한 트랜잭션으로 books → chapters → sentences 저장.
// 문장 ID는 고정이어야 한다 → 같은 책이 있으면 멈춘다. replace일 때만 지우고 새로 넣는다.
import { and, eq } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import * as schema from "@/db/schema";

export type Db = PostgresJsDatabase<typeof schema>;

export type BookToSave = {
  source: string; // 'gutenberg'
  sourceId: string;
  title: string;
  author: string;
  language: string;
  /** 'prose' | 'verse' (기본 prose) */
  form?: string;
  genre?: string | null;
  chapters: {
    title: string;
    originalTitle?: string | null;
    date?: string | null;
    paragraphs: {
      label: string | null;
      sentences: string[];
      /** 시: sentences[i]가 앞 문장이 끝난 행에서 이어 시작하면 true (없으면 모두 false) */
      continuesLine?: boolean[];
    }[];
  }[];
};

export type SaveSummary = { bookId: number; chapters: number; paragraphs: number; sentences: number; replaced: boolean };

export class BookExistsError extends Error {
  constructor(
    readonly source: string,
    readonly sourceId: string,
    readonly bookId: number,
  ) {
    super(`book ${source}:${sourceId} already exists (id ${bookId}). Use --replace to delete it and import again.`);
    this.name = "BookExistsError";
  }
}

/** 한 번에 넣는 문장 행 수 (Postgres 파라미터 개수 제한 대비) */
export const SENTENCE_BATCH = 500;

export async function saveBook(db: Db, book: BookToSave, opts: { replace?: boolean } = {}): Promise<SaveSummary> {
  return await db.transaction(async (tx) => {
    // 1. Look up an existing book
    const [existing] = await tx
      .select({ id: schema.books.id })
      .from(schema.books)
      .where(and(eq(schema.books.source, book.source), eq(schema.books.sourceId, book.sourceId)))
      .limit(1);
    
    if (existing && !opts.replace) {
      throw new BookExistsError(book.source, book.sourceId, existing.id);
    }
    
    // If replacing and existing book exists, delete it (chapters, sentences and progress are deleted by ON DELETE CASCADE)
    if (existing && opts.replace) {
      await tx.delete(schema.books).where(eq(schema.books.id, existing.id));
    }
    
    // 2. Insert the book
    const [row] = await tx
      .insert(schema.books)
      .values({ 
        source: book.source,
        sourceId: book.sourceId,
        title: book.title,
        author: book.author,
        language: book.language,
        form: book.form ?? "prose",
        genre: book.genre ?? null,
      })
      .returning({ id: schema.books.id });
    
    // 3. Process chapters and sentences
    let order = 0;
    let paragraphNo = 0;
    const allRows: Omit<typeof schema.sentences.$inferInsert, "id">[] = [];
    
    for (const [ci, chapter] of book.chapters.entries()) {
      // Insert chapter
      const [chapterRow] = await tx
        .insert(schema.chapters)
        .values({ 
          bookId: row.id,
          order: ci,
          title: chapter.title,
          originalTitle: chapter.originalTitle ?? null,
          date: chapter.date ?? null,
        })
        .returning({ id: schema.chapters.id });
      
      // Process paragraphs in this chapter
      for (const p of chapter.paragraphs) {
        for (const [si, text] of p.sentences.entries()) {
          allRows.push({
            continuesLine: p.continuesLine?.[si] ?? false,
            bookId: row.id,
            chapterId: chapterRow.id,
            order: order++,
            paragraphNo,
            paragraphLabel: p.label,
            text,
          });
        }
        paragraphNo++;
      }
    }
    
    // 4. Insert all sentences in batches
    for (let i = 0; i < allRows.length; i += SENTENCE_BATCH) {
      const batch = allRows.slice(i, i + SENTENCE_BATCH);
      if (batch.length > 0) {
        await tx.insert(schema.sentences).values(batch);
      }
    }
    
    // 5. Return summary
    return {
      bookId: row.id,
      chapters: book.chapters.length,
      paragraphs: paragraphNo,
      sentences: allRows.length,
      replaced: !!existing,
    };
  });
}
