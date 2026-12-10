// 로컬 Supabase DB(DATABASE_URL)가 있어야 돈다. 없으면 건너뛴다.
import { config } from "dotenv";
import { and, asc, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { afterAll, describe, expect, it } from "vitest";
import * as schema from "@/db/schema";
import { BookExistsError, saveBook, SENTENCE_BATCH, type BookToSave } from "./save";

config({ path: [".env.local", ".env"], quiet: true });
const url = process.env.DATABASE_URL;
const isLocal = !!url && /@(127\.0\.0\.1|localhost):/.test(url);
const client = isLocal ? postgres(url!, { prepare: false, max: 1, onnotice: () => {} }) : null;
const db = client ? drizzle(client, { schema }) : null;
const SOURCE = "test-save";

afterAll(async () => {
  if (!db || !client) return;
  await db.delete(schema.books).where(eq(schema.books.source, SOURCE));
  await client.end();
});

const book = (sourceId: string, overrides: Partial<BookToSave> = {}): BookToSave => ({
  source: SOURCE,
  sourceId,
  title: "T",
  author: "A",
  language: "en",
  chapters: [
    { title: "I.", paragraphs: [{ label: null, sentences: ["a1.", "a2."] }, { label: "2", sentences: ["b1."] }] },
    { title: "II.", paragraphs: [{ label: null, sentences: ["c1.", "c2.", "c3."] }] },
  ],
  ...overrides,
});

describe.skipIf(!db)("saveBook (local DB)", () => {
  const id = () => `t${Date.now()}${Math.floor(Math.random() * 1e6)}`;

  it("saves chapters and sentences in order with global order and paragraph numbers", async () => {
    const sid = id();
    const r = await saveBook(db!, book(sid));
    expect(r).toMatchObject({ chapters: 2, paragraphs: 3, sentences: 6, replaced: false });

    const chs = await db!.select().from(schema.chapters).where(eq(schema.chapters.bookId, r.bookId)).orderBy(asc(schema.chapters.order));
    expect(chs.map((c) => [c.order, c.title])).toEqual([[0, "I."], [1, "II."]]);

    const ss = await db!.select().from(schema.sentences).where(eq(schema.sentences.bookId, r.bookId)).orderBy(asc(schema.sentences.order));
    expect(ss.map((s) => [s.order, s.paragraphNo, s.paragraphLabel, s.text])).toEqual([
      [0, 0, null, "a1."],
      [1, 0, null, "a2."],
      [2, 1, "2", "b1."],
      [3, 2, null, "c1."],
      [4, 2, null, "c2."],
      [5, 2, null, "c3."],
    ]);
    expect(ss.slice(0, 3).every((s) => s.chapterId === chs[0].id)).toBe(true);
    expect(ss.slice(3).every((s) => s.chapterId === chs[1].id)).toBe(true);
  });

  it("refuses to import the same book twice and leaves the existing data untouched", async () => {
    const sid = id();
    const first = await saveBook(db!, book(sid));
    const before = await db!.select().from(schema.sentences).where(eq(schema.sentences.bookId, first.bookId));
    const err = await saveBook(db!, book(sid, { title: "changed" })).catch((e) => e);
    expect(err).toBeInstanceOf(BookExistsError);
    expect(err.bookId).toBe(first.bookId);
    const after = await db!.select().from(schema.sentences).where(eq(schema.sentences.bookId, first.bookId));
    expect(after).toEqual(before);
    const [b] = await db!.select().from(schema.books).where(eq(schema.books.id, first.bookId));
    expect(b.title).toBe("T");
  });

  it("replaces the book (and its progress) when replace is true", async () => {
    const sid = id();
    const first = await saveBook(db!, book(sid));
    const [s0] = await db!.select().from(schema.sentences).where(eq(schema.sentences.bookId, first.bookId)).limit(1);
    await db!.insert(schema.progress).values({ bookId: first.bookId, lastSentenceId: s0.id });

    const second = await saveBook(db!, book(sid, { title: "new" }), { replace: true });
    expect(second.replaced).toBe(true);
    expect(second.bookId).not.toBe(first.bookId);
    const rows = await db!.select().from(schema.books).where(and(eq(schema.books.source, SOURCE), eq(schema.books.sourceId, sid)));
    expect(rows.map((r) => r.title)).toEqual(["new"]);
    expect(await db!.select().from(schema.progress).where(eq(schema.progress.bookId, first.bookId))).toEqual([]);
  });

  it("writes nothing when something fails midway (one transaction)", async () => {
    const sid = id();
    const bad = book(sid, {
      chapters: [{ title: "I.", paragraphs: [{ label: null, sentences: ["ok.", null as unknown as string] }] }],
    });
    await expect(saveBook(db!, bad)).rejects.toThrow();
    const rows = await db!.select().from(schema.books).where(and(eq(schema.books.source, SOURCE), eq(schema.books.sourceId, sid)));
    expect(rows).toEqual([]);
  });

  it("handles more sentences than one batch", async () => {
    const sid = id();
    const many = Array.from({ length: SENTENCE_BATCH * 2 + 7 }, (_, i) => `s${i}.`);
    const r = await saveBook(db!, book(sid, { chapters: [{ title: "I.", paragraphs: [{ label: null, sentences: many }] }] }));
    expect(r.sentences).toBe(many.length);
    const ss = await db!.select().from(schema.sentences).where(eq(schema.sentences.bookId, r.bookId)).orderBy(asc(schema.sentences.order));
    expect(ss.map((s) => s.text)).toEqual(many);
  });

  it("stores which verse sentences continue the previous line (default false)", async () => {
    const r = await saveBook(
      db!,
      book(id(), {
        form: "verse",
        chapters: [
          {
            title: "시",
            paragraphs: [
              { label: null, sentences: ["행 하나.", "같은 행.", "다음 행"], continuesLine: [false, true, false] },
              { label: null, sentences: ["표시 없음"] },
            ],
          },
        ],
      }),
    );
    const ss = await db!.select().from(schema.sentences).where(eq(schema.sentences.bookId, r.bookId)).orderBy(asc(schema.sentences.order));
    expect(ss.map((s) => s.continuesLine)).toEqual([false, true, false, false]);
  });
});
