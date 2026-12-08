// importGutenbergBook: 로컬 Supabase DB가 있어야 돈다. 작은 가짜 책으로 확인
import { config } from "dotenv";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { and, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { afterAll, describe, expect, it } from "vitest";
import * as schema from "@/db/schema";
import { LlmUnavailableError, type LlmChecker } from "@/lib/segment/types";
import { SegmentCache, cachePath } from "./cache";
import { checkOllama, importGutenbergBook, LlmStoppedError, SOURCE } from "./index";

config({ path: [".env.local", ".env"], quiet: true });
const url = process.env.DATABASE_URL;
const isLocal = !!url && /@(127\.0\.0\.1|localhost):/.test(url);
const client = isLocal ? postgres(url!, { prepare: false, max: 1, onnotice: () => {} }) : null;
const db = client ? drizzle(client, { schema }) : null;
const ID = `99${Date.now() % 1e8}`;

afterAll(async () => {
  if (!db || !client) return;
  await db.delete(schema.books).where(and(eq(schema.books.source, SOURCE), eq(schema.books.sourceId, ID)));
  await client.end();
});

const HTML = `<html><body>
<header id="pg-header"><div id="pg-machine-header"><p><strong>Title</strong>: Tiny Book</p><p><strong>Author</strong>: Someone</p></div></header>
<h2>I.</h2><p>Herod died in 4 B.C. His son ruled.</p><p>2. He came from the city of many houses. and then he went back again to the hills.</p>
<h2>II.</h2><p>Plain sentence here. Another one follows.</p>
<footer id="pg-footer"><p>license</p></footer></body></html>`;

function dirs() {
  const root = mkdtempSync(join(tmpdir(), "lectern-import-"));
  writeFileSync(join(root, `${ID}.html`), HTML);
  return { rawDir: root, segmentsDir: join(root, "segments") };
}

/** n번째 judge 호출부터 Ollama가 꺼진 것처럼 */
function llmDownAfter(n: number): LlmChecker {
  let calls = 0;
  return {
    model: "fake:1",
    async judge() {
      if (++calls > n) throw new LlmUnavailableError("connection refused");
      return { kind: "nosplit" };
    },
  };
}

const testBook = { language: "en" as const, form: "prose" as const, authorDied: 1900 };

const noFetch = (async () => {
  throw new Error("network must not be used");
}) as typeof fetch;

describe.skipIf(!db)("importGutenbergBook (local DB)", () => {
  it("stops when Ollama goes away midway, keeps finished paragraphs, and resumes", async () => {
    const d = dirs();
    const first = await importGutenbergBook(ID, { db: db!, llm: llmDownAfter(1), ...d, fetchImpl: noFetch, config: testBook }).catch((e) => e);
    expect(first).toBeInstanceOf(LlmStoppedError);
    const cached = new SegmentCache(cachePath(d.segmentsDir, ID, "fake:1")).load();
    // 1문단(후보 1개)은 끝났고, 2문단 첫 질문에서 꺼짐
    expect([...cached.keys()]).toEqual(["0:0"]);
    const books = await db!.select().from(schema.books).where(and(eq(schema.books.source, SOURCE), eq(schema.books.sourceId, ID)));
    expect(books).toEqual([]);

    const done = await importGutenbergBook(ID, { db: db!, llm: llmDownAfter(1000), ...d, fetchImpl: noFetch, config: testBook });
    expect(done).toMatchObject({ chapters: 2, paragraphs: 3, title: "Tiny Book", model: "fake:1", downloaded: false });
    expect(done.segmentedNow).toBe(2);
    // nosplit → "and then" 앞 경계가 지워져 2문단은 한 문장
    expect(done.llmRemoved).toBeGreaterThanOrEqual(1);
  });

  it("refuses a second import before doing any work", async () => {
    const d = dirs();
    const err = await importGutenbergBook(ID, { db: db!, llm: null, ...d, fetchImpl: noFetch, config: testBook }).catch((e) => e);
    expect(err?.name).toBe("BookExistsError");
  });
});

describe("rights check", () => {
  it("refuses books whose author died after 1962, before any work", async () => {
    const err = await importGutenbergBook("12345", {
      db: null as never,
      llm: null,
      fetchImpl: noFetch,
      config: { language: "ja", form: "prose", authorDied: 1965 },
    }).catch((e) => e);
    expect(err?.name).toBe("RightsError");
  });

  it("refuses books with an unknown author death year", async () => {
    const err = await importGutenbergBook("12345", { db: null as never, llm: null, fetchImpl: noFetch, config: { language: "en", form: "prose" } }).catch((e) => e);
    expect(err?.name).toBe("RightsError");
  });
});

describe("checkOllama", () => {
  const tags = (names: string[]) =>
    (async () => new Response(JSON.stringify({ models: names.map((name) => ({ name })) }))) as typeof fetch;

  it("is ok when the model is pulled", async () => {
    expect(await checkOllama("qwen3:30b", { fetchImpl: tags(["qwen3:30b", "x"]) })).toEqual({ ok: true });
  });

  it("reports a missing model", async () => {
    const r = await checkOllama("qwen3:30b", { fetchImpl: tags(["qwen3:14b"]) });
    expect(r.ok).toBe(false);
  });

  it("reports an unreachable server", async () => {
    const f = (async () => {
      throw new TypeError("fetch failed");
    }) as typeof fetch;
    expect((await checkOllama("qwen3:30b", { fetchImpl: f })).ok).toBe(false);
  });
});
