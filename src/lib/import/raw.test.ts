import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { gutenbergHtmlUrl, loadRawHtml } from "./raw";

function countingFetch(body: string, status = 200) {
  const calls: string[] = [];
  const f = (async (url: string | URL | Request) => {
    calls.push(String(url));
    return new Response(body, { status });
  }) as typeof fetch;
  return { f, calls };
}

const tmp = () => mkdtempSync(join(tmpdir(), "lectern-raw-"));

describe("loadRawHtml", () => {
  it("builds the Gutenberg cache URL", () => {
    expect(gutenbergHtmlUrl("15877")).toBe("https://www.gutenberg.org/cache/epub/15877/pg15877-images.html");
  });

  it("reads the saved file without any network request", async () => {
    const dir = tmp();
    writeFileSync(join(dir, "123.html"), "<html>saved</html>");
    const { f, calls } = countingFetch("<html>net</html>");
    const r = await loadRawHtml("123", { dir, fetchImpl: f });
    expect(r).toEqual({ html: "<html>saved</html>", downloaded: false, path: join(dir, "123.html") });
    expect(calls).toEqual([]);
  });

  it("downloads once, saves, and reads from disk the second time", async () => {
    const dir = tmp();
    const { f, calls } = countingFetch("<html>net</html>");
    const first = await loadRawHtml("456", { dir, fetchImpl: f });
    expect(first.downloaded).toBe(true);
    expect(readFileSync(join(dir, "456.html"), "utf8")).toBe("<html>net</html>");
    const second = await loadRawHtml("456", { dir, fetchImpl: f });
    expect(second).toEqual({ html: "<html>net</html>", downloaded: false, path: join(dir, "456.html") });
    expect(calls).toEqual([gutenbergHtmlUrl("456")]);
  });

  it("creates the directory if it does not exist", async () => {
    const dir = join(tmp(), "nested", "raw");
    const { f } = countingFetch("<html/>");
    await loadRawHtml("7", { dir, fetchImpl: f });
    expect(existsSync(join(dir, "7.html"))).toBe(true);
  });

  it("throws on a non-200 response and does not create a file", async () => {
    const dir = tmp();
    const { f } = countingFetch("not found", 404);
    await expect(loadRawHtml("999", { dir, fetchImpl: f })).rejects.toThrow();
    expect(existsSync(join(dir, "999.html"))).toBe(false);
  });

  it("rejects ids that are not plain numbers", async () => {
    const { f, calls } = countingFetch("<html/>");
    for (const bad of ["../etc", "12a", "", "1/2"]) {
      await expect(loadRawHtml(bad, { dir: tmp(), fetchImpl: f })).rejects.toThrow();
    }
    expect(calls).toEqual([]);
  });
});
