"use server";
// 읽기 화면에서 부르는 하이라이트·메모 저장 (S10)
import { getDb } from "@/db";
import { addHighlight, removeHighlight, saveNote, type SavedHighlight } from "./store";

export async function highlightSentence(bookId: number, sentenceId: number): Promise<SavedHighlight | null> {
  return addHighlight(getDb(), bookId, sentenceId);
}

export async function unhighlightSentence(bookId: number, sentenceId: number): Promise<boolean> {
  return (await removeHighlight(getDb(), bookId, sentenceId)) > 0;
}

export async function saveSentenceNote(bookId: number, sentenceId: number, note: string): Promise<SavedHighlight | null> {
  return saveNote(getDb(), bookId, sentenceId, note);
}
