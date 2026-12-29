import test from "node:test";
import assert from "node:assert/strict";
import {checkedAttachment,scanAttachment,transcodeAttachment,extensionFor} from "../src/modules/campus/degree-media.js";

test("scanner rejects ambiguous, infected and failed results",async()=>{
  for (const [code,message,status] of [[0,"",503],[0,"unknown",503],[1,"rejected",415],[2,"error",503]]) {
    await assert.rejects(scanAttachment(Buffer.alloc(1),async()=>({code,bytes:Buffer.from(message)})),{status});
  }
  await scanAttachment(Buffer.alloc(1),async()=>({code:0,bytes:Buffer.from("stdin: OK\n")}));
});
test("closed media gate and mismatched types never reach storage",async()=>{
  await assert.rejects(checkedAttachment(Buffer.from("x"),"video/mp4",{}),{status:415});
  await assert.rejects(transcodeAttachment(Buffer.from("plain text"),"audio/mpeg"),{status:415});
  assert.equal(extensionFor("video/mp4"),"mp4");
  assert.equal(extensionFor("text/html"),"bin");
});
test("scanner checks source and normalized attachments",async()=>{
  const seen=[];
  await checkedAttachment(Buffer.from("raw"),"image/png",{scan:async b=>seen.push(b.toString())},
    async()=>({bytes:Buffer.from("clean")}));
  assert.deepEqual(seen,["raw","clean"]);
});
