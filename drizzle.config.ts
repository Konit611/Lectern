import { config } from "dotenv";
import { defineConfig } from "drizzle-kit";

// .env.local 우선, 없으면 .env. 명령줄에서 DATABASE_URL을 직접 주면 그 값이 이긴다.
config({ path: [".env.local", ".env"], quiet: true });

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  // generate는 DB가 필요 없다. migrate/studio는 DATABASE_URL이 없으면 연결 단계에서 실패한다.
  dbCredentials: { url: process.env.DATABASE_URL ?? "" },
  strict: true,
  verbose: true,
});
