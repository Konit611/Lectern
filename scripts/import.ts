// pnpm import:book <구텐베르크 번호> [--replace] [--yes] [--no-llm] [--model qwen3:30b]
// (`pnpm import`는 pnpm 자체 명령이라 이름을 import:book으로 했다)
//
// 대상 DB는 DATABASE_URL. 운영 DB에 넣을 때:
//   DATABASE_URL="$(grep ^PROD_DATABASE_URL= .env.local | cut -d= -f2-)" pnpm import:book 15877
import { config } from "dotenv";
import { appendFileSync, mkdirSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "../src/db/schema";
import { bookConfig } from "../src/lib/gutenberg/books";
import { BookExistsError, checkOllama, importGutenbergBook, LlmStoppedError, RightsError } from "../src/lib/import";
import { createOllamaChecker } from "../src/lib/segment";

config({ path: [".env.local", ".env"], quiet: true });

type Args = { id: string; replace: boolean; yes: boolean; noLlm: boolean; model: string };

const USAGE = "usage: pnpm import:book <gutenberg id> [--replace] [--yes] [--no-llm] [--model qwen3:30b]";

function parseArgs(argv: string[]): Args {
  const args: Args = {
    id: "",
    replace: false,
    yes: false,
    noLlm: false,
    model: process.env.SEGMENT_MODEL || "qwen3:30b",
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--replace") args.replace = true;
    else if (a === "--yes") args.yes = true;
    else if (a === "--no-llm") args.noLlm = true;
    else if (a === "--model") args.model = argv[++i] ?? "";
    else if (!a.startsWith("--") && !args.id) args.id = a;
    else throw new Error(`unknown argument: ${a}\n${USAGE}`);
  }
  if (!/^\d+$/.test(args.id)) throw new Error(USAGE);
  if (!args.model) throw new Error(USAGE);
  return args;
}

function timestamp(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

/** 연결 문자열에서 비밀번호를 빼고 호스트만 */
function dbHost(url: string): string {
  try {
    const u = new URL(url);
    return `${u.hostname}:${u.port || "5432"}${u.pathname}`;
  } catch {
    return "(unparseable DATABASE_URL)";
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set (see .env.example)");
  const host = dbHost(url);
  const isLocal = /^(127\.0\.0\.1|localhost):/.test(host);

  mkdirSync("logs", { recursive: true });
  const logPath = `logs/import-${args.id}-${timestamp()}.log`;
  const log = (line: string) => {
    const stamped = `[${new Date().toISOString()}] ${line}`;
    console.log(stamped);
    appendFileSync(logPath, stamped + "\n");
  };

  // 운영 DB면 한 번 확인
  if (!isLocal && !args.yes) {
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    const answer = await rl.question(
      `Import book ${args.id} into the PRODUCTION database ${host}${args.replace ? " (REPLACING the existing book)" : ""}? Type "yes": `,
    );
    rl.close();
    if (answer.trim() !== "yes") {
      console.log("cancelled");
      return;
    }
  }

  log(`import ${args.id} → ${host}${args.replace ? " (replace)" : ""}; log ${logPath}`);

  // LLM: 꺼져 있으면 라이브러리 + 규칙만으로 가져오고 경고를 남긴다 (캐시 파일도 따로)
  let llm = null;
  if (bookConfig(args.id).language !== "en") {
    log(`language ${bookConfig(args.id).language}: rule-based sentence splitting (no LLM)`);
  } else if (args.noLlm) {
    log("LLM step disabled (--no-llm)");
  } else {
    const check = await checkOllama(args.model);
    if (check.ok) {
      llm = createOllamaChecker({ model: args.model });
    } else {
      log(`WARNING: ${check.reason}. Importing WITHOUT the LLM step (library + rules only).`);
    }
  }

  const client = postgres(url, { prepare: false, max: 1, onnotice: () => {} });
  const db = drizzle(client, { schema });
  try {
    const s = await importGutenbergBook(args.id, { db, llm, replace: args.replace, log });
    for (const w of s.warnings) log(`warning ${w}`);
    log(
      [
        "SUMMARY",
        `  book       #${s.bookId} "${s.title}"${s.replaced ? " (replaced)" : ""}`,
        `  chapters   ${s.chapters}`,
        `  paragraphs ${s.paragraphs} (segmented now: ${s.segmentedNow}, from cache: ${s.paragraphs - s.segmentedNow})`,
        `  sentences  ${s.sentences}`,
        `  model      ${s.model}`,
        `  rule       removed ${s.ruleRemoved}`,
        `  LLM        added ${s.llmAdded}, removed ${s.llmRemoved}, kept (disagree/error) ${s.llmKept}`,
        `  warnings   ${s.warnings.length}`,
        `  download   ${s.downloaded ? "yes (1 request)" : "no (saved file)"}`,
        `  time       ${s.seconds.toFixed(1)}s`,
      ].join("\n"),
    );
  } catch (err) {
    if (err instanceof BookExistsError) {
      log(`STOPPED: ${err.message} Nothing was changed.`);
      process.exitCode = 2;
    } else if (err instanceof RightsError) {
      log(`STOPPED: ${err.message}`);
      process.exitCode = 4;
    } else if (err instanceof LlmStoppedError) {
      log(`STOPPED: ${err.message}`);
      process.exitCode = 3;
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
