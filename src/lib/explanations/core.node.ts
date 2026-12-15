import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { task, validate, Queue } from "./core";

const p={key:"1",order:0,target:"A quiet temper.",work:"Book",before:"",after:""};
const en={body:"What is “temper” here?",reflection:null};
const t=task(p,"en");

test("translation keeps quotations, language, and optional reflection",()=>{
  const k=task(p,"ko",en);
  assert.throws(()=>task(p,"ja"));
  assert.throws(()=>validate(k,en));
  assert.throws(()=>validate(k,{body:"인용이 없어요",reflection:null}));
  assert.throws(()=>validate(k,{body:"temper의 뜻이에요",reflection:"어떤가요?"}));
  assert.throws(()=>validate(t,{...en,extra:1}));
  validate(k,{body:"temper의 뜻이에요",reflection:null});
  assert.notEqual(k.hash,task(p,"ko",{...en,body:"Updated."}).hash);
  assert.notEqual(t.hash,task({...p,before:"New context"},"en").hash);
});

test("retry invalid output once, resume completed work, invalidate edited approval",async()=>{
  const dir=mkdtempSync(join(tmpdir(),"lectern-test-"));
  try {
    const q=new Queue(dir);
    let calls=0;
    const fake=async()=> ++calls===1 ? "bad" : JSON.stringify(en);
    await q.generate(t,fake);
    await q.generate(t,fake);
    assert.equal(calls,2);
    const token=q.load(t)!.token;
    q.approve(t,token);
    assert.ok(q.load(t)?.approved);
    writeFileSync(q.path(t),JSON.stringify({...en,body:"Another interpretation."}));
    assert.ok(!q.load(t)?.approved);
    assert.throws(()=>q.approve(t,token));
    let count=0;
    await assert.rejects(q.generate(task({...p,order:1},"en"),async()=>{count++;throw Error("limit");}));
    assert.equal(count,1);
  } finally { rmSync(dir,{recursive:true}); }
});

test("quote preservation applies to quoted occurrences only", () => {
  const k = task(p, "ko", { body: "Consider “temper”.", reflection: "What is temper?" });
  validate(k, { body: "“temper”에 주목해요.", reflection: "성미란 무엇일까요?" });
  assert.throws(() => validate(k, { body: "성미에 주목해요.", reflection: "temper란 무엇일까요?" }));
});
