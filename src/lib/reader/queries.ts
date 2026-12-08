// 읽기 화면용 조회. 책 본문(장·문장)은 가져온 뒤 바뀌지 않으므로 캐시하고, 진행 위치는 매번 읽는다.
import { cacheLife, cacheTag } from "next/cache";
import { and, asc, count, eq, max, min, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { books, chapters, progress, sentences } from "@/db/schema";

export type BookListItem = {
  id: number;
  title: string;
  author: string;
  language: string;
  form: string;
  genre: string | null;
  totalSentences: number;
  chapterCount: number;
  /** 본문 글자 수 (읽는 시간 계산용) */
  chars: number;
  /** 0~100. 읽던 문장까지의 비율 */
  percent: number;
  /** 읽던 곳이 있으면 그 장 */
  resume: { order: number; title: string } | null;
  /** 마지막으로 읽은 때 (없으면 null) */
  readAt: Date | null;
};

export async function listBooks(): Promise<BookListItem[]> {
  const db = getDb();
  const [rows, stats, resumes] = await Promise.all([
    db
      .select({
        id: books.id,
        title: books.title,
        author: books.author,
        language: books.language,
        form: books.form,
        genre: books.genre,
        lastSentenceId: progress.lastSentenceId,
        readAt: progress.updatedAt,
      })
      .from(books)
      .leftJoin(progress, eq(progress.bookId, books.id))
      .orderBy(asc(books.title)),
    db
      .select({
        bookId: sentences.bookId,
        total: count(sentences.id),
        chars: sql<number>`coalesce(sum(length(${sentences.text})), 0)::int`,
        chapters: sql<number>`count(distinct ${sentences.chapterId})::int`,
      })
      .from(sentences)
      .groupBy(sentences.bookId),
    db
      .select({ sentenceId: sentences.id, order: sentences.order, chapterOrder: chapters.order, chapterTitle: chapters.title })
      .from(progress)
      .innerJoin(sentences, eq(sentences.id, progress.lastSentenceId))
      .innerJoin(chapters, eq(chapters.id, sentences.chapterId)),
  ]);
  const statBy = new Map(stats.map((s) => [s.bookId, s]));
  const resumeBy = new Map(resumes.map((r) => [r.sentenceId, r]));
  return rows.map((r) => {
    const st = statBy.get(r.id);
    const total = st?.total ?? 0;
    const res = r.lastSentenceId != null ? resumeBy.get(r.lastSentenceId) : undefined;
    return {
      id: r.id,
      title: r.title,
      author: r.author,
      language: r.language,
      form: r.form,
      genre: r.genre,
      totalSentences: total,
      chapterCount: st?.chapters ?? 0,
      chars: st?.chars ?? 0,
      percent: res && total > 0 ? Math.min(100, Math.round(((res.order + 1) / total) * 100)) : 0,
      resume: res ? { order: res.chapterOrder, title: res.chapterTitle } : null,
      readAt: res ? r.readAt : null,
    };
  });
}

export type TocChapter = { order: number; title: string; sentences: number; firstOrder: number; chars: number };
export type BookToc = {
  id: number;
  title: string;
  author: string;
  language: string;
  /** 'prose' | 'verse' */
  form: string;
  genre: string | null;
  totalSentences: number;
  chars: number;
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
      chars: sql<number>`coalesce(sum(length(${sentences.text})), 0)::int`,
    })
    .from(chapters)
    .leftJoin(sentences, eq(sentences.chapterId, chapters.id))
    .where(eq(chapters.bookId, bookId))
    .groupBy(chapters.id)
    .orderBy(asc(chapters.order));
  const tocChapters = chs.map((c) => ({
    order: c.order,
    title: c.title,
    sentences: c.sentences,
    firstOrder: c.firstOrder ?? 0,
    chars: c.chars,
  }));
  return {
    id: book.id,
    title: book.title,
    author: book.author,
    language: book.language,
    form: book.form,
    genre: book.genre,
    totalSentences: tocChapters.reduce((n, c) => n + c.sentences, 0),
    chars: tocChapters.reduce((n, c) => n + c.chars, 0),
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
