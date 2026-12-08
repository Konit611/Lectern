import { appendFileSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { cachePath, paragraphKey, safeModelName, SegmentCache, textHash, type CachedParagraph } from "./cache";

const entry = (key: string, sentences: string[]): CachedParagraph => ({
  key,
  hash: textHash(sentences.join(" ")),
  sentences,
  changes: [],
  warnings: [],
});

describe("cache helpers", () => {
  it("makes model names safe for file names", () => {
    expect(safeModelName("qwen3:30b")).toBe("qwen3-30b");
    expect(safeModelName("library")).toBe("library");
    expect(safeModelName("a/b c:d")).toBe("a-b-c-d");
  });

  it("builds the cache path", () => {
    expect(cachePath("data/segments", "15877", "qwen3:30b")).toBe(join("data/segments", "15877.qwen3-30b.jsonl"));
  });

  it("keys and hashes", () => {
    expect(paragraphKey(2, 5)).toBe("2:5");
    expect(textHash("abc")).toHaveLength(16);
    expect(textHash("abc")).toBe(textHash("abc"));
    expect(textHash("abc")).not.toBe(textHash("abd"));
  });
});

describe("SegmentCache", () => {
  const path = () => join(mkdtempSync(join(tmpdir(), "lectern-cache-")), "nested", "x.jsonl");

  it("returns an empty map when the file does not exist", () => {
    expect(new SegmentCache(path()).load().size).toBe(0);
  });

  it("appends one JSON line per entry and loads them back", () => {
    const c = new SegmentCache(path());
    c.append(entry("0:0", ["A."]));
    c.append(entry("0:1", ["B.", "C."]));
    expect(readFileSync(c.path, "utf8").split("\n").filter(Boolean)).toHaveLength(2);
    const m = c.load();
    expect([...m.keys()]).toEqual(["0:0", "0:1"]);
    expect(m.get("0:1")).toEqual(entry("0:1", ["B.", "C."]));
  });

  it("skips a truncated last line and blank lines", () => {
    const c = new SegmentCache(path());
    c.append(entry("0:0", ["A."]));
    appendFileSync(c.path, '\n{"key":"0:1","hash":"ab');
    const m = c.load();
    expect([...m.keys()]).toEqual(["0:0"]);
  });

  it("keeps the last entry when a key repeats", () => {
    const c = new SegmentCache(path());
    c.append(entry("0:0", ["old."]));
    c.append(entry("0:0", ["new."]));
    expect(c.load().get("0:0")?.sentences).toEqual(["new."]);
  });

  it("can append after a truncated line and still load the new entry", () => {
    const c = new SegmentCache(path());
    c.append(entry("0:0", ["A."]));
    appendFileSync(c.path, '{"key":"0:1","hash":"ab'); // Ctrl+C로 잘린 줄 (끝에 줄바꿈 없음)
    c.append(entry("0:1", ["B."]));
    const m = c.load();
    expect([...m.keys()]).toEqual(["0:0", "0:1"]);
    expect(m.get("0:1")?.sentences).toEqual(["B."]);
  });
});
