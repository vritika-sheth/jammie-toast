import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import test from "node:test";
import { morningRequest, readMorningResponse } from "../morning-progress.mjs";
import { morningMarkdown, startMorning, tomorrowMove, voteMorning, workFields } from "../morning-review.mjs";
import { extractEvidence } from "../server/evidence.mjs";
import { ruleBasedBrief } from "../server/rule-based-brief.mjs";
import { html, publicUrl } from "./morning-fixtures.mjs";

const { createHandler } = createRequire(import.meta.url)("../api/morning.js");
const draft = { ...ruleBasedBrief(extractEvidence({ url: publicUrl, html })), generationMode: "rule_based" };

function streamWith(records, cancel, close = false) {
  return new Response(new ReadableStream({
    start(controller) {
      for (const record of records) controller.enqueue(new TextEncoder().encode(JSON.stringify(record) + "\n"));
      if (close) controller.close();
    },
    cancel,
  }), { headers: { "Content-Type": "application/x-ndjson" } });
}

test("uses a terminal brief immediately when stream cancellation never settles", async () => {
  const received = await readMorningResponse(streamWith([{ brief: draft }], () => new Promise(() => {})), () => {});
  assert.equal(received.generationMode, "rule_based");
});

test("a stuck transport returns the last draft or an actionable timeout", async () => {
  const keepAlive = setTimeout(() => {}, 300);
  try {
    const signal = new AbortController().signal;
    const options = { signal, timeoutMs: 20, onStage() {} };
    const recovered = await morningRequest({}, { ...options, fetchImpl: async () => streamWith([{ draft }]) });
    assert.equal(recovered.fallbackReason, "client_timeout");
    await assert.rejects(morningRequest({}, { ...options, fetchImpl: async () => streamWith([]) }), { code: "website_timeout" });
    const interrupted = await morningRequest({}, { ...options, fetchImpl: async () => streamWith([{ draft }], null, true) });
    assert.equal(interrupted.fallbackReason, "stream_interrupted");
  } finally { clearTimeout(keepAlive); }
});

test("the HTTP stream stages a validated draft and terminates even if the provider ignores abort", async () => {
  let entered = false;
  let enhancementSignal;
  const request = createHandler({
    key: "mock", rateLimit: () => true, enhancementMs: 40,
    readWebsite: async () => ({ html, url: publicUrl }),
    generate: (_, { signal }) => {
      entered = true;
      enhancementSignal = signal;
      return new Promise(() => {});
    },
  });
  const server = createServer(request);
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  try {
    const endpoint = "http://127.0.0.1:" + server.address().port;
    const started = performance.now();
    const response = await fetch(endpoint, {
      method: "POST", headers: { "content-type": "application/json", accept: "application/x-ndjson" },
      body: JSON.stringify({ url: publicUrl }),
    });
    const events = (await response.text()).trim().split("\n").map(JSON.parse);
    assert.equal(events.filter(item => item.draft).length, 1);
    assert.deepEqual(events.find(item => item.draft).draft.proposals, draft.proposals);
    assert.equal(events.filter(item => item.brief || item.error).length, 1);
    assert.equal(events.at(-1).brief.fallbackReason, "provider_timeout");
    assert.ok(entered && enhancementSignal.aborted);
    assert.ok(performance.now() - started < 2000);
  } finally { await new Promise(resolve => server.close(resolve)); }
});

test("the first move uses only approved prepared work and exporting includes captions", () => {
  let run = startMorning(draft);
  assert.equal(tomorrowMove(run), null);
  for (const [id, vote] of [["advertising", "yes"], ["website", "no"], ["campaign", "yes"]]) run = voteMorning(run, id, vote);
  assert.equal(tomorrowMove(run).proposal.id, "advertising");
  assert.match(tomorrowMove(run).draft, /Field Kit/);
  assert.match(morningMarkdown(run), /Tomorrow’s First Move/);
  assert.match(morningMarkdown(run), /Social captions/);
  assert.equal(workFields(draft.proposals[2]).at(-1)[1].length, 3);
});
