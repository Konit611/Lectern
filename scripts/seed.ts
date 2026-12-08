// pnpm db:seed — S5 읽기 화면용 샘플 (2장, 문단 6개, 문장 20개).
// source='sample'로 넣으므로 진짜 가져오기(source='gutenberg')와 겹치지 않는다. 다시 실행하면 샘플만 새로 만든다.
import { config } from "dotenv";
config({ path: [".env.local", ".env"], quiet: true });

type SeedParagraph = { label: string | null; sentences: string[] };
type SeedChapter = { title: string; paragraphs: SeedParagraph[] };

// Meditations (George Long 번역) 1권·2권 앞부분
const SAMPLE: SeedChapter[] = [
  {
    title: "I.",
    paragraphs: [
      {
        label: null,
        sentences: ["From my grandfather Verus [I learned] good morals and the government of my temper."],
      },
      {
        label: "2",
        sentences: ["From the reputation and remembrance of my father, modesty and a manly character."],
      },
      {
        label: "3",
        sentences: [
          "From my mother, piety and beneficence, and abstinence, not only from evil deeds, but even from evil thoughts; and further, simplicity in my way of living, far removed from the habits of the rich.",
        ],
      },
      {
        label: "4",
        sentences: [
          "From my great-grandfather, not to have frequented public schools, and to have had good teachers at home, and to know that on such things a man should spend liberally.",
        ],
      },
    ],
  },
  {
    title: "II.",
    paragraphs: [
      {
        label: null,
        sentences: [
          "Begin the morning by saying to thyself, I shall meet with the busy-body, the ungrateful, arrogant, deceitful, envious, unsocial.",
          "All these things happen to them by reason of their ignorance of what is good and evil.",
          "But I who have seen the nature of the good that it is beautiful, and of the bad that it is ugly, and the nature of him who does wrong, that it is akin to me, not [only] of the same blood or seed, but that it participates in [the same] intelligence and [the same] portion of the divinity, I can neither be injured by any of them, for no one can fix on me what is ugly, nor can I be angry with my kinsman, nor hate him.",
          "For we are made for co-operation, like feet, like hands, like eyelids, like the rows of the upper and lower teeth.",
          "To act against one another then is contrary to nature; and it is acting against one another to be vexed and to turn away.",
        ],
      },
      {
        label: "2",
        sentences: [
          "Whatever this is that I am, it is a little flesh and breath, and the ruling part.",
          "Throw away thy books; no longer distract thyself: it is not allowed; but as if thou wast now dying, despise the flesh; it is blood and bones and a network, a contexture of nerves, veins, and arteries.",
          "See the breath also, what kind of a thing it is, air, and not always the same, but every moment sent out and again sucked in.",
          "The third then is the ruling part: consider thus: Thou art an old man; no longer let this be a slave, no longer be pulled by the strings like a puppet to unsocial movements, no longer be either dissatisfied with thy present lot, or shrink from the future.",
          "No.",
          "Short is life.",
          "Look at it.",
          "Is it the form of the thing?",
          "Or is it the matter?",
          "Consider both.",
          "Let it be.",
          "Do this thing.",
        ],
      },
    ],
  },
];

async function main() {
  const { getDb, closeDb } = await import("../src/db");
  const db = getDb();
  const { books, chapters, sentences } = await import("../src/db/schema");
  const { and, eq } = await import("drizzle-orm");

  await db.transaction(async (tx) => {
    await tx.delete(books).where(and(eq(books.source, "sample"), eq(books.sourceId, "seed")));

    const [book] = await tx
      .insert(books)
      .values({
        source: "sample",
        sourceId: "seed",
        title: "Thoughts of Marcus Aurelius Antoninus (sample)",
        author: "Marcus Aurelius",
        language: "en",
      })
      .returning();

    let order = 0;
    let paragraphNo = 0;
    for (const [ci, ch] of SAMPLE.entries()) {
      const [chapter] = await tx
        .insert(chapters)
        .values({ bookId: book.id, order: ci, title: ch.title })
        .returning();
      for (const p of ch.paragraphs) {
        await tx.insert(sentences).values(
          p.sentences.map((text) => ({
            bookId: book.id,
            chapterId: chapter.id,
            order: order++,
            paragraphNo,
            paragraphLabel: p.label,
            text,
          })),
        );
        paragraphNo++;
      }
    }
    console.log(`seeded book #${book.id}: ${SAMPLE.length} chapters, ${paragraphNo} paragraphs, ${order} sentences`);
  });

  await closeDb();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
