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
  const max = 2048;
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
    const [{ normalizeWebsite, fetchPublicWebsite, MorningError }, { extractEvidence }, { generateBrief }] =
      await Promise.all([import("../server/public-site.mjs"), import("../server/evidence.mjs"), import("../server/generate-brief.mjs")]);
    if (req.method !== "POST") {
      res.setHeader("Allow", "POST");
      return reply(res, 405, { code: "method", message: "Use POST to prepare a brief." });
    }
    if (req.headers["sec-fetch-site"] === "cross-site") return reply(res, 403, { code: "origin", message: "Open the First Morning page to prepare a brief." });
    if (!/^application\/json(?:\s*;|$)/i.test(req.headers["content-type"] || "")) {
      return reply(res, 415, { code: "content_type", message: "Send a JSON request." });
    }
    let url;
    try { url = normalizeWebsite((await readInput(req))?.url); }
    catch (error) {
      return reply(res, 400, { code: error.code || "invalid_url", message: error instanceof MorningError ? error.message : "Send a valid public website URL." });
    }
    const providerKey = overrides.key ?? process.env.OPENAI_API_KEY;
    if (!providerKey?.trim()) {
      return reply(res, 503, { code: "configuration_unavailable", message: "Personalized briefs are unavailable because the recommendation provider is not configured. Explore a sample brief instead." });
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
      stage("reading");
      const published = await (overrides.readWebsite ?? fetchPublicWebsite)(url.href);
      stage("positioning");
      const evidence = extractEvidence(published);
      stage("preparing");
      const brief = await (overrides.generate ?? generateBrief)(evidence, {
        key: providerKey, model: process.env.OPENAI_MODEL || "gpt-4o-mini",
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
