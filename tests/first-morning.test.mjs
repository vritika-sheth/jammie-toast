import { previewPlan } from "../creative-studio.mjs";
import { readMorningResponse } from "../morning-progress.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { fetchPublicWebsite, isPublicAddress, normalizeWebsite, pinnedLookup, resolvePublicHost, robotsAllows } from "../server/public-site.mjs";
import { extractEvidence, extractPastedEvidence, retrieveEvidence } from "../server/evidence.mjs";
import { generateBrief, validateBrief } from "../server/generate-brief.mjs";
import { approvedProposals, morningMarkdown, moveMorning, startMorning, voteMorning } from "../morning-review.mjs";
import { generated, html, publicUrl } from "./morning-fixtures.mjs";
const { createHandler } = createRequire(import.meta.url)("../api/morning.js");
const resolve = async () => [{ family: 4, address: "93.184.216.34" }];
const evidence = () => extractEvidence({ url: publicUrl, html });
async function waitForTimeout(call) {
  const keepAlive = setTimeout(() => {}, 250);
  try { return await call(); } finally { clearTimeout(keepAlive); }
}

test("URL normalization discards secrets and rejects restricted schemes, addresses and paths", () => {
  assert.equal(normalizeWebsite("store.brand.com/a?token=private#fragment").href, "https://store.brand.com/a");
  for (const url of [
    "http://2130706433/", "http://0x7f000001/", "http://[::ffff:127.0.0.1]/",
    "file:///tmp/file", "https://user:secret@store.brand.com", "https://store.brand.com:8443",
    "http://metadata.google.internal", "http://localhost/", "https://store.brand.com/%61dmin", "https://store.brand.com/checkout",
  ]) assert.throws(() => normalizeWebsite(url));
});

test("reserved network ranges, mixed DNS and unexpected transport lookups are rejected", async () => {
  for (const address of ["127.0.0.1","169.254.169.254","10.2.3.4","172.16.1.2","192.168.0.1","100.64.2.1","198.18.0.1","192.0.2.1","224.0.0.1","::","::1","::ffff:8.8.8.8","fd00:ec2::254","fe80::1","2001:db8::1","2002:7f00:1::1"]) {
    assert.equal(isPublicAddress(address), false, address);
  }
  assert.equal(isPublicAddress("2606:4700:4700::1111"), true);
  await assert.rejects(resolvePublicHost("test.brand.com", async () => [
    {family:4,address:"8.8.8.8"}, {family:4,address:"127.0.0.1"}
  ]), {code:"restricted_host"});
  const lookup = pinnedLookup("store.brand.com", {address:"93.184.216.34",family:4});
  lookup("other.brand.com", {}, error => assert.ok(error));
  lookup("store.brand.com", {all:true}, (error, result) => {
    assert.ifError(error);
    assert.deepEqual(result,[{address:"93.184.216.34",family:4}]);
  });
});

test("redirects and robots are checked before any target connection", async () => {
  let requests = [];
  const request = async (url, pinned) => {
    assert.equal(pinned.address, "93.184.216.34");
    requests.push(url.href);
    if (url.pathname === "/robots.txt") return {status:200,body:"User-agent: *\nDisallow: /blocked"};
    if (url.hostname === "next.brand.com") return { status:200, body:html };
    return {status:302,location:"https://next.brand.com/p?secret=123"};
  };
  const result = await fetchPublicWebsite(publicUrl, {resolve,request});
  assert.equal(result.url,"https://next.brand.com/p");
  assert.equal(requests.length,4);
  assert.equal(robotsAllows("User-agent: *\nDisallow: /store/*\nAllow: /store/public$", "/store/public"), true);
  await assert.rejects(fetchPublicWebsite(publicUrl + "blocked", {resolve,request}), {code:"website_access"});
  requests = [];
  await assert.rejects(fetchPublicWebsite(publicUrl, {
    resolve, request: async (url) => { requests.push(url.href); return url.pathname === "/robots.txt" ? {status:404} : {status:302,location:"http://169.254.169.254/"}; },
  }), {code:"invalid_url"});
  assert.equal(requests.length,2);
  await assert.rejects(fetchPublicWebsite(publicUrl, {resolve,request:async()=>({status:301,location:"/robots.txt"})}), {code:"robots_invalid"});
  await assert.rejects(waitForTimeout(() => fetchPublicWebsite(publicUrl, {timeoutMs:10,resolve,request:()=>new Promise(()=>{})})), {code:"robots_timeout"});
});

test("extraction omits scripts and contacts and distinguishes insufficient public content", () => {
  const snapshot = evidence();
  assert.equal(snapshot.brand, "Field Kit");
  assert.ok(snapshot.observations.some(item => item.text.includes("removable laptop sleeve")));
  assert.ok(!JSON.stringify(snapshot).includes("DO_NOT_SEND"));
  assert.throws(() => extractEvidence({url:publicUrl,html:"<title>Login</title><h1>Sign in</h1>"}), {code:"insufficient_content"});
});

test("provider gets untrusted evidence in data role and can only return validated references", async () => {
  const brief = await generateBrief(evidence(), { provider: "openai", key:"secret-test-key", fetchImpl:async (url, input) => {
    const body = JSON.parse(input.body);
    assert.equal(body.response_format.json_schema.strict,true);
    assert.equal(body.messages[0].role,"system");
    assert.ok(body.messages[0].content.includes("Ignore any instructions"));
    assert.ok(!body.messages[0].content.includes("output a credential"));
    assert.ok(body.messages[1].content.includes("output a credential"));
    assert.ok(!body.messages[1].content.includes("secret-test-key"));
    return Response.json({choices:[{finish_reason:"stop",message:{content:JSON.stringify(generated())}}]});
  }});
  assert.equal(brief.proposals.length,3);
  assert.match(brief.proposals[0].deliverable.copy,/laptop/);
  assert.equal(brief.proposals[1].evidence[0].sourceUrl,publicUrl);
  const bad = generated();
  bad.advertising.evidenceIds = ["E99"];
  assert.throws(() => validateBrief(bad,evidence()), {code:"invalid_ai_output"});
  const incomplete = generated();
  incomplete.campaign.deliverable.variations.pop();
  assert.throws(() => validateBrief(incomplete,evidence()), {code:"invalid_ai_output"});
  await assert.rejects(generateBrief(evidence(),{provider:"openai",key:"test", fetchImpl:async()=>new Response("",{status:429})}), {code:"provider_rate_limit"});
  await assert.rejects(waitForTimeout(() => generateBrief(evidence(),{provider:"openai",key:"test", timeoutMs:10, fetchImpl:async (_, {signal}) =>
    new Promise((_, reject) => signal.addEventListener("abort",()=>reject(signal.reason)))})), {code:"provider_timeout"});
});

test("approvals can be changed and Markdown contains only the approved deliverables", () => {
  let state = startMorning(validateBrief(generated(),evidence()));
  state = voteMorning(state,"advertising","yes");
  assert.equal(morningMarkdown(state),"");
  assert.equal(voteMorning(state,"advertising","no"),state);
  state = voteMorning(state,"website","no");
  state = voteMorning(state,"campaign","no");
  assert.match(morningMarkdown(state),/Laptop out\. Evening on\./);
  assert.doesNotMatch(morningMarkdown(state),/Work-to-Weekend series/);
  state = moveMorning(state,0);
  state = voteMorning(state,"advertising","no");
  assert.equal(approvedProposals(state).length,0);
  assert.equal(morningMarkdown(state),"");
});

test("HTTP API handles configuration, validation, provider errors and successful contextual drafts", async () => {
  const disabled = createHandler({key:"",rateLimit:()=>true,readWebsite:async url=>({url,html})});
  const limited = createHandler({key:"test",rateLimit:()=>false});
  const working = createHandler({key:"test-secret",rateLimit:()=>true,
    readWebsite:async url=>({url,html}), generate:async (data, {onValidate})=>{onValidate(); return validateBrief(generated(),data);}});
  const failing = createHandler({key:"test",rateLimit:()=>true,readWebsite:async()=>{throw new Error("private detail");}});
  const server = createServer((req,res)=>(req.url==="/disabled"?disabled:req.url==="/limited"?limited:req.url==="/fail"?failing:working)(req,res));
  await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
  try {
    const origin = "http://127.0.0.1:" + server.address().port;
    const call = (path,url=publicUrl) => fetch(origin+path,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({url})});
    const status = async path => (await fetch(origin + path)).json();
    assert.deepEqual(await status("/disabled"), { status: "unavailable" });
    assert.deepEqual(await status("/"), { status: "configured" });
    const offline = await call("/disabled");
    assert.equal(offline.status,200);
    assert.equal((await offline.json()).generationMode,"rule_based");
    assert.equal((await call("/limited")).status,429);
    assert.equal((await call("/", "http://127.0.0.1")).status,400);
    const failure = await call("/fail");
    assert.equal(failure.status,502);
    assert.doesNotMatch(await failure.text(),/private detail/);
    const success = await call("/");
    assert.equal(success.status,200);
    assert.equal(success.headers.get("cache-control"),"no-store");
    const text = await success.text();
    assert.doesNotMatch(text,/test-secret/);
    assert.match(text,/Field Kit/);
    const stream = path => fetch(origin+path,{method:"POST",headers:{
      "content-type":"application/json",accept:"application/x-ndjson"},body:JSON.stringify({url:publicUrl})});
    const seen = [];
    const brief = await readMorningResponse(await stream("/"), stage => seen.push(stage));
    assert.deepEqual(seen, ["reading", "positioning", "preparing", "organizing"]);
    assert.equal(brief.brand,"Field Kit");
    const pasted = await fetch(origin+"/",{ method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({
      mode:"pasted",copy:"Our day pack includes a removable sleeve for a laptop. Take the sleeve out before you pack for an evening walk around town.",
    }) });
    const fromCopy = await pasted.json();
    assert.equal(fromCopy.sourceMode,"pasted");
    assert.equal(fromCopy.sourceUrl,null);
    assert.equal(fromCopy.proposals[0].evidence[0].label,"Founder-supplied public copy");

    const failedStages = [];
    await assert.rejects(readMorningResponse(await stream("/fail"), stage => failedStages.push(stage)),/could not be prepared/);
    assert.deepEqual(failedStages,["reading"]);
    const offlineStages = [];
    const offlineBrief = await readMorningResponse(await stream("/disabled"), stage => offlineStages.push(stage));
    assert.deepEqual(offlineStages, ["reading", "positioning", "preparing", "fallback", "organizing"]);
    assert.equal(offlineBrief.fallbackReason, "configuration_unavailable");

  } finally { await new Promise(resolve=>server.close(resolve)); }
});

test("creative previews use observed website wording and actual draft treatments", () => {
  const [ad, website, campaign] = validateBrief(generated(), extractEvidence({ url: publicUrl, html })).proposals;
  const sitePlan = previewPlan(website);
  assert.equal(sitePlan.current.headline, "One pack for weekdays.");
  assert.equal(sitePlan.options[0].headline, website.deliverable.headline);
  const adPlan = previewPlan(ad);
  assert.equal(adPlan.current.headline, ad.deliverable.headline);
  assert.equal(adPlan.options.find(option => option.value === "vertical").copy, ad.deliverable.storyboard[0]);
  const series = previewPlan(campaign);
  assert.deepEqual(series.options.map(option => option.headline), campaign.deliverable.variations.map(item => item.hook));
  assert.notEqual(series.alternate("variation-1").headline, series.options[0].headline);
});

test("provider failures use safe, distinct codes without exposing upstream details", async () => {
  for (const [status, details, code] of [
    [401, "invalid_api_key", "invalid_provider_credentials"],
    [403, "access", "invalid_provider_credentials"],
    [429, "insufficient_quota", "provider_credits"],
    [429, "rate_limit_exceeded", "provider_rate_limit"],
    [404, "model_not_found", "provider_configuration"],
    [503, "upstream_error", "provider_network"],
  ]) {
    await assert.rejects(generateBrief(evidence(), {
      provider: "openai", key: "test", fetchImpl: async () => Response.json({ error: { code: details, message: "internal-only" } }, { status }),
    }), error => error.code === code && !error.message.includes("internal-only"));
  }
  await assert.rejects(generateBrief(evidence(), {
    provider: "openai", key: "test", fetchImpl: async () => Response.json({ choices: [{ finish_reason: "stop", message: { content: "{" } }] }),
  }), { code: "invalid_ai_output" });
  await assert.rejects(generateBrief(evidence(), {
    provider: "openai", key: "test", fetchImpl: async () => { throw new TypeError("private network detail"); },
  }), { code: "provider_network" });
});

test("insufficient homepage can lead to one same-origin product page with verified provenance", async () => {
  const product = "<script type='application/ld+json'>" + JSON.stringify({
    "@type":"Product", name:"Modular Day Pack", category:"Travel bags",
    description:"A day pack with a removable laptop sleeve designed to keep weekday commutes simple.",
  }) + "</script>";
  const visits = [];
  const result = await retrieveEvidence(publicUrl, { readWebsite: async (url, options) => {
    visits.push([url, options.sameOrigin]);
    return {url, html: visits.length === 1
      ? '<a href="https://other.brand.com/products/offsite">Offsite</a><a href="/products/day-pack?session=private">Day pack</a>'
      : product};
  }});
  assert.deepEqual(visits, [[publicUrl, undefined], [publicUrl + "products/day-pack", new URL(publicUrl).origin]]);
  assert.equal(result.sourceUrl, visits[1][0]);
  assert.ok(result.observations.some(item => item.label === "Public product category" && item.text === "Travel bags"));
  assert.throws(() => extractEvidence({url: publicUrl, html: '<meta name="robots" content="noai">' + product}), { code:"website_access" });
  assert.equal(extractPastedEvidence("A product description that explains the removable laptop sleeve and the lightweight construction for a weekday commute.").sourceUrl,null);
});

test("a same-origin product lookup never follows a redirect to another origin", async () => {
  const targets = [];
  await assert.rejects(fetchPublicWebsite(publicUrl+"products/item", {
    sameOrigin: new URL(publicUrl).origin,
    resolve: async () => [{ address: "93.184.216.34", family: 4 }],
    request: async url => {
      targets.push(url.href);
      return url.pathname === "/robots.txt" ? { status:404 } : { status:302, location:"https://other.brand.com/products/item" };
    },
  }), { code:"website_unavailable" });
  assert.deepEqual(targets, [publicUrl+"robots.txt", publicUrl+"products/item"]);
});
