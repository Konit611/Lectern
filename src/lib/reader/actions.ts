"use server";
// 읽던 위치 저장. PC와 폰이 같은 위치를 공유하도록 서버 DB에 둔다.
import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { progress, sentences } from "@/db/schema";

export async function saveProgress(bookId: number, sentenceId: number): Promise<{ ok: boolean }> {
  if (!Number.isSafeInteger(bookId) || !Number.isSafeInteger(sentenceId)) return { ok: false };
  const db = getDb();
  // 이 책의 문장인지 확인 (다른 책 문장 id로 덮어쓰지 않게)
  const [s] = await db
    .select({ id: sentences.id })
    .from(sentences)
    .where(and(eq(sentences.id, sentenceId), eq(sentences.bookId, bookId)))
    .limit(1);
  if (!s) return { ok: false };
  await db
    .insert(progress)
    .values({ bookId, lastSentenceId: sentenceId, updatedAt: new Date() })
    .onConflictDoUpdate({ target: progress.bookId, set: { lastSentenceId: sentenceId, updatedAt: new Date() } });
  return { ok: true };
}
