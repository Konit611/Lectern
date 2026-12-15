import { createHash } from "node:crypto";
import { readFileSync, existsSync, mkdirSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { english, translation } from "./prompts";

export type Locale = "en" | "ko" | "ja";
export type Passage = {
  work: string; key: string; order: number; target: string; before: string; after: string;
};
export type Answer = { body: string; reflection: string | null };
export const model = "gpt-6.3-astra";
export const digest = (x: unknown) => createHash("sha256").update(JSON.stringify(x)).digest("hex");
function quoted(text: string) {
  return Array.from(text.matchAll(/“([^”]+)”|"([^"]+)"|‘([^’]+)’|「([^」]+)」/gu),
    m => m[1] ?? m[2] ?? m[3] ?? m[4]);
}
export function task(p: Passage, locale: Locale, source?: Answer) {
  const isEnglish = locale === "en";
  if (!isEnglish && !source) throw Error("영어본 검토 필요");
  const quotes = source ? [...new Set(
    [...quoted(source.body), ...quoted(source.reflection ?? "")].filter(s => p.target.includes(s))
  )] : [];
  const { work, target, before, after } = p;
  const input = isEnglish ? { work, target, before, after, locale } : { locale, ...source, quotes };
  const prompt = (isEnglish ? english : translation) + "\n\n" + JSON.stringify(input);
  const version = isEnglish ? "lectern-explanation-v2" : "lectern-translation-v2";
  const hash = digest([p, prompt, version, model]);
  return { prompt, version, hash, locale, quotes, source, p };
}
export type Task = ReturnType<typeof task>;

export function validate(t: Task, raw: unknown): Answer {
  if (!raw || typeof raw !== "object" || Object.keys(raw).sort().join() !== "body,reflection")
    throw Error("응답 키 오류");
  const { body, reflection } = raw as Answer;
  const script = { en: /[A-Za-z]/g, ko: /[가-힣]/g, ja: /[ぁ-ゖァ-ヺ]/g }[t.locale];
  for (const s of reflection === null ? [body] : [body, reflection]) {
    if (typeof s !== "string" || !s.trim() || s.length > 4000 ||
        (s.match(script)?.length ?? 0) < 3 ||
        (t.locale === "en" && /[가-힣ぁ-ゖァ-ヺ]/.test(s.replace(/[“"][^”"]+[”"]/g,""))))
      throw Error("빈 응답 또는 언어 오류");
  }
  if (t.p.target.length > 35 && body.includes(t.p.target)) throw Error("원문 전체 반복");
  if (t.source && (reflection === null) !== (t.source.reflection === null)) throw Error("질문 유무 변경");
  for (const q of t.quotes) {
    if ((t.source && quoted(t.source.body).includes(q) && !body.includes(q)) ||
        (t.source && quoted(t.source.reflection ?? "").includes(q) && !reflection?.includes(q))) throw Error("인용 누락: " + q);
  }
  return { body, reflection };
}

// Reviewed content is bound to the exact input and answer, including manual edits.
export class Queue {
  constructor(readonly dir: string) {}
  path(t: Task) { return join(this.dir, t.hash + ".json"); }
  load(t: Task) {
    const file = this.path(t);
    if (!existsSync(file)) return;
    const answer = validate(t, JSON.parse(readFileSync(file, "utf8")));
    const token = digest([t.hash, answer]);
    const approved = existsSync(join(this.dir, token + ".approved"));
    return { answer, token, approved };
  }
  approve(t: Task, token: string) {
    if (this.load(t)?.token !== token) throw Error("검토 후 내용 변경");
    writeFileSync(join(this.dir,token + ".approved"), t.hash);
  }
  async generate(t: Task, invoke: (prompt: string) => Promise<string>) {
    if (this.load(t)) return;
    mkdirSync(this.dir, { recursive: true });
    for (let attempt = 0; attempt < 2; attempt++) {
      const raw = await invoke(t.prompt); // CLI errors and quota limits stop the batch immediately
      let answer;
      try { answer = validate(t, JSON.parse(raw)); }
      catch (err) { if (attempt) throw err; continue; }
      const file = this.path(t);
      writeFileSync(file + ".tmp", JSON.stringify(answer, null, 2) + "\n");
      renameSync(file + ".tmp", file);
      return;
    }
  }
}
