import test from "node:test";
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {createRequire} from "node:module";
import {html, publicUrl, generated} from "./morning-fixtures.mjs";
import {extractEvidence} from "../server/evidence.mjs";
import {generateBrief} from "../server/generate-brief.mjs";
const {createHandler}=createRequire(import.meta.url)("../api/morning.js");
async function serve(handler, run) {
 const server=createServer(handler);
 await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
 try {await run("http://127.0.0.1:"+server.address().port)} finally {await new Promise(resolve=>server.close(resolve))}
}
const post=(url,body={url:publicUrl})=>fetch(url,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
test("concurrent and repeated normalized brands use one crawl and one generation slot",async()=>{
 let reads=0,slots=0;
 const handler=createHandler({env:{},log:()=>{},rateLimit:()=>{slots++;return slots===1},
 readWebsite:async url=>{reads++;await new Promise(resolve=>setTimeout(resolve,25));return {url,html}}});
 await serve(handler,async url=>{
  const responses=await Promise.all([post(url),post(url,{url:publicUrl+"?utm_source=demo"})]);
  for(const r of responses){assert.equal(r.status,200);assert.equal((await r.json()).proposals.length,3)}
  const cached=await post(url);assert.equal(cached.status,200);assert.equal(cached.headers.get("x-jammie-cache"),"hit");
  assert.equal(reads,1);assert.equal(slots,1);
 });
});
test("app limits return truthful retry timing and a labelled sample option",async()=>{
 await serve(createHandler({env:{},log:()=>{},rateLimit:()=>false}),async url=>{
  const r=await post(url);assert.equal(r.status,429);assert.ok(Number(r.headers.get("retry-after"))>0);
  const body=await r.json();assert.equal(body.code,"rate_limit");assert.equal(body.fallback.kind,"curated_example");
  assert.match(body.fallback.label,/fictional/i);assert.equal(body.source,"application");
 });
});
test("temporary provider limits retry once and preserve a single structured request",async()=>{
 let calls=0;
 const brief=await generateBrief(extractEvidence({url:publicUrl,html}),{
 key:"test",signal:AbortSignal.timeout(2000),
 fetchImpl:async(url,options)=>{
  calls++;assert.deepEqual(Object.keys(JSON.parse(options.body).response_format.schema.properties),["advertising","website","campaign"]);
  if(calls===1)return Response.json({error:{message:"Try again",details:[{retryDelay:"0.001s"}]}},{status:429,headers:{"Retry-After":"0"}});
  return Response.json({status:"completed",steps:[{type:"model_output",content:[{type:"text",text:JSON.stringify(generated())}]}]});
 }});
 assert.equal(calls,2);assert.equal(brief.proposals.length,3);
});
test("long provider retry headers return immediately without exceeding quota or sleeping past the deadline",async()=>{
 let calls=0;
 await assert.rejects(generateBrief(extractEvidence({url:publicUrl,html}),{
  key:"test",fetchImpl:async()=>{calls++;return Response.json({error:{message:"Wait",details:[{retryDelay:"60s"}]}},{status:429,headers:{"Retry-After":"60"}})}
 }),{code:"provider_rate_limit",retryAfterMs:60000});
 assert.equal(calls,1);
});
test("hard quota exhaustion is never retried",async()=>{
 let calls=0;
 await assert.rejects(generateBrief(extractEvidence({url:publicUrl,html}),{
  key:"test",fetchImpl:async()=>{calls++;return Response.json({error:{details:[{violations:[{quotaValue:"0"}]}]}},{status:429})}
 }),{code:"provider_credits"});
 assert.equal(calls,1);
});
test("failed analyses do not poison the cache or leave a stuck shared job",async()=>{
 let reads=0;
 const handler=createHandler({env:{},log:()=>{},rateLimit:()=>true,readWebsite:async url=>{
  reads++;if(reads===1)throw new Error("temporary read failure");return {url,html};
 }});
 await serve(handler,async url=>{
  assert.equal((await post(url)).status,502);
  const second=await post(url);assert.equal(second.status,200);assert.equal((await second.json()).proposals.length,3);
  assert.equal(reads,2);
 });
});
test("the production limiter identifies its own five-analysis window without contacting Gemini",async()=>{
 const logs=[];
 const handler=createHandler({env:{},log:entry=>logs.push(entry),readWebsite:async url=>({url,html})});
 await serve(handler,async url=>{
  for(let i=0;i<5;i++)assert.equal((await post(url,{url:"https://brand.com/offer-"+i})).status,200);
  const limited=await post(url,{url:"https://brand.com/offer-six"});
  assert.equal(limited.status,429);
  const body=await limited.json();assert.equal(body.source,"application");
  assert.ok(Number(limited.headers.get("retry-after"))<=600);
  assert.ok(logs.some(entry=>entry.reason==="visitor_window"));
 });
});
test("one disconnected subscriber cannot cancel a shared analysis",async()=>{
 let release;
 const gate=new Promise(resolve=>{release=resolve});
 const handler=createHandler({env:{},log:()=>{},rateLimit:()=>true,readWebsite:async url=>{await gate;return {url,html}}});
 await serve(handler,async url=>{
  const controller=new AbortController();
  const options={method:"POST",headers:{"Content-Type":"application/json",Accept:"application/x-ndjson"},body:JSON.stringify({url:publicUrl})};
  const first=await fetch(url,{...options,signal:controller.signal});
  const second=await fetch(url,options);assert.equal(second.headers.get("x-jammie-cache"),"shared");
  controller.abort();release();
  const events=(await second.text()).trim().split("\n").map(JSON.parse);
  assert.equal(events.at(-1).brief.proposals.length,3);
  await first.body.cancel().catch(()=>{});
 });
});
test("the last subscriber cancels work and a subsequent request starts fresh",async()=>{
 let reads=0,aborted;
 const cancelled=new Promise(resolve=>{aborted=resolve});
 const handler=createHandler({env:{},log:()=>{},rateLimit:()=>true,readWebsite:async(url,{deadline})=>{
  reads++;
  if(reads>1)return {url,html};
  await new Promise((resolve,reject)=>deadline.addEventListener("abort",()=>{aborted();reject(deadline.reason)},{once:true}));
 }});
 await serve(handler,async url=>{
  const controller=new AbortController();
  const first=await fetch(url,{method:"POST",headers:{"Content-Type":"application/json",Accept:"application/x-ndjson"},body:JSON.stringify({url:publicUrl}),signal:controller.signal});
  controller.abort();await cancelled;
  const second=await post(url);assert.equal(second.status,200);assert.equal(second.headers.get("x-jammie-cache"),"miss");
  assert.equal((await second.json()).proposals.length,3);assert.equal(reads,2);
  await first.body.cancel().catch(()=>{});
 });
});
