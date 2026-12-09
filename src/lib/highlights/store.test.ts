// 로컬 Supabase DB(DATABASE_URL)가 있어야 돈다. 없으면 건너뛴다.
import { config as loadEnv } from "dotenv";
import { asc, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as schema from "@/db/schema";
import { saveBook } from "@/lib/import/save";
import {
  addHighlight,
  cleanNote,
  countHighlights,
  highlightsForChapter,
  highlightsForSentences,
  listHighlights,
  NOTE_MAX,
  removeHighlight,
  saveNote,
} from "./store";

loadEnv({ path: [".env.local", ".env"], quiet: true });
const url = process.env.DATABASE_URL;
const isLocal = !!url && /@(127\.0\.0\.1|localhost):/.test(url);
const client = isLocal ? postgres(url!, { prepare: false, max: 1, onnotice: () => {} }) : null;
const db = client ? drizzle(client, { schema }) : null;
const SOURCE = "test-highlights";

describe("cleanNote", () => {
  it("trims, turns empty into null and caps length", () => {
    expect(cleanNote("  hi  ")).toBe("hi");
    expect(cleanNote("   ")).toBeNull();
    expect(cleanNote(null)).toBeNull();
    expect(cleanNote("x".repeat(NOTE_MAX + 5))).toHaveLength(NOTE_MAX);
  });
});

describe.skipIf(!db)("highlights store (local DB)", () => {
  let bookA = 0;
  let bookB = 0;
  let a: number[] = []; // 책 A 문장 id (순서대로)
  let b: number[] = [];

  beforeAll(async () => {
    const tag = `${Date.now()}`;
    const mk = (sourceId: string) =>
      saveBook(db!, {
        source: SOURCE,
        sourceId,
        title: `Book ${sourceId}`,
        author: "A",
        language: "en",
        chapters: [
          { title: "I.", paragraphs: [{ label: null, sentences: ["a1.", "a2."] }] },
          { title: "II.", paragraphs: [{ label: null, sentences: ["b1.", "b2."] }] },
        ],
      });
    bookA = (await mk(`a${tag}`)).bookId;
    bookB = (await mk(`b${tag}`)).bookId;
    const ids = async (bookId: number) =>
      (
        await db!
          .select({ id: schema.sentences.id })
          .from(schema.sentences)
          .where(eq(schema.sentences.bookId, bookId))
          .orderBy(asc(schema.sentences.order))
      ).map((r) => r.id);
    a = await ids(bookA);
    b = await ids(bookB);
  });

  afterAll(async () => {
    if (!db || !client) return;
    await db.delete(schema.books).where(eq(schema.books.source, SOURCE));
    await client.end();
  });

  it("adds a highlight once and keeps an existing note", async () => {
    expect(await addHighlight(db!, bookA, a[0])).toEqual({ sentenceId: a[0], note: null });
    await saveNote(db!, bookA, a[0], "keep me");
    expect(await addHighlight(db!, bookA, a[0])).toEqual({ sentenceId: a[0], note: "keep me" });
    expect(await countHighlights(db!, bookA)).toBe(1);
  });

  it("refuses a sentence from another book", async () => {
    expect(await addHighlight(db!, bookA, b[0])).toBeNull();
    expect(await saveNote(db!, bookA, b[0], "x")).toBeNull();
    expect(await removeHighlight(db!, bookA, a[0] + 1e9)).toBe(0);
    expect(await countHighlights(db!, bookB)).toBe(0);
  });

  it("saveNote creates the highlight, empties the note without removing it", async () => {
    expect(await saveNote(db!, bookA, a[3], "  note  ")).toEqual({ sentenceId: a[3], note: "note" });
    expect(await saveNote(db!, bookA, a[3], "   ")).toEqual({ sentenceId: a[3], note: null });
    expect(await highlightsForSentences(db!, [a[3]])).toEqual([{ sentenceId: a[3], note: null }]);
  });

  it("removes a highlight with its note, only within the book", async () => {
    await saveNote(db!, bookA, a[1], "bye");
    expect(await removeHighlight(db!, bookB, a[1])).toBe(0);
    expect(await removeHighlight(db!, bookA, a[1])).toBe(1);
    expect(await highlightsForSentences(db!, [a[1]])).toEqual([]);
  });

  it("lists one book in sentence order with chapter info, all books newest first", async () => {
    await addHighlight(db!, bookB, b[2]);
    const one = await listHighlights(db!, { bookId: bookA });
    expect(one.map((h) => [h.sentenceId, h.text, h.chapterOrder, h.chapterTitle])).toEqual([
      [a[0], "a1.", 0, "I."],
      [a[3], "b2.", 1, "II."],
    ]);
    const all = (await listHighlights(db!)).filter((h) => h.bookId === bookA || h.bookId === bookB);
    expect(all[0]).toMatchObject({ sentenceId: b[2], bookTitle: expect.stringMatching(/^Book b/) });
    expect(all.map((h) => h.sentenceId).sort()).toEqual([a[0], a[3], b[2]].sort());
  });

  it("highlightsForChapter returns only that chapter of that book", async () => {
    expect(await highlightsForChapter(db!, bookA, 1)).toEqual([{ sentenceId: a[3], note: null }]);
    expect(await highlightsForChapter(db!, bookB, 1)).toEqual([{ sentenceId: b[2], note: null }]);
    expect(await highlightsForChapter(db!, bookA, 9)).toEqual([]);
  });

  it("highlightsForSentences returns nothing for an empty list", async () => {
    expect(await highlightsForSentences(db!, [])).toEqual([]);
  });

  it("is removed when the book is deleted", async () => {
    await db!.delete(schema.books).where(eq(schema.books.id, bookB));
    expect(await highlightsForSentences(db!, b)).toEqual([]);
  });
});
