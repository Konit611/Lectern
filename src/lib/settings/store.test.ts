// 로컬 Supabase DB(DATABASE_URL)가 있어야 돈다. 없으면 건너뛴다. 끝나면 원래 값으로 되돌린다
import { config as loadEnv } from "dotenv";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as schema from "@/db/schema";
import { isHighlightColor } from "@/lib/design/highlight-color";
import { getHighlightColor, HIGHLIGHT_COLOR_KEY, setHighlightColor } from "./store";

loadEnv({ path: [".env.local", ".env"], quiet: true });
const url = process.env.DATABASE_URL;
const isLocal = !!url && /@(127\.0\.0\.1|localhost):/.test(url);
const client = isLocal ? postgres(url!, { prepare: false, max: 1, onnotice: () => {} }) : null;
const db = client ? drizzle(client, { schema }) : null;

describe("isHighlightColor", () => {
  it("accepts only known keys", () => {
    expect(isHighlightColor("green")).toBe(true);
    expect(isHighlightColor("red")).toBe(false);
    expect(isHighlightColor("toString")).toBe(false);
    expect(isHighlightColor(null)).toBe(false);
  });
});

describe.skipIf(!db)("highlight colour setting (local DB)", () => {
  let original: string | undefined;
  const row = () => db!.select().from(schema.settings).where(eq(schema.settings.key, HIGHLIGHT_COLOR_KEY));
  beforeAll(async () => {
    original = (await row())[0]?.value;
    await db!.delete(schema.settings).where(eq(schema.settings.key, HIGHLIGHT_COLOR_KEY));
  });
  afterAll(async () => {
    await db!.delete(schema.settings).where(eq(schema.settings.key, HIGHLIGHT_COLOR_KEY));
    if (original) await db!.insert(schema.settings).values({ key: HIGHLIGHT_COLOR_KEY, value: original });
    await client!.end();
  });

  it("defaults to yellow, saves and overwrites, rejects unknown colours", async () => {
    expect(await getHighlightColor(db!)).toBe("yellow");
    expect(await setHighlightColor(db!, "sky")).toBe(true);
    expect(await setHighlightColor(db!, "pink")).toBe(true);
    expect(await getHighlightColor(db!)).toBe("pink");
    expect(await setHighlightColor(db!, "red")).toBe(false);
    expect(await getHighlightColor(db!)).toBe("pink");
    expect(await row()).toHaveLength(1);
  });

  it("falls back to yellow when the stored value is unknown", async () => {
    await db!.update(schema.settings).set({ value: "red" }).where(eq(schema.settings.key, HIGHLIGHT_COLOR_KEY));
    expect(await getHighlightColor(db!)).toBe("yellow");
  });
});
