import assert from "node:assert/strict";
import test from "node:test";
import { randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { setTimeout as wait } from "node:timers/promises";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import * as schema from "../../db/schema";
import { publishedExplanations } from "./queries";
import { Queue, task } from "./core";
import { passages, publish, getExplanation } from "./store";

// Disposable database only. Never use a URL from the app or developer shell.
test("42 sentences: atomic publish, concurrent replay, supersession and rollback", async () => {
  const docker = (...args: string[]) => execFileSync("docker", args, {encoding:"utf8"}).trim();
  const password = randomBytes(24).toString("hex");
  const image = "public.ecr.aws/supabase/postgres:17.12.0.006";
  const id = docker("run","--rm","-d","--pull=never","-p","127.0.0.1::5432",
    "--user","postgres","--entrypoint","bash",image,"-ec",
    'export PATH="/usr/lib/postgresql/17/bin:$PATH"; d=$(mktemp -d); initdb -D "$d" -U postgres --auth-local=trust --auth-host=scram-sha-256 --pwfile=<(echo "$1") >/dev/null; echo "host postgres postgres all scram-sha-256" >> "$d/pg_hba.conf"; exec postgres -D "$d" -c listen_addresses=*',
    "test", password);
  try {
    const port = Number(docker("port", id, "5432/tcp").split(":").pop());
    assert.ok(port);
    const sql = postgres({host:"127.0.0.1",port,user:"postgres",password,database:"postgres",prepare:false});
    try {
      for(let i=0;i<40;i++) {
        try { await sql`select 1`; break; } catch(err) { if(i===39) throw err; await wait(250); }
      }
      const db=drizzle(sql,{schema});
      await migrate(db,{migrationsFolder:"drizzle"});
      const sel={source:"gutenberg",book:"15877",chapter:1};
      const [book]=await db.insert(schema.books).values({
        sourceId:sel.book,title:"Meditations",author:"Marcus Aurelius",
      }).returning();
      const [ch]=await db.insert(schema.chapters).values({bookId:book.id,order:0,title:"I"}).returning();
      let order=0;
      const rows=readFileSync("data/segments/15877.qwen3-30b.jsonl","utf8").trim().split("\n")
        .map(line=>JSON.parse(line) as { key:string; sentences:string[] })
        .filter(row=>row.key.startsWith("0:")).sort((a,b)=>+a.key.slice(2)- +b.key.slice(2))
        .flatMap(row=>row.sentences.map(text=>({bookId:book.id,chapterId:ch.id,
          order:order++,paragraphNo:Number(row.key.slice(2)),text})));
      await db.insert(schema.sentences).values(rows);
      const input=await passages(db,sel);
      assert.equal(input.length,42);
      assert.equal(input[0].passage.after,"");
      const bundles=input.map(({passage})=>({passage,
        en:{body:"English test "+passage.order,reflection:null},
        ko:{body:"한국어 해설",reflection:null}, ja:{body:"テストです",reflection:null},
      }));
      const first=input[0].id;
      assert.deepEqual(await publishedExplanations(db,first),{});
      const counts=await Promise.all([publish(db,sel,bundles),publish(db,sel,bundles)]);
      assert.equal(counts[0]+counts[1],126);
      assert.deepEqual(await getExplanation(db,first,"ko"),bundles[0].ko);
      const changed={passage:input[0].passage,en:{body:"Revised explanation",reflection:null}};
      const stale={...bundles[1],passage:{...input[1].passage,target:"stale"}};
      await assert.rejects(publish(db,sel,[changed,stale]),/원문/);
      assert.deepEqual(await getExplanation(db,first),bundles[0].en);
      await publish(db,sel,[changed]);
      assert.deepEqual(await publishedExplanations(db,first),{en:changed.en});
      assert.equal(await getExplanation(db,first,"ja"),null);
      assert.equal(await getExplanation(db,first,"ko"),null);
      assert.deepEqual(await getExplanation(db,first),changed.en);
      assert.equal(await publish(db,sel,[{...changed,ko:bundles[0].ko}]),1);
      assert.equal((await db.select().from(schema.explanations)).length,128);

      // Optional end-to-end check using the reviewed local CLI output.
      if (process.argv.includes("--pilot")) {
        const q = new Queue("logs/explanations");
        const pilot = input.slice(0,3).map(({passage}) => {
          const en = q.load(task(passage,"en"));
          assert.ok(en?.approved);
          const ko = q.load(task(passage,"ko",en.answer));
          const ja = q.load(task(passage,"ja",en.answer));
          assert.ok(ko?.approved && ja?.approved);
          return {passage,en:en.answer,ko:ko.answer,ja:ja.answer};
        });
        assert.equal(await publish(db,sel,pilot),9);
        assert.equal(await publish(db,sel,pilot),0);
        for(const [i,b] of pilot.entries()) {
          assert.deepEqual(await publishedExplanations(db,input[i].id),{en:b.en,ko:b.ko,ja:b.ja});
          for(const l of ["en","ko","ja"] as const) {
            assert.deepEqual(await getExplanation(db,input[i].id,l),b[l]);
          }
        }
        console.log("Pilot: nine reviewed answers verified");
      }
    } finally { await sql.end(); }
  } finally { docker("rm","-f",id); }
});
