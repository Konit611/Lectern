// S4-1: 원본 HTML 받기. 있으면 파일을 쓰고, 없을 때만 구텐베르크에서 한 번 받아 저장한다.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export function gutenbergHtmlUrl(id: string): string {
  return `https://www.gutenberg.org/cache/epub/${id}/pg${id}-images.html`;
}

export type LoadRawOptions = {
  /** 기본 data/raw */
  dir?: string;
  fetchImpl?: typeof fetch;
};

/**
 * `<dir>/<id>.html`을 읽는다. 없으면 gutenbergHtmlUrl(id)에서 받아 그 경로에 저장한 뒤 돌려준다.
 * id는 숫자만 허용 (경로·URL 조작 방지). 받기 실패(네트워크, 200이 아님)는 Error를 던지고 파일을 만들지 않는다.
 */
export async function loadRawHtml(
  id: string,
  opts: LoadRawOptions = {},
): Promise<{ html: string; downloaded: boolean; path: string }> {
  if (!/^\d+$/.test(id)) {
    throw new Error('invalid Gutenberg id: ' + id);
  }
  
  const dir = opts.dir ?? 'data/raw';
  const fetchImpl = opts.fetchImpl ?? globalThis.fetch;
  const path = join(dir, id + '.html');
  
  if (existsSync(path)) {
    return { html: readFileSync(path, 'utf8'), downloaded: false, path };
  }
  
  const url = gutenbergHtmlUrl(id);
  const res = await fetchImpl(url);
  if (!res.ok) {
    throw new Error('download failed: HTTP ' + res.status + ' for ' + url);
  }
  
  const html = await res.text();
  mkdirSync(dir, { recursive: true });
  writeFileSync(path, html);
  
  return { html, downloaded: true, path };
}
