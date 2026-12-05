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

function structuredMetadata(html) {
  const entries = [];
  for (const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
    if (attribute(match[1], "type") !== "application/ld+json" || match[2].length > 70_000) continue;
    try {
      const data = JSON.parse(match[2]);
      const records = Array.isArray(data) ? data : Array.isArray(data?.["@graph"]) ? data["@graph"] : [data];
      entries.push(...records.slice(0, 32));
      if (entries.length >= 64) break;
    } catch { continue; }
  }
  const type = item => [item?.["@type"]].flat().filter(value => typeof value === "string")
    .map(value => value.split("/").at(-1));
  return {
    product: entries.find(item => type(item).includes("Product")) ?? {},
    business: entries.find(item => type(item).some(value =>
      /^(Organization|Corporation|LocalBusiness|Restaurant|FoodEstablishment|Store|ClothingStore|HealthAndBeautyBusiness|Service|SoftwareApplication|WebApplication|Bakery|CafeOrCoffeeShop)$/.test(value))) ?? {},
  };
}

export function businessKind(evidence) {
  const kind = evidence.observations.filter(item => /category|description|copy|heading/i.test(item.label))
    .slice(0, 11).map(item => item.text).join(" ");
  if (/\b(restaurant|cafe|coffee shop|dining|takeaway|table reservation)\b/i.test(kind)) return "restaurant";
  if (/\b(software|saas|platform|dashboard|automation|integration|api)\b/i.test(kind)) return "software";
  if (evidence.observations.some(item => item.label === "Public product name") ||
      /\b(shop|skincare|clothing|apparel|bags|socks|roast|bean|ceramic|soap|shoes|storefront)\b/i.test(kind)) return "product";
  if (/\b(services?|consultation|appointment|studios?|salon|clinic|agency|classes|repair)\b/i.test(kind)) return "service";
  return "general";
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
  const { product, business } = structuredMetadata(html.replace(/<!--[\s\S]*?(?:-->|$)/g, " "));
  add("Public product name", product.name);
  add("Public product category", product.category);
  add("Public product description", product.description);
  add("Public business description", business.description);
  const type = [business["@type"]].flat().find(value => typeof value === "string" && !/^(Organization|Corporation)$/.test(value));
  add("Public business category", type?.split("/").at(-1).replace(/([a-z])([A-Z])/g, "$1 $2"));
  const offer = Array.isArray(product.offers) ? product.offers.find(item => item?.price != null) : product.offers;
  if ((typeof offer?.price === "number" || typeof offer?.price === "string") && /^\d{1,7}(?:\.\d{1,3})?$/.test(offer.price) &&
      typeof offer.priceCurrency === "string" && /^[A-Z]{3}$/.test(offer.priceCurrency)) {
    add("Public price", offer.priceCurrency + " " + offer.price);
  }
  const title = clean(page.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "");
  if (/^(?:just a moment|access denied|attention required|request blocked|verify you are human)(?:\b|$)/i.test(title)) {
    throw new MorningError("website_access", "The website presented an access challenge. Use another public page or founder-supplied information.");
  }
  let brand = "";
  for (const match of page.matchAll(/<meta\b[^>]*>/gi)) {
    const key = (attribute(match[0], "property") || attribute(match[0], "name")).toLowerCase();
    if (key === "og:site_name" && !brand) brand = attribute(match[0], "content");
    if (key === "og:title") add("Open Graph title", attribute(match[0], "content"));
    if (["description", "og:description"].includes(key)) add("Page description", attribute(match[0], "content"));
    if (["product:price:amount", "product:price:currency"].includes(key)) add(key.endsWith("amount") ? "Public price amount" : "Public price currency", attribute(match[0], "content"));
    if (observations.length >= 10) break;
  }
  if (title) add("Page title", title);
  for (const match of page.matchAll(/<(h[1-3]|p|li|button|a)\b[^>]*>([\s\S]*?)<\/\1\s*>/gi)) {
    const tag = match[1].toLowerCase();
    const value = clean(match[2]);
    if ((tag === "p" || tag === "li") && value.length < 36) continue;
    if (tag === "a" && !/\b(shop|buy|browse|view|discover|explore|order|get started|book|reserve|menu|contact|demo|request a quote)\b/i.test(value)) continue;
    if (tag === "a" && value.length > 65) continue;
    add(tag.startsWith("h") ? "Visible heading" : tag === "p" ? "Visible copy" : tag === "li" ? "Visible feature" : "Visible call to action", value);
    if (observations.length >= 16) break;
  }
  const substantial = observations.filter(item =>
    ["Visible copy", "Page description", "Visible heading", "Public product name", "Public product description", "Public business description", "Visible feature"].includes(item.label));
  if ((!substantial.some(item => /description|copy/.test(item.label) && item.text.length >= 100) && substantial.length < 2) || substantial.reduce((size, item) => size + item.text.length, 0) < 65) {
    throw new MorningError("insufficient_content", "There isn’t enough readable public copy to prepare a grounded brief. Try another product page or use sample mode.");
  }
  const candidate = brand || business.name || (typeof product.brand === "string" ? product.brand : product.brand?.name) || title.split(/\s[|–—-]\s/)[0];
  const name = typeof candidate === "string" && safeObservation(candidate) && candidate.length <= 100 ? safeObservation(candidate) : new URL(url).hostname;
  return { brand: name, sourceUrl: url, observations, sourceMode: "website" };
}

export function extractPastedEvidence(copy, { name, benefit } = {}) {
  const observations = copy.split(/[\r\n]+|(?<=[.!?])\s+(?=[A-Z])/)
    .flatMap(line => line.match(/.{1,290}(?:\s|$)|.{1,290}/g) ?? [])
    .map(safeObservation).filter(Boolean).slice(0, 10)
    .map((text, i) => ({ id: `E${i + 1}`, label: "Founder-supplied public copy", text }));
  if (observations.map(item => item.text).join(" ").length < 50) {
    throw new MorningError("insufficient_content", "Describe the business in at least 50 characters of public information without personal contact details.");
  }
  const publicName = typeof name === "string" ? safeObservation(name) : "";
  const publicBenefit = typeof benefit === "string" ? safeObservation(benefit) : "";
  if (publicBenefit) observations.push({ id: `E${observations.length + 1}`, label: "Founder-supplied main benefit", text: publicBenefit });
  return { brand: publicName || "Your business", sourceUrl: null, observations, sourceMode: "pasted" };
}

export async function retrieveEvidence(url, { readWebsite = fetchPublicWebsite, onExtract } = {}) {
  const deadline = AbortSignal.timeout(8_000);
  const robots = new Map();
  const page = await readWebsite(url, { deadline, robots });
  onExtract?.();
  try { return extractEvidence(page); }
  catch (error) {
    if (error.code !== "insufficient_content") throw error;
    const homepage = new URL(page.url);
    if (homepage.pathname !== "/") throw error;
    const markup = page.html.replace(/<(script|style|template)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, " ");
    const candidates = new Set();
    for (const match of markup.matchAll(/<a\b[^>]*>/gi)) {
      const link = attribute(match[0], "href");
      if (!link) continue;
      let target;
      try { target = normalizeWebsite(link, homepage); }
      catch { continue; }
      if (target.origin !== homepage.origin || !/\/(?:products?|shop|services?|menu|solutions?|pricing)(?:\/[^/]+)?\/?$/i.test(target.pathname)) continue;
      candidates.add(target.href);
      if (candidates.size === 2) break;
    }
    for (const candidate of candidates) {
      if (deadline.aborted) break;
      try {
        const detail = await readWebsite(candidate, { deadline, robots, sameOrigin: homepage.origin });
        return extractEvidence(detail);
      } catch (failure) {
        if (failure.code === "restricted_host" || failure.code === "invalid_url" || failure.code?.startsWith("robots_")) throw failure;
      }
    }
    throw error;
  }
}
