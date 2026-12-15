import { parseArgs } from "node:util";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, mkdirSync, writeFileSync, unlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { closeDb, getDb } from "../src/db";
import { model, Queue, task, type Locale, type Passage } from "../src/lib/explanations/core";
import { passages, publish, type Bundle } from "../src/lib/explanations/store";

async function codex(prompt: string) {
  const dir = mkdtempSync(join(tmpdir(), "lectern-"));
  try {
    const r = spawnSync("codex", ["exec","--ephemeral","--skip-git-repo-check","-s","read-only",
      "-m",model,"-o","answer.json","-"], { input: prompt, cwd: dir, timeout: 180000, encoding: "utf8" });
    if (r.status !== 0) throw Error("Codex 실행 중단. CLI 상태와 사용량 확인 후 재개하세요.");
    return readFileSync(join(dir,"answer.json"), "utf8");
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

function firstBook(): Passage[] {
  type Line = {key:string; sentences:string[]};
  const lines: Line[] = readFileSync("data/segments/15877.qwen3-30b.jsonl","utf8")
    .trim().split("\n").map(line => JSON.parse(line));
  let order = 0;
  return lines.filter(l => l.key.startsWith("0:")).sort((a,b) => +a.key.slice(2) - +b.key.slice(2))
    .flatMap(l => l.sentences.map((target,i) => ({
      key: JSON.stringify(["gutenberg","15877",1]), work:"Meditations, George Long",
      order: order++, target, before: l.sentences[i-1] ?? "", after: l.sentences[i+1] ?? "",
    })));
}

async function main() {
  const { values: v, positionals } = parseArgs({ allowPositionals:true, options:{
    book:{type:"string",default:"15877"}, source:{type:"string",default:"gutenberg"},
    chapter:{type:"string",default:"1"}, limit:{type:"string",default:"3"},
    locales:{type:"string",default:"en"}, db:{type:"boolean"}, production:{type:"boolean"},
    offset:{type:"string",default:"0"}, approve:{type:"string",multiple:true},
  }});
  const action = positionals[0] ?? "plan";
  if (positionals.length>1 || !["plan","generate","review","approve","publish"].includes(action))
    throw Error("plan | generate | review | approve | publish");
  const sel = { source:v.source, book:v.book, chapter:Number(v.chapter) };
  const limit=Number(v.limit), start=Number(v.offset);
  if (![limit,start+1,sel.chapter].every(n => Number.isSafeInteger(n) && n>0)) throw Error("범위 오류");
  const locales = [...new Set(v.locales.split(","))] as Locale[];
  if (!locales.every(l => ["en","ko","ja"].includes(l))) throw Error("지원 언어 en,ko,ja");
  if (action==="approve" && !v.approve?.length) throw Error("승인 토큰 필요");
  if (!v.db && (sel.source!=="gutenberg" || sel.book!=="15877" || sel.chapter!==1 || action==="publish"))
    throw Error("대상 DB를 명시하세요 (--db)");
  if (v.db && action==="publish") {
    const host = new URL(process.env.DATABASE_URL ?? "").hostname;
    if (!["localhost","127.0.0.1","[::1]"].includes(host) && !v.production)
      throw Error("운영 DB 반영은 별도 승인 후 --production 필요");
  }
  const all = v.db ? (await passages(getDb(),sel)).map(r => r.passage) : firstBook();
  const rows=all.slice(start,start+limit);
  if (!rows.length) throw Error("대상 없음");
  const queue = new Queue("logs/explanations");
  const lock = join(queue.dir,"batch.lock");
  const write = !["plan","review"].includes(action);
  if (write) {
    mkdirSync(queue.dir,{ recursive:true });
    writeFileSync(lock,String(process.pid),{flag:"wx"});
  }
  try {
    const bundles: Bundle[] = [];
    const tokens = new Set(v.approve);
    const approvals: [ReturnType<typeof task>,string][] = [];
    let pending=0, blocked=0, approved=0;
    for (const p of rows) {
      const en=queue.load(task(p,"en"));
      const bundle: Partial<Bundle> = { passage:p };
      if (en?.approved) bundle.en=en.answer;
      for (const l of locales) {
        if (l!=="en" && !en?.approved) { blocked++; continue; }
        const t=task(p,l,l==="en" ? undefined : en?.answer);
        const item=queue.load(t);
        if (!item) {
          pending++;
          if (action==="generate") {
            console.log(p.order,l,queue.path(t));
            await queue.generate(t,codex);
          }
          continue;
        }
        if (action==="review") console.log(JSON.stringify({order:p.order,target:p.target,
          locale:l,file:queue.path(t),english:t.source,...item}));
        if (action==="approve" && tokens.delete(item.token)) approvals.push([t,item.token]);
        if (item.approved) { approved++; bundle[l]=item.answer; }
      }
      if (bundle.en && locales.every(l => bundle[l])) bundles.push(bundle as Bundle);
    }
    if (action==="approve" && (tokens.size || !v.approve?.length)) throw Error("승인 토큰 확인 필요");
    for (const [t,token] of approvals) queue.approve(t,token);
    console.log({selection:sel,locales,offset:start,sentences:rows.length,
      missingAtStart:pending,blockedByEnglish:blocked,approvedAtStart:approved});
    if (action==="publish") {
      if (bundles.length!==rows.length) throw Error("대상 전체 검토 필요");
      console.log("저장",await publish(getDb(),sel,bundles));
    }
  } finally { if (write) unlinkSync(lock); }
}
main().catch(err => { console.error(err.message); process.exitCode=1; }).finally(closeDb);
