// 앱 설정 저장 (모든 기기 공통). db를 인자로 받아 로컬 DB로 테스트한다
import { eq } from "drizzle-orm";
import type { Database } from "@/db";
import { settings } from "@/db/schema";
import { DEFAULT_HIGHLIGHT_COLOR, isHighlightColor, type HighlightColor } from "@/lib/design/highlight-color";

export const HIGHLIGHT_COLOR_KEY = "highlight_color";

export async function getHighlightColor(db: Database): Promise<HighlightColor> {
  const [row] = await db.select({ value: settings.value }).from(settings).where(eq(settings.key, HIGHLIGHT_COLOR_KEY));
  return isHighlightColor(row?.value) ? row.value : DEFAULT_HIGHLIGHT_COLOR;
}

/** 모르는 색이면 저장하지 않고 false */
export async function setHighlightColor(db: Database, color: string): Promise<boolean> {
  if (!isHighlightColor(color)) return false;
  const now = new Date();
  await db
    .insert(settings)
    .values({ key: HIGHLIGHT_COLOR_KEY, value: color, updatedAt: now })
    .onConflictDoUpdate({ target: settings.key, set: { value: color, updatedAt: now } });
  return true;
}
