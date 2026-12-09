// v0.2 하이라이트·메모 저장과 조회 (S9). db를 인자로 받아 로컬 DB로 테스트한다.
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import type { Database } from "@/db";
import { books, chapters, highlights, sentences } from "@/db/schema";

export const NOTE_MAX = 2000;

/** 메모 정리: 앞뒤 공백 제거, 빈 메모는 null, 너무 길면 자른다 */
export function cleanNote(note: string | null | undefined): string | null {
  const t = (note ?? "").trim();
  if (!t) return null;
  return t.length > NOTE_MAX ? t.slice(0, NOTE_MAX) : t;
}

async function sentenceInBook(db: Database, bookId: number, sentenceId: number): Promise<boolean> {
  if (!Number.isSafeInteger(bookId) || !Number.isSafeInteger(sentenceId)) return false;
  const [s] = await db
    .select({ id: sentences.id })
    .from(sentences)
    .where(and(eq(sentences.id, sentenceId), eq(sentences.bookId, bookId)))
    .limit(1);
  return !!s;
}

export type SavedHighlight = { sentenceId: number; note: string | null };

/** 하이라이트를 켠다. 이미 있으면 그대로 둔다 (메모 유지). 그 책의 문장이 아니면 null */
export async function addHighlight(db: Database, bookId: number, sentenceId: number): Promise<SavedHighlight | null> {
  if (!(await sentenceInBook(db, bookId, sentenceId))) return null;
  await db.insert(highlights).values({ bookId, sentenceId }).onConflictDoNothing({ target: highlights.sentenceId });
  const [row] = await db
    .select({ sentenceId: highlights.sentenceId, note: highlights.note })
    .from(highlights)
    .where(eq(highlights.sentenceId, sentenceId));
  return row ?? null;
}

/** 하이라이트를 끈다 (메모도 함께 지워진다). 지운 개수 */
export async function removeHighlight(db: Database, bookId: number, sentenceId: number): Promise<number> {
  if (!Number.isSafeInteger(bookId) || !Number.isSafeInteger(sentenceId)) return 0;
  const rows = await db
    .delete(highlights)
    .where(and(eq(highlights.sentenceId, sentenceId), eq(highlights.bookId, bookId)))
    .returning({ id: highlights.id });
  return rows.length;
}

/** 메모 저장. 하이라이트가 없으면 만든다. 빈 메모는 메모만 지운다 (하이라이트는 남김) */
export async function saveNote(
  db: Database,
  bookId: number,
  sentenceId: number,
  note: string | null,
): Promise<SavedHighlight | null> {
  if (!(await sentenceInBook(db, bookId, sentenceId))) return null;
  const clean = cleanNote(note);
  const now = new Date();
  const [row] = await db
    .insert(highlights)
    .values({ bookId, sentenceId, note: clean, updatedAt: now })
    .onConflictDoUpdate({ target: highlights.sentenceId, set: { note: clean, updatedAt: now } })
    .returning({ sentenceId: highlights.sentenceId, note: highlights.note });
  return row ?? null;
}

/** 읽기 화면용: 문장 id 목록 중 하이라이트된 것 */
export async function highlightsForSentences(db: Database, sentenceIds: number[]): Promise<SavedHighlight[]> {
  if (sentenceIds.length === 0) return [];
  return db
    .select({ sentenceId: highlights.sentenceId, note: highlights.note })
    .from(highlights)
    .where(inArray(highlights.sentenceId, sentenceIds));
}

/** 읽기 화면용: 장 하나의 하이라이트 (본문과 함께 병렬로 부른다) */
export async function highlightsForChapter(db: Database, bookId: number, chapterOrder: number): Promise<SavedHighlight[]> {
  return db
    .select({ sentenceId: highlights.sentenceId, note: highlights.note })
    .from(highlights)
    .innerJoin(sentences, eq(sentences.id, highlights.sentenceId))
    .innerJoin(chapters, eq(chapters.id, sentences.chapterId))
    .where(and(eq(highlights.bookId, bookId), eq(chapters.order, chapterOrder)));
}

export type HighlightItem = {
  sentenceId: number;
  sentenceOrder: number;
  text: string;
  note: string | null;
  chapterOrder: number;
  chapterTitle: string;
  bookId: number;
  bookTitle: string;
  bookAuthor: string;
  language: string;
  form: string;
  createdAt: Date;
};

/** 책 하나면 문장 순서대로, 전체면 최근 순 */
export async function listHighlights(db: Database, opts: { bookId?: number } = {}): Promise<HighlightItem[]> {
  const q = db
    .select({
      sentenceId: highlights.sentenceId,
      sentenceOrder: sentences.order,
      text: sentences.text,
      note: highlights.note,
      chapterOrder: chapters.order,
      chapterTitle: chapters.title,
      bookId: books.id,
      bookTitle: books.title,
      bookAuthor: books.author,
      language: books.language,
      form: books.form,
      createdAt: highlights.createdAt,
    })
    .from(highlights)
    .innerJoin(sentences, eq(sentences.id, highlights.sentenceId))
    .innerJoin(chapters, eq(chapters.id, sentences.chapterId))
    .innerJoin(books, eq(books.id, highlights.bookId));
  if (opts.bookId != null) {
    return q.where(eq(highlights.bookId, opts.bookId)).orderBy(asc(sentences.order));
  }
  return q.orderBy(desc(highlights.createdAt), desc(highlights.id));
}

/** 책 하나의 하이라이트 개수 */
export async function countHighlights(db: Database, bookId: number): Promise<number> {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(highlights)
    .where(eq(highlights.bookId, bookId));
  return row?.n ?? 0;
}
