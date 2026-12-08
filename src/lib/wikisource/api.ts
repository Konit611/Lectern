// S7: 위키문헌 MediaWiki API. 렌더링된 HTML(action=parse&prop=text)을 받아 data/raw/wikisource/에 저장하고,
// 저장된 것이 있으면 네트워크를 쓰지 않는다. 시 본문은 스캔 PDF 텍스트 층에서 끼워 넣어져 위키 텍스트에는 없다.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const API_URL = "https://ko.wikisource.org/w/api.php";
/** 개인 정보 없이 앱 이름만 */
export const USER_AGENT = "Lectern/0.1 (personal reading app)";
/** 요청 사이 최소 간격 */
export const MIN_INTERVAL_MS = 2000;
/** 429·503이면 기다렸다 다시 (Retry-After를 따른다) */
export const MAX_ATTEMPTS = 4;

export type FetchParseOptions = {
  dir?: string;
  fetchImpl?: typeof fetch;
  /** 테스트에서 0으로 */
  minIntervalMs?: number;
};

type Cached = { title: string; html: string; fetchedAt: string };

let lastRequestAt = 0;

export function cacheFile(dir: string, title: string): string {
  return join(dir, `${createHash("sha256").update(title).digest("hex").slice(0, 16)}.json`);
}

/** 페이지 제목 → 렌더링된 HTML. downloaded: 이번에 네트워크로 받았는지 */
export async function fetchParsedHtml(
  title: string,
  opts: FetchParseOptions = {},
): Promise<{ html: string; downloaded: boolean }> {
  const dir = opts.dir ?? "data/raw/wikisource";
  const file = cacheFile(dir, title);
  if (existsSync(file)) {
    const cached = JSON.parse(readFileSync(file, "utf8")) as Cached;
    if (cached.title !== title) throw new Error(`cache collision for ${title} (${file})`);
    return { html: cached.html, downloaded: false };
  }

  const url = new URL(API_URL);
  for (const [k, v] of Object.entries({ action: "parse", page: title, prop: "text", format: "json", formatversion: "2", redirects: "1" }))
    url.searchParams.set(k, v);
  const interval = opts.minIntervalMs ?? MIN_INTERVAL_MS;
  let res: Response | null = null;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const wait = interval - (Date.now() - lastRequestAt);
    if (wait > 0) await sleep(wait);
    lastRequestAt = Date.now();
    res = await (opts.fetchImpl ?? globalThis.fetch)(url, { headers: { "User-Agent": USER_AGENT } });
    if (res.status !== 429 && res.status !== 503) break;
    if (attempt === MAX_ATTEMPTS) break;
    // 서버가 정한 대기 시간(초), 없으면 10초·20초·30초
    const retryAfter = Number(res.headers.get("retry-after"));
    await sleep((Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : 10 * attempt) * 1000 * (interval > 0 ? 1 : 0));
  }
  if (!res || !res.ok) throw new Error(`Wikisource request failed: HTTP ${res?.status} for ${title}`);
  const data = (await res.json()) as { parse?: { text?: string }; error?: { info?: string } };
  const html = data.parse?.text;
  if (typeof html !== "string") throw new Error(`Wikisource page not found: ${title} (${data.error?.info ?? "no text"})`);

  mkdirSync(dir, { recursive: true });
  writeFileSync(file, JSON.stringify({ title, html, fetchedAt: new Date().toISOString() } satisfies Cached));
  return { html, downloaded: true };
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}
