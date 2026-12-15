import { and, eq, isNotNull, max, sql } from "drizzle-orm";
import type { Database } from "../../db";
import { books, chapters, explanations as e, sentences as s } from "../../db/schema";
import { digest, model, task, validate, type Answer, type Locale, type Passage } from "./core";

export type Selection = { source: string; book: string; chapter: number };
type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];

export async function passages(db: Database | Tx, sel: Selection, lock = false) {
  const query = db.select({
    id: s.id, order: s.order, text: s.text, paragraph: s.paragraphNo,
    title: books.title, author: books.author,
  }).from(s).innerJoin(books, eq(s.bookId, books.id)).innerJoin(chapters, eq(s.chapterId, chapters.id))
    .where(and(eq(books.source, sel.source), eq(books.sourceId, sel.book),
      eq(chapters.order, sel.chapter - 1))).orderBy(s.order);
  const rows = await (lock ? query.for("update") : query);
  return rows.map((r, i) => ({
    id: r.id,
    passage: {
      key: JSON.stringify([sel.source, sel.book, sel.chapter]),
      work: sel.source === "gutenberg" && sel.book === "15877" ? "Meditations, George Long" : r.title + " — " + r.author,
      order: r.order, target: r.text,
      before: rows[i-1]?.paragraph === r.paragraph ? rows[i-1].text : "",
      after: rows[i+1]?.paragraph === r.paragraph ? rows[i+1].text : "",
    },
  }));
}

export type Bundle = { passage: Passage; en: Answer; ko?: Answer; ja?: Answer };
export async function publish(db: Database, sel: Selection, bundles: Bundle[]) {
  return db.transaction(async tx => {
    const current = await passages(tx, sel, true);
    let inserted = 0;
    for (const b of bundles) {
      const row = current.find(r => r.passage.order === b.passage.order);
      if (!row || digest(row.passage) !== digest(b.passage)) throw Error("원문 또는 문맥 변경");
      const sentence = eq(e.sentenceId, row.id);
      const live = and(sentence, isNotNull(e.publishedAt));
      let parent: number | null = null;
      for (const locale of ["en","ko","ja"] as const) {
        const answer = b[locale];
        if (!answer) continue;
        const t = task(row.passage, locale, locale === "en" ? undefined : b.en);
        validate(t, answer);
        const lang = eq(e.locale, locale);
        const [old] = await tx.select().from(e).where(and(live, lang));
        if (old && old.inputHash === t.hash && old.sourceExplanationId === parent &&
            old.body === answer.body && old.reflection === answer.reflection) {
          if (locale === "en") parent = old.id;
          continue;
        }
        // Invalidate all translations atomically whenever the English revision changes.
        await tx.update(e).set({ publishedAt: null }).where(locale === "en" ? live : and(live, lang));
        const [last] = await tx.select({ n: max(e.revision) }).from(e).where(and(sentence, lang));
        const [created]: { id: number }[] = await tx.insert(e).values({
          sentenceId: row.id, locale, revision: (last.n ?? 0) + 1, sourceExplanationId: parent,
          promptVersion: t.version, inputHash: t.hash, model, ...answer, publishedAt: sql`now()`,
        }).returning({ id: e.id });
        if (locale === "en") parent = created.id;
        inserted++;
      }
    }
    return inserted;
  });
}

export async function getExplanation(db: Database, sentenceId: number, locale: Locale = "en") {
  const [row] = await db.select({ body: e.body, reflection: e.reflection }).from(e)
    .where(and(eq(e.sentenceId, sentenceId), eq(e.locale, locale), isNotNull(e.publishedAt)));
  return row ?? null;
}
