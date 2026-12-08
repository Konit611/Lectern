// 읽기 화면용 조회. 책 본문(장·문장)은 가져온 뒤 바뀌지 않으므로 캐시하고, 진행 위치는 매번 읽는다.
import { cacheLife, cacheTag } from "next/cache";
import { and, asc, count, eq, max, min, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { books, chapters, progress, sentences } from "@/db/schema";

export type BookListItem = {
  id: number;
  title: string;
  author: string;
  totalSentences: number;
  /** 0~100. 읽던 문장까지의 비율 */
  percent: number;
  /** 읽던 곳이 있으면 그 장 번호 */
  resumeChapter: number | null;
};

export async function listBooks(): Promise<BookListItem[]> {
  const db = getDb();
  const rows = await db
    .select({
      id: books.id,
      title: books.title,
      author: books.author,
      totalSentences: sql<number>`(select count(*)::int from ${sentences} where ${sentences.bookId} = ${books.id})`,
      readOrder: sql<number | null>`(select s."order" from ${sentences} s where s.id = ${progress.lastSentenceId})`,
      resumeChapter: sql<number | null>`(select c."order" from ${sentences} s join ${chapters} c on c.id = s.chapter_id where s.id = ${progress.lastSentenceId})`,
    })
    .from(books)
    .leftJoin(progress, eq(progress.bookId, books.id))
    .orderBy(asc(books.title));
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    author: r.author,
    totalSentences: r.totalSentences,
    percent: r.readOrder == null || r.totalSentences === 0 ? 0 : Math.round(((r.readOrder + 1) / r.totalSentences) * 100),
    resumeChapter: r.resumeChapter,
  }));
}

export type TocChapter = { order: number; title: string; sentences: number; firstOrder: number };
export type BookToc = {
  id: number;
  title: string;
  author: string;
  language: string;
  /** 'prose' | 'verse' */
  form: string;
  totalSentences: number;
  chapters: TocChapter[];
};

export async function getBookToc(bookId: number): Promise<BookToc | null> {
  "use cache";
  cacheLife("days");
  cacheTag(`book-${bookId}`);
  const db = getDb();
  const [book] = await db.select().from(books).where(eq(books.id, bookId)).limit(1);
  if (!book) return null;
  const chs = await db
    .select({
      order: chapters.order,
      title: chapters.title,
      sentences: count(sentences.id),
      firstOrder: min(sentences.order),
    })
    .from(chapters)
    .leftJoin(sentences, eq(sentences.chapterId, chapters.id))
    .where(eq(chapters.bookId, bookId))
    .groupBy(chapters.id)
    .orderBy(asc(chapters.order));
  const tocChapters = chs.map((c) => ({ order: c.order, title: c.title, sentences: c.sentences, firstOrder: c.firstOrder ?? 0 }));
  return {
    id: book.id,
    title: book.title,
    author: book.author,
    language: book.language,
    form: book.form,
    totalSentences: tocChapters.reduce((n, c) => n + c.sentences, 0),
    chapters: tocChapters,
  };
}

export type ReaderSentence = { id: number; order: number; text: string };
export type ReaderParagraph = { no: number; label: string | null; sentences: ReaderSentence[] };
export type ChapterContent = { order: number; title: string; paragraphs: ReaderParagraph[] };

/** 장 하나의 본문. 책 전체를 한 번에 불러오지 않는다 */
export async function getChapter(bookId: number, chapterOrder: number): Promise<ChapterContent | null> {
  "use cache";
  cacheLife("days");
  cacheTag(`book-${bookId}`);
  const db = getDb();
  const [chapter] = await db
    .select()
    .from(chapters)
    .where(and(eq(chapters.bookId, bookId), eq(chapters.order, chapterOrder)))
    .limit(1);
  if (!chapter) return null;
  const rows = await db
    .select({ id: sentences.id, order: sentences.order, no: sentences.paragraphNo, label: sentences.paragraphLabel, text: sentences.text })
    .from(sentences)
    .where(eq(sentences.chapterId, chapter.id))
    .orderBy(asc(sentences.order));
  const paragraphs: ReaderParagraph[] = [];
  for (const r of rows) {
    let p = paragraphs[paragraphs.length - 1];
    if (!p || p.no !== r.no) {
      p = { no: r.no, label: r.label, sentences: [] };
      paragraphs.push(p);
    }
    p.sentences.push({ id: r.id, order: r.order, text: r.text });
  }
  return { order: chapter.order, title: chapter.title, paragraphs };
}

export type ReadingPosition = { sentenceId: number; chapterOrder: number };

export async function getProgress(bookId: number): Promise<ReadingPosition | null> {
  const db = getDb();
  const [row] = await db
    .select({ sentenceId: sentences.id, chapterOrder: chapters.order })
    .from(progress)
    .innerJoin(sentences, eq(sentences.id, progress.lastSentenceId))
    .innerJoin(chapters, eq(chapters.id, sentences.chapterId))
    .where(eq(progress.bookId, bookId))
    .limit(1);
  return row ?? null;
}

/** 이 책의 마지막 문장 순서 (진행률 계산용) */
export async function lastSentenceOrder(bookId: number): Promise<number> {
  const db = getDb();
  const [row] = await db.select({ last: max(sentences.order) }).from(sentences).where(eq(sentences.bookId, bookId));
  return row?.last ?? 0;
}
