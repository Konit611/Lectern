import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

function requireDatabaseUrl(): string {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set (see .env.example)");
  return url;
}

// 개발 중 핫 리로드마다 연결이 늘지 않게 전역에 하나만 둔다.
const globalForDb = globalThis as unknown as { pgClient?: ReturnType<typeof postgres> };

// Supabase 운영 DB는 transaction pooler(6543)로 붙으므로 prepared statement를 끈다.
const client = globalForDb.pgClient ?? postgres(requireDatabaseUrl(), { prepare: false });
if (process.env.NODE_ENV !== "production") globalForDb.pgClient = client;

export const db = drizzle(client, { schema });
export { client as pgClient };
