import { and, eq, inArray, isNotNull } from "drizzle-orm";
import type { Database } from "../../db";
import { explanations as e } from "../../db/schema";

export async function publishedExplanations(db: Database, sentenceId: number) {
  const rows = await db.select({ locale: e.locale, body: e.body, reflection: e.reflection })
    .from(e).where(and(eq(e.sentenceId, sentenceId), isNotNull(e.publishedAt),
      inArray(e.locale, ["en", "ko", "ja"])));
  return Object.fromEntries(rows.map(({locale, body, reflection}) => [locale, {body, reflection}]));
}
