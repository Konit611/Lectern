import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

export type Database = ReturnType<typeof drizzle<typeof schema>>;

// 개발 중 핫 리로드마다 연결이 늘지 않게 전역에 하나만 둔다.
const globalForDb = globalThis as unknown as { pgClient?: ReturnType<typeof postgres>; db?: Database };

/**
 * 처음 쓸 때 연결한다. 모듈을 불러오기만 해서는 DATABASE_URL이 필요 없다 (빌드 때 환경 변수가 없어도 된다).
 * Supabase 운영 DB는 transaction pooler(6543)로 붙으므로 prepared statement를 끈다.
 */
export function getDb(): Database {
  if (globalForDb.db) return globalForDb.db;
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set (see .env.example)");
  const client = postgres(url, { prepare: false, max: 5, onnotice: () => {} });
  globalForDb.pgClient = client;
  globalForDb.db = drizzle(client, { schema });
  return globalForDb.db;
}

/** 스크립트가 끝날 때 연결을 닫는다 */
export async function closeDb(): Promise<void> {
  await globalForDb.pgClient?.end();
  globalForDb.pgClient = undefined;
  globalForDb.db = undefined;
}
