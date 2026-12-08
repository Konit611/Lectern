import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { fetchParsedHtml, USER_AGENT } from "./api";

const dir = () => mkdtempSync(join(tmpdir(), "lectern-ws-"));
const ok = (html: string) => new Response(JSON.stringify({ parse: { text: html } }), { status: 200 });

describe("fetchParsedHtml", () => {
  it("downloads once with a plain User-Agent, then reads the saved copy", async () => {
    const calls: { url: string; ua: string | null }[] = [];
    const f = (async (u: string | URL | Request, init?: RequestInit) => {
      calls.push({ url: String(u), ua: new Headers(init?.headers).get("user-agent") });
      return ok("<p>poem</p>");
    }) as typeof fetch;
    const d = dir();
    expect(await fetchParsedHtml("A/B", { dir: d, fetchImpl: f, minIntervalMs: 0 })).toEqual({ html: "<p>poem</p>", downloaded: true });
    expect(await fetchParsedHtml("A/B", { dir: d, fetchImpl: f, minIntervalMs: 0 })).toEqual({ html: "<p>poem</p>", downloaded: false });
    expect(calls).toHaveLength(1);
    expect(calls[0].ua).toBe(USER_AGENT);
    expect(new URL(calls[0].url).searchParams.get("page")).toBe("A/B");
  });

  it("retries after 429 and succeeds", async () => {
    let n = 0;
    const f = (async () => (++n < 3 ? new Response("slow down", { status: 429 }) : ok("<p>x</p>"))) as typeof fetch;
    expect((await fetchParsedHtml("C", { dir: dir(), fetchImpl: f, minIntervalMs: 0 })).html).toBe("<p>x</p>");
    expect(n).toBe(3);
  });

  it("gives up after repeated 429s and on missing pages", async () => {
    const always429 = (async () => new Response("", { status: 429 })) as typeof fetch;
    await expect(fetchParsedHtml("D", { dir: dir(), fetchImpl: always429, minIntervalMs: 0 })).rejects.toThrow(/429/);
    const missing = (async () => new Response(JSON.stringify({ error: { info: "missingtitle" } }), { status: 200 })) as typeof fetch;
    await expect(fetchParsedHtml("E", { dir: dir(), fetchImpl: missing, minIntervalMs: 0 })).rejects.toThrow(/not found/);
  });
});
