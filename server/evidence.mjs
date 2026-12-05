import { MorningError, fetchPublicWebsite, normalizeWebsite } from "./public-site.mjs";

const entities = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", rsquo: "’", lsquo: "‘", ndash: "–", mdash: "—" };
const clean = value => value.replace(/<[^>]*>/g, " ").replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (whole, key) => {
  if (key.startsWith("#")) {
    const hex = key[1].toLowerCase() === "x";
    const code = Number.parseInt(key.slice(hex ? 2 : 1), hex ? 16 : 10);
    return code > 31 && code <= 0x10ffff ? String.fromCodePoint(code) : " ";
  }
  return entities[key.toLowerCase()] ?? whole;
}).replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();

function attribute(tag, key) {
  const match = tag.match(new RegExp(`\\s${key}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i"));
  return match ? clean(match[1] ?? match[2] ?? match[3]) : "";
}

function productMetadata(html) {
  for (const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
    if (attribute(match[1], "type") !== "application/ld+json" || match[2].length > 70_000) continue;
    let data;
    try { data = JSON.parse(match[2]); }
    catch { continue; }
    const entries = Array.isArray(data) ? data : Array.isArray(data?.["@graph"]) ? data["@graph"] : [data];
    const product = entries.slice(0, 32).find(item => [item?.["@type"]].flat().includes("Product"));
    if (product) return product;
  }
  return {};
}

function safeObservation(text) {
  const value = clean(text).slice(0, 300).trim();
  if (value.length < 4 || /\b[\w.+-]+@[\w.-]+\.[a-z]{2,}\b/i.test(value) || /(?:\+?\d[\s().-]*){10,}/.test(value)) return "";
  return value;
}

export function extractEvidence({ html, url }) {
  const page = html.replace(/<!--[\s\S]*?(?:-->|$)/g, " ")
    .replace(/<(script|style|noscript|template|svg|form|nav|footer)\b[^>]*>[\s\S]*?(?:<\/\1\s*>|$)/gi, " ")
    .replace(/<(div|section|p|span|aside)\b[^>]*(?:\shidden(?:[\s=>])|aria-hidden\s*=\s*["']true["'])[^>]*>[\s\S]*?<\/\1\s*>/gi, " ");
  const inaccessible = [...page.matchAll(/<meta\b[^>]*>/gi)].some(([tag]) =>
    /^(robots|jammie(?:morning)?)$/i.test(attribute(tag, "name")) &&
    /(?:^|[\s,])noai(?:$|[\s,])/i.test(attribute(tag, "content")));
  if (inaccessible) throw new MorningError("website_access", "This page does not permit AI use. Try another public page or use the sample brief.");
  const observations = [];
  const add = (label, text) => {
    if (typeof text !== "string") return;
    const value = safeObservation(text);
    if (!value || observations.some(item => item.text.toLowerCase() === value.toLowerCase())) return;
    observations.push({ id: `E${observations.length + 1}`, label, text: value });
  };
  const title = clean(page.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "");
  let brand = "";
  for (const match of page.matchAll(/<meta\b[^>]*>/gi)) {
    const key = (attribute(match[0], "property") || attribute(match[0], "name")).toLowerCase();
    if (key === "og:site_name" && !brand) brand = attribute(match[0], "content");
    if (["description", "og:description"].includes(key)) add("Page description", attribute(match[0], "content"));
    if (["product:price:amount", "product:price:currency"].includes(key)) add(key.endsWith("amount") ? "Public price amount" : "Public price currency", attribute(match[0], "content"));
    if (observations.length >= 4) break;
  }
  const product = productMetadata(html);
  add("Public product name", product.name);
  add("Public product category", product.category);
  add("Public product description", product.description);
  if (title) add("Page title", title);
  for (const match of page.matchAll(/<(h[1-3]|p|button|a)\b[^>]*>([\s\S]*?)<\/\1\s*>/gi)) {
    const tag = match[1].toLowerCase();
    const value = clean(match[2]);
    if (tag === "p" && value.length < 36) continue;
    if (tag === "a" && !/\b(shop|buy|browse|view|discover|explore|order|get started)\b/i.test(value)) continue;
    if (tag === "a" && value.length > 65) continue;
    add(tag.startsWith("h") ? "Visible heading" : tag === "p" ? "Visible copy" : "Visible call to action", value);
    if (observations.length >= 16) break;
  }
  const substantial = observations.filter(item =>
    ["Visible copy", "Page description", "Visible heading", "Public product name", "Public product description"].includes(item.label));
  if (substantial.length < 2 || substantial.reduce((size, item) => size + item.text.length, 0) < 65) {
    throw new MorningError("insufficient_content", "There isn’t enough readable public copy to prepare a grounded brief. Try another product page or use sample mode.");
  }
  const candidate = brand || (typeof product.brand === "string" ? product.brand : product.brand?.name) || title.split(/\s[|–—-]\s/)[0];
  const name = typeof candidate === "string" && safeObservation(candidate) && candidate.length <= 100 ? safeObservation(candidate) : new URL(url).hostname;
  return { brand: name, sourceUrl: url, observations, sourceMode: "website" };
}

export function extractPastedEvidence(copy) {
  const observations = copy.split(/[\r\n]+|(?<=[.!?])\s+(?=[A-Z])/)
    .flatMap(line => line.match(/.{1,290}(?:\s|$)|.{1,290}/g) ?? [])
    .map(safeObservation).filter(Boolean).slice(0, 10)
    .map((text, i) => ({ id: `E${i + 1}`, label: "Founder-supplied public copy", text }));
  if (observations.map(item => item.text).join(" ").length < 80) {
    throw new MorningError("insufficient_content", "Paste at least 80 characters of public product copy without personal contact information.");
  }
  return { brand: "Your pasted brief", sourceUrl: null, observations, sourceMode: "pasted" };
}

export async function retrieveEvidence(url, { readWebsite = fetchPublicWebsite, onExtract } = {}) {
  const deadline = AbortSignal.timeout(8_000);
  const page = await readWebsite(url, { deadline });
  onExtract?.();
  try { return extractEvidence(page); }
  catch (error) {
    if (error.code !== "insufficient_content") throw error;
    const homepage = new URL(page.url);
    if (homepage.pathname !== "/") throw error;
    const markup = page.html.replace(/<(script|style|template)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, " ");
    for (const match of markup.matchAll(/<a\b[^>]*>/gi)) {
      const link = attribute(match[0], "href");
      if (!link) continue;
      let target;
      try { target = normalizeWebsite(link, homepage); }
      catch { continue; }
      if (target.origin !== homepage.origin || !/\/(products?|shop)\/[^/]+\/?$/i.test(target.pathname)) continue;
      const product = await readWebsite(target.href, { deadline, sameOrigin: homepage.origin });
      return extractEvidence(product);
    }
    throw error;
  }
}
