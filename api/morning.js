const { createHmac, randomBytes, randomUUID } = require("node:crypto");
const { isIP } = require("node:net");

const key = randomBytes(32);
const windowMs = 10 * 60 * 1000;
const hits = new Map();
let burst = { start: 0, count: 0 };
let active = 0;

function acceptRequest(req) {
  const now = Date.now();
  const forwarded = process.env.VERCEL && (req.headers["x-vercel-forwarded-for"] || req.headers["x-forwarded-for"]);
  const candidate = typeof forwarded === "string" ? forwarded.split(",")[0].trim() : "";
  const address = isIP(candidate) ? candidate : req.socket?.remoteAddress ?? "unknown";
  const bucket = createHmac("sha256", key).update(address).digest("hex");
  if (now - burst.start >= windowMs) { burst = { start: now, count: 0 }; hits.clear(); }
  const count = hits.get(bucket) ?? 0;
  const reason = active >= 3 ? "concurrency" : count >= 5 ? "visitor_window" : burst.count >= 40 ? "instance_window" : null;
  if (reason) return { allowed: false, reason,
    retryAfter: reason === "concurrency" ? 5 : Math.max(1, Math.ceil((burst.start + windowMs - now) / 1000)) };
  hits.set(bucket, count + 1);
  burst.count++;
  return { allowed: true };
}
const sampleFallback = { kind: "curated_example", label: "Open the fictional Offlayer example",
  message: "This curated example demonstrates the review flow. It is not an analysis of your website." };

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

function withinDeadline(operation, signal, error) {
  return new Promise((resolve, reject) => {
    const abort = () => reject(error);
    if (signal.aborted) return abort();
    signal.addEventListener("abort", abort, { once: true });
    Promise.resolve().then(operation).then(resolve, reject)
      .finally(() => signal.removeEventListener("abort", abort));
  });
}

function createHandler(overrides = {}) {
  // Warm-instance cache only. Cold starts and other instances have their own cache.
  const cache = new Map();
  const jobs = new Map();
  let cachedBytes = 0;
  const log = overrides.log ?? (entry => console.info(JSON.stringify(entry)));
  const store = (id, brief) => {
    const bytes = Buffer.byteLength(JSON.stringify(brief));
    if (bytes > 1_500_000) return;
    const ttl = brief.generationMode === "ai" ? 600_000 : 60_000;
    while (cache.size && (cache.size >= 16 || cachedBytes + bytes > 12_000_000)) {
      const oldest = cache.keys().next().value;
      cachedBytes -= cache.get(oldest).bytes;
      cache.delete(oldest);
    }
    cache.set(id, { brief, bytes, expires: Date.now() + ttl });
    cachedBytes += bytes;
  };
  return async function handler(req, res) {
    const requestId = randomUUID();
    res.setHeader("X-Jammie-Version", "review-reliability-v1");
    res.setHeader("X-Request-Id", requestId);
    const { generateBrief, providerConfig } = await import("../server/generate-brief.mjs");
    const config = providerConfig(overrides.env ?? process.env, overrides.key);
    if (req.method === "GET") return reply(res, 200, { status: config.key ? "configured" : "unavailable",
      ...(new URL(req.url, "http://localhost").searchParams.get("diagnostics") === "1" && {
        provider: config.provider, model: config.model, serviceVersion: "review-reliability-v1",
        cacheScope: "warm_instance", cacheTtlSeconds: 600, ruleBasedCacheTtlSeconds: 60,
      }) });
    const [{ normalizeWebsite, fetchPublicWebsite, MorningError }, { retrieveEvidence, extractPastedEvidence }, { ruleBasedBrief }] =
      await Promise.all([import("../server/public-site.mjs"), import("../server/evidence.mjs"), import("../server/rule-based-brief.mjs")]);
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
    let details;
    try {
      const input = await withinDeadline(() => readInput(req), AbortSignal.timeout(1_500),
        new MorningError("input_timeout", "The request did not finish uploading. Submit it again.", 408));
      if (input?.mode === "pasted") {
        if (typeof input.copy !== "string" || input.copy.length > 2_500 || input.copy.trim().length < 50) {
          throw new MorningError("invalid_copy", "Enter 50–2,500 characters of public business information.", 400);
        }
        copy = input.copy;
        if (input.name != null && (typeof input.name !== "string" || input.name.length > 100) ||
            input.benefit != null && (typeof input.benefit !== "string" || input.benefit.length > 240)) {
          throw new MorningError("invalid_copy", "Use up to 100 characters for your business name and 240 for the main benefit.", 400);
        }
        details = { name: input.name, benefit: input.benefit };
      } else url = normalizeWebsite(input?.url);
    } catch (error) {
      return reply(res, error instanceof MorningError ? error.status : 400, { code: error instanceof MorningError ? error.code : "invalid_input",
        message: error instanceof MorningError ? error.message : "Send a valid public website URL or public product copy." });
    }
    const id = createHmac("sha256", key).update(JSON.stringify({
      source: copy ? { copy, details } : url.href, provider: config.provider, model: config.model, credential: config.key,
    })).digest("hex");
    const cached = !copy && cache.get(id);
    if (cached && cached.expires <= Date.now()) { cachedBytes -= cached.bytes; cache.delete(id); }
    const hit = cached && cached.expires > Date.now();
    let job = jobs.get(id);
    if (!hit && !job) {
      const decision = (overrides.rateLimit ?? acceptRequest)(req);
      if (decision === false || decision?.allowed === false) {
        const retryAfter = decision.retryAfter ?? 600;
        res.setHeader("Retry-After", String(retryAfter));
        log({ requestId, stage: "application", code: "rate_limit", reason: decision.reason ?? "configured_limit", retryAfter });
        return reply(res, 429, { code: "rate_limit", source: "application", requestId, retryAfter,
          message: decision.reason === "concurrency"
            ? "Three analyses are running. Retry in a few seconds, or open the fictional example."
            : "The analysis request window is full. Retry after the indicated wait, or open the fictional example.",
          fallback: sampleFallback });
      }
    }
    const streaming = req.headers.accept === "application/x-ndjson";
    res.setHeader("X-Jammie-Cache", hit ? "hit" : job ? "shared" : "miss");
    if (streaming) {
      res.setHeader("Content-Type", "application/x-ndjson; charset=utf-8");
      res.setHeader("Cache-Control", "no-store, no-transform");
      res.setHeader("X-Content-Type-Options", "nosniff");
    }
    const emit = value => { if (streaming && !res.destroyed) res.write(JSON.stringify(value) + "\n"); };
    const finish = (status, value) => {
      if (res.destroyed) return;
      if (streaming) res.end(JSON.stringify(status === 200 ? { brief: value } : { error: value }) + "\n");
      else reply(res, status, value);
    };
    if (hit) {
      log({ requestId, stage: "cache", outcome: "hit" });
      return finish(200, cached.brief);
    }
    if (!job) {
      job = { events: [], subscribers: new Set(), cancel: new AbortController() };
      const current = job;
      const broadcast = value => {
        current.events.push(value);
        for (const listener of current.subscribers) listener(value);
      };
      const stage = name => broadcast({ stage: name });
      active++;
      jobs.set(id, job);
      job.promise = Promise.resolve().then(async () => {
        const started = Date.now();
        let evidence;
        if (copy) {
          stage("positioning");
          evidence = extractPastedEvidence(copy, details);
        } else {
          stage("reading");
          const deadline = AbortSignal.any([AbortSignal.timeout(18_250), current.cancel.signal]);
          evidence = await withinDeadline(() => retrieveEvidence(url.href, {
            readWebsite: overrides.readWebsite ?? fetchPublicWebsite, readImage: overrides.readImage,
            deadline: AbortSignal.any([AbortSignal.timeout(18_000), current.cancel.signal]),
            onExtract: () => { if (!deadline.aborted) stage("positioning"); },
          }), deadline, new MorningError("website_timeout", "Reading the website took too long. Try another public page or paste business information.", 504));
        }
        stage("preparing");
        const draft = { ...ruleBasedBrief(evidence), generationMode: "rule_based", analyzedAt: new Date().toISOString() };
        let fallbackReason = "configuration_unavailable";
        if (config.key) {
          broadcast({ draft });
          const deadline = AbortSignal.any([AbortSignal.timeout(overrides.enhancementMs ?? 8_000), current.cancel.signal]);
          try {
            const brief = await withinDeadline(() => (overrides.generate ?? generateBrief)(evidence, {
              ...config, fetchImpl: overrides.fetchImpl, signal: deadline,
              onRetry: info => log({ requestId, stage: "provider_retry", provider: config.provider, model: config.model, ...info }),
              onValidate: () => { if (!deadline.aborted) stage("organizing"); },
            }), deadline, new MorningError("provider_timeout", "AI enhancement exceeded its time budget.", 504));
            log({ requestId, stage: "complete", generation: "ai", provider: config.provider, model: config.model, durationMs: Date.now() - started });
            return { ...brief, generationMode: "ai", analyzedAt: draft.analyzedAt };
          } catch (error) {
            fallbackReason = error instanceof MorningError ? error.code : "provider_network";
            log({ requestId, stage: "provider", code: fallbackReason, httpStatus: error.providerStatus ?? error.status,
              provider: config.provider, model: config.model });
          }
        }
        stage("fallback");
        stage("organizing");
        return { ...draft, fallbackReason };
      }).then(brief => { if (!copy && !current.cancel.signal.aborted) store(id, brief); return brief; })
        .finally(() => { if (jobs.get(id) === current) jobs.delete(id); active--; });
    }
    for (const event of job.events) emit(event);
    job.subscribers.add(emit);
    const detach = () => {
      job.subscribers.delete(emit);
      if (!job.subscribers.size && jobs.get(id) === job) {
        jobs.delete(id);
        job.cancel.abort();
      }
    };
    res.once?.("close", detach);
    try { finish(200, await job.promise); }
    catch (error) {
      const code = error instanceof MorningError ? error.code : "unavailable";
      log({ requestId, stage: "analysis", code, httpStatus: error.status ?? 502 });
      finish(error.status ?? 502, { code, requestId, source: "analysis", fallback: sampleFallback,
        message: error instanceof MorningError ? error.message : "The brief could not be prepared. Retry or open the fictional example." });
    } finally { detach(); res.removeListener?.("close", detach); }
  };
}

module.exports = createHandler();
module.exports.createHandler = createHandler;
