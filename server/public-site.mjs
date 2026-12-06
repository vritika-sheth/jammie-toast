import { lookup } from "node:dns/promises";
import http from "node:http";
import https from "node:https";
import { isIP } from "node:net";
import { brotliDecompressSync, gunzipSync, inflateSync } from "node:zlib";
import { imageSize } from "image-size";

export class MorningError extends Error {
  constructor(code, message, status = 422) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

const inaccessible = () => new MorningError("website_unavailable", "The public website could not be read. Try another page or use the sample brief.");
const invalidUrl = () => new MorningError("invalid_url", "Enter a public HTTP or HTTPS website URL without a login or custom port.", 400);
const timedOut = () => new MorningError("website_timeout", "Reading the website took too long. Try again or use the sample brief.", 504);

export function normalizeWebsite(input, base) {
  if (typeof input !== "string" || input.length > 1200 || !input.trim() || /[\u0000-\u0020\u007f\\]/.test(input.trim())) throw invalidUrl();
  if (/^(?:https?:)?\/\/[^/?#]*@/i.test(input.trim())) throw invalidUrl();
  let url;
  try {
    const value = input.trim();
    url = new URL(base ? value : /^[a-z][a-z\d+.-]*:/i.test(value) ? value : `https://${value}`, base);
  } catch { throw invalidUrl(); }
  const host = url.hostname.replace(/^\[|\]$/g, "").replace(/\.$/, "");
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.port ||
      isIP(host) || !host.includes(".") || /(^|\.)(localhost|local|internal|invalid|test|example|onion)$/.test(host) ||
      !/^[a-z0-9.-]+$/i.test(host)) throw invalidUrl();
  let pagePath;
  try { pagePath = decodeURIComponent(url.pathname); } catch { throw invalidUrl(); }
  if (/(^|\/)(admin|wp-admin|login|log-in|sign-in|signin|dashboard|account|accounts|checkout|api|oauth)(\/|$)/i.test(pagePath)) throw invalidUrl();
  // Query and fragment values can carry tokens. They are never fetched, retained or sent to the provider.
  url.search = "";
  url.hash = "";
  return url;
}

export function isPublicAddress(address) {
  const family = isIP(address);
  if (family === 4) {
    const [a, b, c] = address.split(".").map(Number);
    return a > 0 && a < 224 && a !== 10 && a !== 127 &&
      !(a === 100 && b >= 64 && b <= 127) && !(a === 169 && b === 254) &&
      !(a === 172 && b >= 16 && b <= 31) && !(a === 192 && b === 168) &&
      !(a === 192 && (b === 0 || (b === 88 && c === 99))) &&
      !(a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) &&
      !(a === 203 && b === 0 && c === 113);
  }
  if (family === 6) {
    const [first, second] = address.toLowerCase().split(":").map(part => parseInt(part, 16));
    // Reject mapped, translation, ULA, link-local, multicast and non-global prefixes.
    return first >= 0x2000 && first < 0x4000 && first !== 0x2002 && first !== 0x3fff &&
      !(first === 0x2001 && (Number.isNaN(second) || second < 0x200 || second === 0xdb8));
  }
  return false;
}

export async function resolvePublicHost(host, resolve = lookup) {
  let current;
  try { current = await resolve(host, { all: true, verbatim: true }); }
  catch { throw inaccessible(); }
  if (!current.length || current.some(entry => !isPublicAddress(entry.address) || isIP(entry.address) !== entry.family)) {
    throw new MorningError("restricted_host", "This address does not resolve exclusively to public internet addresses.", 400);
  }
  return current.find(entry => entry.family === 4) ?? current[0];
}

export function pinnedLookup(targetHost, pinned) {
  return (host, options, callback) => {
    if (host !== targetHost) return callback(new Error("Unexpected DNS hostname"));
    if (options?.all) return callback(null, [pinned]);
    callback(null, pinned.address, pinned.family);
  };
}

const userAgent = "JammieMorning/1.0";
const redirectCodes = new Set([301, 302, 303, 307, 308]);

const imageTypes = new Map([["image/jpeg", "jpg"], ["image/png", "png"], ["image/webp", "webp"]]);

export function normalizeImage(value, base) {
  const url = normalizeWebsite(value, base);
  if (url.protocol !== "https:") throw invalidUrl();
  const declared = new URL(value, base);
  for (const [key, value] of declared.searchParams) {
    if (!/^\d{1,13}$/.test(value)) continue;
    if ((["w", "width", "h", "height"].includes(key) && Number(value) <= 1200) ||
        (["q", "quality"].includes(key) && Number(value) <= 100) || key === "v") {
      url.searchParams.set(key, value);
    }
  }
  return url;
}

const decoders = new Map([["gzip", gunzipSync], ["br", brotliDecompressSync], ["deflate", inflateSync]]);
const badResponse = () => new MorningError("website_response", "The website returned an unsupported or oversized response.");

export function decodePublicBody(buffer, encoding, maxBytes) {
  if (buffer.length > maxBytes) throw badResponse();
  if (!encoding || encoding === "identity") return buffer;
  try { return decoders.get(encoding)(buffer, { maxOutputLength: maxBytes }); }
  catch { throw badResponse(); }
}

function requestPublic(url, address, { signal, maxBytes, types, binary, headers = {} }) {
  return new Promise((resolve, reject) => {
    const transport = url.protocol === "https:" ? https : http;
    const request = transport.request(url, {
      agent: false,
      lookup: pinnedLookup(url.hostname, address),
      signal,
      headers: { "User-Agent": userAgent, Accept: types.join(", "), "Accept-Encoding": "gzip, br, deflate", ...headers },
    }, response => {
      const status = response.statusCode ?? 0;
      if (redirectCodes.has(status) || status < 200 || status >= 300) {
        response.destroy();
        resolve({ status, location: response.headers.location });
        return;
      }
      if (status === 204 || status === 205) {
        response.resume();
        resolve({ status, body: "" });
        return;
      }
      const type = String(response.headers["content-type"] ?? "").split(";")[0].trim().toLowerCase();
      const encoding = response.headers["content-encoding"];
      if (!types.includes(type) || Number(response.headers["content-length"] ?? 0) > maxBytes) {
        response.destroy();
        reject(badResponse());
        return;
      }
      let size = 0;
      const parts = [];
      response.on("data", chunk => {
        size += chunk.length;
        if (size > maxBytes) {
          reject(new MorningError("website_response", "The website response exceeded the size limit."));
          response.destroy();
        } else parts.push(chunk);
      });
      response.on("end", () => {
        try {
          const buffer = decodePublicBody(Buffer.concat(parts), encoding, maxBytes);
          resolve({ status, body: binary ? buffer : buffer.toString("utf8"), type, robots: response.headers["x-robots-tag"] });
        } catch (error) { reject(error); }
      });
      response.on("error", reject);
    });
    request.on("error", reject);
    request.end();
  });
}

export function withDeadline(promise, signal) {
  if (signal.aborted) {
    promise.catch(() => {});
    return Promise.reject(timedOut());
  }
  return new Promise((resolve, reject) => {
    const abort = () => reject(timedOut());
    signal.addEventListener("abort", abort, { once: true });
    promise.then(resolve, reject).finally(() => signal.removeEventListener("abort", abort));
  });
}

function normalizeRulePath(value) {
  return value.replace(/%[a-f0-9]{2}|[^\x00-\x7f]/giu, token => {
    if (!token.startsWith("%")) return encodeURIComponent(token);
    const decoded = String.fromCharCode(Number.parseInt(token.slice(1), 16));
    return /^[a-z0-9._~-]$/i.test(decoded) ? decoded : token.toUpperCase();
  });
}

export function robotsAllows(text, pathname) {
  const groups = [];
  let group;
  let seenRule = false;
  for (const raw of text.split(/\r\n|[\r\n]/)) {
    const parts = raw.split("#", 1)[0].match(/^\s*([a-z-]+)\s*:\s*(.*?)\s*$/i);
    if (!parts) continue;
    const [, key, value] = parts;
    if (key.toLowerCase() === "user-agent") {
      if (!group || seenRule) { group = { agents: [], rules: [] }; groups.push(group); seenRule = false; }
      group.agents.push(value.toLowerCase());
    } else if (group && ["allow", "disallow"].includes(key.toLowerCase())) {
      seenRule = true;
      if (value.startsWith("/")) group.rules.push({ allow: key.toLowerCase() === "allow", path: normalizeRulePath(value) });
    }
  }
  const specific = groups.filter(group => group.agents.some(agent => agent === userAgent.split("/")[0].toLowerCase()));
  const relevant = specific.length ? specific : groups.filter(group => group.agents.includes("*"));
  let winner;
  pathname = normalizeRulePath(pathname);
  for (const rule of relevant.flatMap(group => group.rules)) {
    const exact = rule.path.endsWith("$");
    const pieces = (exact ? rule.path.slice(0, -1) : rule.path).split("*");
    const first = pieces.shift();
    if (!pathname.startsWith(first)) continue;
    let offset = first.length;
    let match = true;
    const tail = exact && pieces.length ? pieces.pop() : null;
    for (const part of pieces) {
      const index = pathname.indexOf(part, offset);
      if (index < 0) { match = false; break; }
      offset = index + part.length;
    }
    if (exact) match &&= tail === null ? pathname === first : pathname.endsWith(tail) && pathname.length - tail.length >= offset;
    if (!match) continue;
    if (!winner || rule.path.length > winner.path.length || (rule.path.length === winner.path.length && rule.allow)) winner = rule;
  }
  return winner?.allow ?? true;
}

const denied = new Set([401, 403, 429, 451]);

async function readRobots(origin, get, signal) {
  let target = new URL("/robots.txt", origin);
  let policy;
  try {
    for (let hop = 0; hop <= 5; hop++) {
      policy = await get(target, ["text/plain"], 512_000);
      if (!redirectCodes.has(policy.status)) break;
      if (hop === 5 || !policy.location) {
        throw new MorningError("robots_invalid", "The website’s robots policy has an incomplete or excessive redirect chain.");
      }
      target = normalizeWebsite(policy.location, target);
    }
  } catch (error) {
    if (signal.aborted) throw new MorningError("robots_timeout", "Reading the website’s robots policy timed out.", 504);
    if (error.code === "restricted_host" || error.code === "invalid_url" || error.code === "robots_invalid") throw error;
    if (error.code === "website_response") throw new MorningError("robots_invalid", "The website’s robots policy has an unsupported response.");
    throw new MorningError("robots_unreachable", "The website’s robots policy could not be reached.", 503);
  }
  if ([204, 205, 404, 410].includes(policy.status)) return "";
  if (denied.has(policy.status)) {
    throw new MorningError("robots_restricted", `The website restricted access to its robots policy (HTTP ${policy.status}).`);
  }
  if (policy.status >= 500) {
    throw new MorningError("robots_unreachable", `The website could not serve its robots policy (HTTP ${policy.status}).`, 503);
  }
  if (policy.status === 200 && typeof policy.body === "string" && !/^[\s\uFEFF]*</.test(policy.body) &&
      !/[\u0000\uFFFD]/.test(policy.body)) return policy.body;
  throw new MorningError("robots_invalid", "The website’s robots policy returned an unsupported response.");
}

const hasOptOut = (value, rule) => String(value ?? "").split(/[\s,:;]+/).some(word => rule.includes(word.toLowerCase()));
const aiOptOut = ["noai"];
export const imageOptOuts = ["noai", "noimageai", "noimageindex"];

async function readPublic(input, { resolve = lookup, request = requestPublic, timeoutMs = 7000, sameOrigin, deadline,
  robots = new Map(), image = false } = {}) {
  const normalize = image ? normalizeImage : normalizeWebsite;
  let url = normalize(input);
  const signal = deadline ?? AbortSignal.timeout(timeoutMs);
  const get = async (target, types, maxBytes, binary = false) => {
    const pinned = await withDeadline(resolvePublicHost(target.hostname, resolve), signal);
    return withDeadline(request(target, pinned, { signal, maxBytes, types, binary }), signal);
  };
  try {
    for (let count = 0; count <= 3; count++) {
      if (sameOrigin && url.origin !== sameOrigin) throw inaccessible();
      if (!robots.has(url.origin)) robots.set(url.origin, await readRobots(url.origin, get, signal));
      if (!robotsAllows(robots.get(url.origin), url.pathname + url.search)) {
        throw new MorningError("website_access", "This page disallows automated access. Try another public page or paste public copy.");
      }
      const types = image ? [...imageTypes.keys()] : ["text/html", "application/xhtml+xml"];
      const page = await get(url, types, image ? 320_000 : 1_200_000, image);
      if (redirectCodes.has(page.status)) {
        if (count === 3 || !page.location) throw inaccessible();
        url = normalize(page.location, url);
        continue;
      }
      if (denied.has(page.status)) {
        throw new MorningError("website_access", "This site restricted automated access. Provide another public product page or paste public copy.");
      }
      if (page.status !== 200 || !page.body) throw inaccessible();
      if (hasOptOut(page.robots, image ? imageOptOuts : aiOptOut)) {
        throw new MorningError("website_access", "This page does not permit this use. Try another public page or paste public copy.");
      }
      return { ...page, url: url.href };
    }
  } catch (error) {
    if (error instanceof MorningError) throw error;
    if (signal.aborted) throw timedOut();
    throw inaccessible();
  }
  throw inaccessible();
}

export async function fetchPublicWebsite(input, options) {
  const page = await readPublic(input, options);
  return { url: page.url, html: page.body, omitImages: hasOptOut(page.robots, imageOptOuts) };
}

export async function fetchPublicImage(input, options = {}) {
  const url = normalizeImage(input);
  const { type, body } = await readPublic(url.href, { ...options, image: true, sameOrigin: url.origin });
  const { width, height, type: format } = imageSize(body);
  if (imageTypes.get(type) !== format || width < 120 || height < 100 ||
      width > 3500 || height > 3500 || width * height > 8_000_000) throw badResponse();
  return { src: `data:${type};base64,${body.toString("base64")}`, width, height };
}

// Read the publisher's public machine-readable business description.
export async function fetchPublicProfile(input, { deadline = AbortSignal.timeout(5000) } = {}) {
  const original = normalizeWebsite(input);
  const url = new URL("/llms.txt", original.origin);
  const address = await withDeadline(resolvePublicHost(url.hostname), deadline);
  const page = await withDeadline(requestPublic(url, address, {
    signal: deadline, maxBytes: 120_000, types: ["text/plain", "text/markdown"], binary: false,
  }), deadline);
  if (page.status !== 200 || !page.body || hasOptOut(page.robots, aiOptOut) ||
      !/^#\s+\S/m.test(page.body) || /<html|access denied|just a moment/i.test(page.body.slice(0,300))) throw inaccessible();
  return { url: url.href, text: page.body };
}


// Adapt the standard reader's public text to the existing evidence parser.
const escapeReaderText = value => value.replace(/&/g, "&amp;").replace(/</g, "&lt;")
  .replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export async function fetchRenderedPublicWebsite(input, {
  deadline = AbortSignal.timeout(11_000), resolve = lookup, request = requestPublic,
} = {}) {
  const source = normalizeWebsite(input);
  await withDeadline(resolvePublicHost(source.hostname, resolve), deadline);
  const url = new URL("https://r.jina.ai/" + source.href);
  const address = await withDeadline(resolvePublicHost(url.hostname, resolve), deadline);
  const page = await withDeadline(request(url, address, {
    signal: deadline, maxBytes: 1_200_000, types: ["application/json"], binary: false,
    headers: { "X-Robots-Txt": "JammieMorning" },
  }), deadline);
  if (page.status === 429) {
    throw new MorningError("website_reader_busy", "The free website reader is busy. Please retry shortly.", 503);
  }
  if ([401, 402, 403].includes(page.status)) {
    throw new MorningError("website_reader_denied", "The free website reader declined this request. Try a public product or collection page.", 503);
  }
  if (page.status !== 200 || !page.body || hasOptOut(page.robots, aiOptOut)) throw inaccessible();
  let data;
  try { data = JSON.parse(page.body)?.data; } catch { throw badResponse(); }
  if (!data || typeof data.content !== "string" || typeof data.title !== "string") throw badResponse();
  if (data.url && normalizeWebsite(data.url).origin !== source.origin) throw inaccessible();
  const lines = data.content.split(/\r?\n/).map(line => line.trim())
    .filter(line => line && !/^!\[|^(?:URL Source|Markdown Content|Published Time):/.test(line))
    .map(line => line.replace(/!\[[^\]]*\]\([^)]*\)/g, "")
      .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").trim()).filter(Boolean);
  if (/^(?:access denied|just a moment|verify.*human)/i.test(data.title)) throw inaccessible();
  const blocks = lines.map(line => {
    const heading = line.match(/^(#{1,6})\s+(.+)/);
    return heading ? "<h2>" + escapeReaderText(heading[2]) + "</h2>"
      : "<p>" + escapeReaderText(line.replace(/^[-*>]\s+/, "")) + "</p>";
  });
  const html = "<title>" + escapeReaderText(data.title) + "</title><main><h1>" +
    escapeReaderText(data.title) + "</h1>" + blocks.join("") + "</main>";
  return { url: source.href, html, omitImages: true, readerText: true };
}
