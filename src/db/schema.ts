// 데이터 모델 (MVP Scope 문서 기준).
// 모든 테이블에 RLS를 켜고 정책은 두지 않는다: Supabase REST API(anon 키)로는 못 읽고,
// 앱은 postgres 역할(소유자, RLS 무시)로 직접 연결한다.
// 문장마다 고정 id가 있어야 v0.2 하이라이트·v0.3 설명을 붙일 수 있다 → 한 번 나눈 문장은 다시 나누지 않는다.
import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  check,
  bigint,
  boolean,
  bigserial,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

export const books = pgTable(
  "books",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    source: text("source").notNull().default("gutenberg"),
    sourceId: text("source_id").notNull(),
    title: text("title").notNull(),
    author: text("author").notNull(),
    language: text("language").notNull().default("en"),
    /** 'prose' | 'verse'. 시는 행이 곧 문장이고 읽기 화면에서 줄을 바꾼다 (S7) */
    form: text("form").notNull().default("prose"),
    /** 서재 필터용 장르 (예: 철학, 소설, 시). 없으면 null (S8) */
    genre: text("genre"),
    importedAt: timestamp("imported_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("books_source_source_id_uq").on(t.source, t.sourceId)],
).enableRLS();

export const chapters = pgTable(
  "chapters",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    bookId: bigint("book_id", { mode: "number" })
      .notNull()
      .references(() => books.id, { onDelete: "cascade" }),
    order: integer("order").notNull(),
    title: text("title").notNull(),
    /** 초판에 인쇄된 제목이 다를 때 (시: 自畵像). 없으면 null */
    originalTitle: text("original_title"),
    /** 시 끝의 날짜 줄 (예: "(1941. 11. 20)"). 문장이 아니라 시의 정보. 없으면 null */
    date: text("date"),
  },
  (t) => [uniqueIndex("chapters_book_order_uq").on(t.bookId, t.order)],
).enableRLS();

export const sentences = pgTable(
  "sentences",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    bookId: bigint("book_id", { mode: "number" })
      .notNull()
      .references(() => books.id, { onDelete: "cascade" }),
    chapterId: bigint("chapter_id", { mode: "number" })
      .notNull()
      .references(() => chapters.id, { onDelete: "cascade" }),
    /** 책 전체에서의 문장 순서 */
    order: integer("order").notNull(),
    /** 책 전체에서의 문단 순서 */
    paragraphNo: integer("paragraph_no").notNull(),
    /** 원문의 절 번호 (예: Meditations의 "2"). 문장 text에서는 뺀다 */
    paragraphLabel: text("paragraph_label"),
    text: text("text").notNull(),
    /**
     * 시: 앞 문장이 끝난 행에서 이어 시작하는 문장 (문장 사이가 행 바꿈이 아니라 공백). 산문은 늘 false.
     * 시의 문장은 여러 행에 걸칠 수 있고, 문장 안의 행 바꿈은 text에 "\n"으로 들어 있다
     */
    continuesLine: boolean("continues_line").notNull().default(false),
  },
  (t) => [
    uniqueIndex("sentences_book_order_uq").on(t.bookId, t.order),
    index("sentences_chapter_idx").on(t.chapterId),
  ],
).enableRLS();

export const progress = pgTable("progress", {
  bookId: bigint("book_id", { mode: "number" })
    .primaryKey()
    .references(() => books.id, { onDelete: "cascade" }),
  lastSentenceId: bigint("last_sentence_id", { mode: "number" }).references(() => sentences.id, {
    onDelete: "set null",
  }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}).enableRLS();

/**
 * v0.2 하이라이트. 문장 하나에 하나, 메모는 하이라이트에 붙는다.
 * 색은 기기별 설정이라 저장하지 않는다. 계정이 생기면(v1.0) user_id를 더한다
 */
export const highlights = pgTable(
  "highlights",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    bookId: bigint("book_id", { mode: "number" })
      .notNull()
      .references(() => books.id, { onDelete: "cascade" }),
    sentenceId: bigint("sentence_id", { mode: "number" })
      .notNull()
      .references(() => sentences.id, { onDelete: "cascade" }),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("highlights_sentence_uq").on(t.sentenceId), index("highlights_book_idx").on(t.bookId)],
).enableRLS();

/** 앱 설정 (key → value). 하이라이트 색처럼 모든 기기에서 같아야 하는 것. 계정이 생기면(v1.0) user_id를 더한다 */
export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}).enableRLS();

export type Book = typeof books.$inferSelect;
export type Chapter = typeof chapters.$inferSelect;
export type Sentence = typeof sentences.$inferSelect;
export type Progress = typeof progress.$inferSelect;
export type Highlight = typeof highlights.$inferSelect;

export const explanations = pgTable("explanations", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  sentenceId: bigint("sentence_id", { mode: "number" }).notNull()
    .references(() => sentences.id, { onDelete: "cascade" }),
  locale: text("locale").notNull(),
  revision: integer("revision").notNull(),
  sourceExplanationId: bigint("source_explanation_id", { mode: "number" })
    .references((): AnyPgColumn => explanations.id, { onDelete: "cascade" }),
  promptVersion: text("prompt_version").notNull(),
  model: text("model").notNull(),
  inputHash: text("input_hash").notNull(),
  body: text("body").notNull(),
  reflection: text("reflection"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  publishedAt: timestamp("published_at", { withTimezone: true }),
}, (t) => [
  uniqueIndex("explanation_revision").on(t.sentenceId, t.locale, t.revision),
  uniqueIndex("explanation_live").on(t.sentenceId, t.locale).where(sql`${t.publishedAt} is not null`),
  check("explanation_source", sql`(${t.locale} = 'en') = (${t.sourceExplanationId} is null)`),
  check("explanation_content", sql`length(trim(${t.body})) > 0 and ${t.revision} > 0`),
]).enableRLS();
