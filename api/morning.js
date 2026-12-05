const { createHmac, randomBytes } = require("node:crypto");
const { isIP } = require("node:net");

const key = randomBytes(32);
const windowMs = 10 * 60 * 1000;
const hits = new Map();
let burst = { start: 0, count: 0 };
let active = 0;

function acceptRequest(req) {
  const now = Date.now();
  const forwarded = process.env.VERCEL && req.headers["x-vercel-forwarded-for"];
  const address = typeof forwarded === "string" && isIP(forwarded) ? forwarded : req.socket?.remoteAddress ?? "unknown";
  const bucket = createHmac("sha256", key).update(address).digest("hex");
  if (now - burst.start >= windowMs) { burst = { start: now, count: 0 }; hits.clear(); }
  const count = hits.get(bucket) ?? 0;
  if (count >= 5 || burst.count >= 40 || active >= 3) return false;
  hits.set(bucket, count + 1);
  burst.count++;
  return true;
}

async function readInput(req) {
  const max = 13_000;
  if (Number(req.headers["content-length"]) > max) throw new Error("Body too large");
  if (req.body !== undefined) {
    const raw = typeof req.body === "string" ? req.body : JSON.stringify(req.body);
    if (Buffer.byteLength(raw) > max) throw new Error("Body too large");
    return JSON.parse(raw);
  }
  let bytes = 0;
  const parts = [];
  for await (const chunk of req) {
    bytes += chunk.length;
    if (bytes > max) throw new Error("Body too large");
    parts.push(chunk);
  }
  return JSON.parse(Buffer.concat(parts).toString("utf8"));
}

function reply(res, status, value) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.end(JSON.stringify(value));
}

function createHandler(overrides = {}) {
  return async function handler(req, res) {
    const { generateBrief, providerConfig } = await import("../server/generate-brief.mjs");
    const config = providerConfig(overrides.env ?? process.env, overrides.key);
    if (req.method === "GET") return reply(res, 200, { status: config.key ? "configured" : "unavailable" });
    const [{ normalizeWebsite, fetchPublicWebsite, MorningError }, { retrieveEvidence, extractPastedEvidence }] =
      await Promise.all([import("../server/public-site.mjs"), import("../server/evidence.mjs")]);
    if (req.method !== "POST") {
      res.setHeader("Allow", "GET, POST");
      return reply(res, 405, { code: "method", message: "Use POST to prepare a brief." });
    }
    if (req.headers["sec-fetch-site"] === "cross-site") return reply(res, 403, { code: "origin", message: "Open the First Morning page to prepare a brief." });
    if (!/^application\/json(?:\s*;|$)/i.test(req.headers["content-type"] || "")) {
      return reply(res, 415, { code: "content_type", message: "Send a JSON request." });
    }
    let url;
    let copy;
    try {
      const input = await readInput(req);
      if (input?.mode === "pasted") {
        if (typeof input.copy !== "string" || input.copy.length > 2_500 || input.copy.trim().length < 80) {
          throw new MorningError("invalid_copy", "Paste 80–2,500 characters of public product copy.", 400);
        }
        copy = input.copy;
      } else url = normalizeWebsite(input?.url);
    } catch (error) {
      return reply(res, 400, { code: error instanceof MorningError ? error.code : "invalid_input",
        message: error instanceof MorningError ? error.message : "Send a valid public website URL or public product copy." });
    }
    if (!config.key) {
      return reply(res, 503, { code: "configuration_unavailable", message: "The AI provider is not configured for this deployment. Open an example brief while the project owner connects it." });
    }
    if (!(overrides.rateLimit ?? acceptRequest)(req)) {
      res.setHeader("Retry-After", "600");
      return reply(res, 429, { code: "rate_limit", message: "The review service has reached its request limit. Try again later or use sample mode." });
    }
    const streaming = req.headers.accept === "application/x-ndjson";
    if (streaming) {
      res.setHeader("Content-Type", "application/x-ndjson; charset=utf-8");
      res.setHeader("Cache-Control", "no-store, no-transform");
      res.setHeader("X-Content-Type-Options", "nosniff");
    }
    const message = value => JSON.stringify(value) + "\n";
    const stage = name => { if (streaming) res.write(message({ stage: name })); };
    const finish = (status, value) => streaming
      ? res.end(message(status === 200 ? { brief: value } : { error: value }))
      : reply(res, status, value);
    active++;
    try {
      let evidence;
      if (copy) {
        stage("positioning");
        evidence = extractPastedEvidence(copy);
      } else {
        stage("reading");
        evidence = await retrieveEvidence(url.href, {
          readWebsite: overrides.readWebsite ?? fetchPublicWebsite,
          onExtract: () => stage("positioning"),
        });
      }
      stage("preparing");
      const brief = await (overrides.generate ?? generateBrief)(evidence, {
        ...config, fetchImpl: overrides.fetchImpl,
        onValidate: () => stage("organizing"),
      });
      return finish(200, brief);
    } catch (error) {
      if (error instanceof MorningError) return finish(error.status, { code: error.code, message: error.message });
      return finish(502, { code: "unavailable", message: "The brief could not be prepared. Retry or explore a sample brief." });
    } finally { active--; }
  };
}

module.exports = createHandler();
module.exports.createHandler = createHandler;
