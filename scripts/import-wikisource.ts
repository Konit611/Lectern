// pnpm import:wikisource "하늘과 바람과 별과 시 (1948년)" [--replace] [--yes]
// 대상 DB는 DATABASE_URL (운영이면 확인을 받는다). 받은 페이지는 data/raw/wikisource/에 저장해 다시 받지 않는다.
import { config } from "dotenv";
import { appendFileSync, mkdirSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "../src/db/schema";
import { BookExistsError, RightsError } from "../src/lib/import";
import { importWikisourceCollection } from "../src/lib/import/wikisource";

config({ path: [".env.local", ".env"], quiet: true });

const USAGE = 'usage: pnpm import:wikisource "<collection page title>" [--replace] [--yes]';

async function main() {
  const argv = process.argv.slice(2);
  const collection = argv.find((a) => !a.startsWith("--"));
  const unknown = argv.filter((a) => a.startsWith("--") && a !== "--replace" && a !== "--yes");
  if (!collection || unknown.length) throw new Error(USAGE);
  const replace = argv.includes("--replace");
  const yes = argv.includes("--yes");

  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set (see .env.example)");
  const u = new URL(url);
  const host = `${u.hostname}:${u.port || "5432"}`;
  const isLocal = u.hostname === "127.0.0.1" || u.hostname === "localhost";

  if (!isLocal && !yes) {
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    const answer = await rl.question(`Import "${collection}" into the PRODUCTION database ${host}${replace ? " (REPLACING)" : ""}? Type "yes": `);
    rl.close();
    if (answer.trim() !== "yes") return console.log("cancelled");
  }

  mkdirSync("logs", { recursive: true });
  const logPath = `logs/import-wikisource-${new Date().toISOString().replace(/[:.]/g, "-")}.log`;
  const log = (line: string) => {
    console.log(line);
    appendFileSync(logPath, `[${new Date().toISOString()}] ${line}\n`);
  };
  log(`import "${collection}" → ${host}${replace ? " (replace)" : ""}; log ${logPath}`);

  const client = postgres(url, { prepare: false, max: 1, onnotice: () => {} });
  try {
    const s = await importWikisourceCollection(collection, { db: drizzle(client, { schema }), replace, log });
    log(
      [
        "SUMMARY",
        `  book       #${s.bookId} "${s.title}"${s.replaced ? " (replaced)" : ""}`,
        `  poems      ${s.chapters}`,
        `  stanzas    ${s.paragraphs}`,
        `  sentences  ${s.sentences}`,
        `  long       ${s.longSentences.length === 0 ? "none" : s.longSentences.map((l) => `${l.poem} (${l.lines} lines)`).join(", ")}`,
        `  downloaded ${s.downloaded} pages (the rest from data/raw/wikisource)`,
        `  time       ${s.seconds.toFixed(1)}s`,
      ].join("\n"),
    );
  } catch (err) {
    if (err instanceof BookExistsError || err instanceof RightsError) {
      log(`STOPPED: ${err.message}`);
      process.exitCode = err instanceof BookExistsError ? 2 : 4;
    } else {
      log(`FAILED: ${err instanceof Error ? (err.stack ?? err.message) : String(err)}`);
      process.exitCode = 1;
    }
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
