import { lookup } from "node:dns/promises";
import http from "node:http";
import https from "node:https";
import { isIP } from "node:net";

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

function requestPublic(url, address, { signal, maxBytes, types }) {
  return new Promise((resolve, reject) => {
    const transport = url.protocol === "https:" ? https : http;
    const request = transport.request(url, {
      agent: false,
      lookup: pinnedLookup(url.hostname, address),
      signal,
      headers: { "User-Agent": userAgent, Accept: types.join(", "), "Accept-Encoding": "identity" },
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
      if (!types.includes(type) || (encoding && encoding !== "identity") ||
          Number(response.headers["content-length"] ?? 0) > maxBytes) {
        response.destroy();
        reject(new MorningError("website_response", "The website returned an unsupported or oversized response."));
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
      response.on("end", () => resolve({ status, body: Buffer.concat(parts).toString("utf8"), robots: response.headers["x-robots-tag"] }));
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

export async function fetchPublicWebsite(input, { resolve = lookup, request = requestPublic, timeoutMs = 7000, sameOrigin, deadline, robots = new Map() } = {}) {
  let url = normalizeWebsite(input);
  const signal = deadline ?? AbortSignal.timeout(timeoutMs);
  const get = async (target, types, maxBytes) => {
    const pinned = await withDeadline(resolvePublicHost(target.hostname, resolve), signal);
    return withDeadline(request(target, pinned, { signal, maxBytes, types }), signal);
  };
  try {
    for (let count = 0; count <= 3; count++) {
      if (sameOrigin && url.origin !== sameOrigin) throw inaccessible();
      if (!robots.has(url.origin)) robots.set(url.origin, await readRobots(url.origin, get, signal));
      if (!robotsAllows(robots.get(url.origin), url.pathname)) {
        throw new MorningError("website_access", "This page disallows automated access. Try another public page or use the sample brief.");
      }
      const page = await get(url, ["text/html", "application/xhtml+xml"], 600_000);
      if (redirectCodes.has(page.status)) {
        if (count === 3 || !page.location) throw inaccessible();
        url = normalizeWebsite(page.location, url);
        continue;
      }
      if (denied.has(page.status)) {
        throw new MorningError("website_access", "This site restricted automated access. Provide another public product page or paste public copy.");
      }
      if (page.status !== 200 || !page.body) throw inaccessible();
      if (/(?:^|[\s,:;])noai(?:$|[\s,;])/i.test(String(page.robots ?? ""))) {
        throw new MorningError("website_access", "This page does not permit AI use. Try another public page or use the sample brief.");
      }
      return { url: url.href, html: page.body };
    }
  } catch (error) {
    if (error instanceof MorningError) throw error;
    if (signal.aborted) throw timedOut();
    throw inaccessible();
  }
  throw inaccessible();
}
