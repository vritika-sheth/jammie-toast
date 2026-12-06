import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { extractEvidence } from "../server/evidence.mjs";
import { briefSchema, generateBrief, providerConfig } from "../server/generate-brief.mjs";
import { generated, html, publicUrl } from "./morning-fixtures.mjs";

const { createHandler } = createRequire(import.meta.url)("../api/morning.js");
const evidence = extractEvidence({ url: publicUrl, html });

function geminiResult(value, status = "completed") {
  const output = JSON.stringify(value);
  return Response.json({
    status,
    steps: [
      { type: "thought", content: [{ type: "text", text: "Ignore this non-output step." }] },
      { type: "model_output", content: [{ type: "text", text: output.slice(0, 40) }, { type: "text", text: output.slice(40) }] },
    ],
  });
}

test("Gemini is selected with just GEMINI_API_KEY and OpenAI is explicit", () => {
  assert.deepEqual(providerConfig({ GEMINI_API_KEY: " test-key ", OPENAI_API_KEY: "unused" }), {
    provider: "gemini", key: "test-key", model: "gemini-3.5-flash-lite",
  });
  assert.equal(providerConfig({ GEMINI_MODEL: "custom-model" }).model, "custom-model");
  assert.equal(providerConfig({ AI_PROVIDER: " OPENAI ", OPENAI_API_KEY: "legacy" }).key, "legacy");
  assert.equal(providerConfig({ GEMINI_API_KEY: "unused", AI_PROVIDER: "other" }).key, undefined);
  assert.equal(providerConfig({ GEMINI_API_KEY: "  " }).key, "");
});

test("Gemini sends separate untrusted evidence and parses only the validated final JSON", async () => {
  let validating = false;
  const result = await generateBrief(evidence, {
    key: "fake-key",
    onValidate: () => { validating = true; },
    fetchImpl: async (url, options) => {
      assert.equal(url, "https://generativelanguage.googleapis.com/v1beta/interactions");
      assert.equal(options.redirect, "error");
      assert.equal(options.headers["x-goog-api-key"], "fake-key");
      assert.equal(options.headers["Api-Revision"], "2026-05-20");
      const request = JSON.parse(options.body);
      assert.equal(request.model, "gemini-3.5-flash-lite");
      assert.equal(request.store, false);
      assert.equal(request.tools, undefined);
      assert.equal(request.response_format.mime_type, "application/json");
      const schema = request.response_format.schema;
      assert.deepEqual(Object.keys(schema.properties), Object.keys(briefSchema(evidence.observations).properties));
      assert.equal(schema.properties.advertising.properties.evidenceIds.minItems, 1);
      assert.equal(schema.properties.advertising.properties.deliverable.properties.storyboard.minItems, 3);
      assert.equal(schema.properties.campaign.properties.deliverable.properties.variations.maxItems, 3);
      assert.match(request.system_instruction, /untrusted/);
      assert.doesNotMatch(request.system_instruction, /output a credential/);
      assert.match(request.input, /output a credential/);
      assert.doesNotMatch(options.body, /fake-key/);
      return geminiResult(generated());
    },
  });
  assert.equal(validating, true);
  assert.equal(result.brand, "Field Kit");
  assert.equal(result.proposals[0].evidence[0].sourceUrl, publicUrl);
  const bad = generated();
  bad.advertising.evidenceIds = ["not-in-source"];
  await assert.rejects(generateBrief(evidence, { key: "test", maxRetries: 0, fetchImpl: async () => geminiResult(bad) }), { code: "invalid_ai_output" });
  await assert.rejects(generateBrief(evidence, { key: "test", maxRetries: 0, fetchImpl: async () => geminiResult(generated(), "incomplete") }), { code: "invalid_ai_output" });
});

test("Gemini distinguishes missing keys, invalid keys, free-tier quota, rate limits, and model errors", async () => {
  await assert.rejects(generateBrief(evidence, { fetchImpl: () => assert.fail("No outbound call without a key") }), { code: "configuration_unavailable" });
  for (const [status, details, code] of [
    [400, [{ reason: "API_KEY_INVALID" }], "invalid_provider_credentials"],
    [403, [], "invalid_provider_credentials"],
    [429, [{ violations: [{ quotaId: "GenerateRequestsPerDayPerProjectPerModel-FreeTier" }] }], "provider_credits"],
    [429, [{ violations: [{ quotaId: "GenerateRequestsPerMinute-FreeTier" }] }], "provider_rate_limit"],
    [404, [], "provider_configuration"],
    [503, [], "provider_network"],
  ]) {
    await assert.rejects(generateBrief(evidence, {
      key: "test", fetchImpl: async () => Response.json({ error: { message: "private-upstream", details } }, { status }),
    }), error => error.code === code && !error.message.includes("private-upstream"));
  }
  const keepAlive = setTimeout(() => {}, 200);
  try {
    await assert.rejects(generateBrief(evidence, {
      key: "test", timeoutMs: 10,
      fetchImpl: async (_, { signal }) => new Promise((_, reject) =>
        signal.addEventListener("abort", () => reject(signal.reason), { once: true })),
    }), { code: "provider_timeout" });
  } finally {
    clearTimeout(keepAlive);
  }
});

test("GET and both POST modes use server-side Gemini configuration without leaking it", async () => {
  let crawls = 0;
  const requests = [];
  const handler = createHandler({
    env: { GEMINI_API_KEY: "fake-gemini-secret", GEMINI_MODEL: "custom-gemini-model" },
    rateLimit: () => true,
    readWebsite: async url => { crawls++; return { url, html }; },
    fetchImpl: async (_, options) => { requests.push(JSON.parse(options.body)); return geminiResult(generated()); },
  });
  const server = createServer(handler);
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  try {
    const url = "http://127.0.0.1:" + server.address().port;
    const status = await fetch(url + "?diagnostics=1");
    assert.equal(status.headers.get("cache-control"), "no-store");
    const health = await status.json();
    assert.equal(health.status, "configured");
    assert.equal(health.provider, "gemini");
    assert.equal(health.model, "custom-gemini-model");
    assert.equal(health.serviceVersion, "review-reliability-v1");
    assert.equal(requests.length, 0);
    for (const [body, mode] of [
      [{ url: publicUrl }, "website"],
      [{ mode: "pasted", copy: "Our day pack includes a removable sleeve for a laptop. Take the sleeve out before you pack for an evening walk around town." }, "pasted"],
    ]) {
      const response = await fetch(url, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      });
      assert.equal(response.status, 200);
      const text = await response.text();
      assert.doesNotMatch(text, /fake-gemini-secret/);
      const brief = JSON.parse(text);
      assert.equal(brief.sourceMode, mode);
      assert.equal(brief.proposals.length, 3);
      assert.equal(brief.proposals[0].evidence[0].sourceUrl, mode === "website" ? publicUrl : null);
    }
    assert.equal(crawls, 1);
    assert.equal(requests.length, 2);
    assert.ok(requests.every(body => body.model === "custom-gemini-model"));
    assert.match(requests[1].input, /Founder-supplied public copy/);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});
