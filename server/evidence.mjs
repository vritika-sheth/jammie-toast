import { parse } from "parse5";
import { MorningError, fetchPublicWebsite, normalizeWebsite, withDeadline } from "./public-site.mjs";

const attr = (node, name) => node.attrs?.find(item => item.name === name)?.value ?? "";
const excluded = new Set(["script", "style", "noscript", "template", "svg", "form", "nav", "footer", "aside", "dialog", "iframe"]);
const isHidden = node => node.attrs?.some(item => item.name === "hidden" || item.name === "inert") ||
  attr(node, "aria-hidden").toLowerCase() === "true" ||
  /(?:^|;)\s*(?:display\s*:\s*none|visibility\s*:\s*hidden)\b/i.test(attr(node, "style"));

function* walk(root, skip = () => false) {
  const stack = [root];
  while (stack.length) {
    const node = stack.pop();
    if (skip(node)) continue;
    yield node;
    const children = node.childNodes ?? [];
    for (let index = children.length - 1; index >= 0; index--) stack.push(children[index]);
  }
}

const skipContent = node => excluded.has(node.tagName) || isHidden(node);
const compact = value => value.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, " ").replace(/\s+/g, " ").trim();
function textOf(node) {
  let text = "";
  for (const child of walk(node, skipContent)) {
    if (child.nodeName === "#text") text += child.value;
    if (child.tagName === "br") text += " ";
    if (text.length >= 1000) break;
  }
  return compact(text);
}

function structuredMetadata(elements) {
  const entries = [];
  for (const node of elements) {
    const source = node.childNodes?.[0]?.value;
    if (node.tagName !== "script" || attr(node, "type") !== "application/ld+json" || !source || source.length > 70_000) continue;
    try {
      const data = JSON.parse(source);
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
      /\b(shop|skincare|clothing|apparel|bags|backpacks?|day packs?|socks|roast|bean|ceramic|soap|shoes|earbuds|smartphones?|storefront)\b/i.test(kind)) return "product";
  if (/\b(services?|consultation|appointment|studios?|salon|clinic|agency|classes|repair)\b/i.test(kind)) return "service";
  return "general";
}

function safeObservation(text) {
  const value = compact(text.replace(/<[^>]*>/g, " "));
  if (value.length < 4 || /\b[\w.+-]+@[\w.-]+\.[a-z]{2,}\b/i.test(value) || /(?:\+?\d[\s().-]*){10,}/.test(value)) return "";
  if (value.length <= 300) return value;
  const prefix = value.slice(0, 297);
  const sentence = [...prefix.matchAll(/[.!?](?=\s|$)/g)].at(-1)?.index ?? 0;
  if (sentence >= 155) return prefix.slice(0, sentence + 1);
  const word = prefix.lastIndexOf(" ");
  return prefix.slice(0, word >= 155 ? word : prefix.length) + "…";
}

const actionWords = /\b(shop|buy|browse|view|discover|explore|order|get started|try|sign up|book|reserve|menu|contact|demo|request|learn|see|join|start|download)\b/i;
const challenge = /^(?:just a moment|access denied|attention required|request blocked|verify (?:that )?you are human)(?:\b|$)/i;

function heroFrom(content, url) {
  const heading = content.find(node => node.tagName === "h1" && safeObservation(textOf(node)));
  if (!heading) return null;
  let region = heading.parentNode;
  while (region && !["section", "article", "main", "body"].includes(region.tagName)) region = region.parentNode;
  const heroContent = region && ["section", "article"].includes(region.tagName)
    ? [...walk(region, skipContent)].filter(node => node.tagName) : content;
  const nearby = [];
  for (let i = heroContent.indexOf(heading) + 1; i < heroContent.length && nearby.length < 45; i++) {
    const node = heroContent[i];
    if (/^h[1-3]$/.test(node.tagName)) break;
    nearby.push(node);
  }
  const actionNode = nearby.find(node => {
    if (!["a", "button"].includes(node.tagName)) return false;
    const value = textOf(node);
    const buttonLike = attr(node, "role") === "button" || /(?:^|[-_\s])(?:button|btn)(?=$|[-_\s])/i.test(attr(node, "class"));
    return value.length <= 80 && (buttonLike || actionWords.test(value)) && safeObservation(value);
  });
  const action = actionNode && safeObservation(textOf(actionNode));
  const copy = nearby.filter(node => node.tagName === "p").map(textOf).map(safeObservation).find(Boolean);
  return {
    copy: { headline: safeObservation(textOf(heading)), ...(copy && { copy }), ...(action && { cta: action }), sourceUrl: url },
    link: actionNode && attr(actionNode, "href"),
  };
}

function contentOf(document) {
  const body = document.childNodes.find(node => node.tagName === "html")?.childNodes.find(node => node.tagName === "body") ?? document;
  const main = [...walk(body, skipContent)].find(node => node.tagName === "main" || attr(node, "role") === "main");
  const skip = node => skipContent(node) || (!main && node.tagName === "header" && node.parentNode === body &&
    node.childNodes.some(child => child.tagName === "nav"));
  return [...walk(main ?? body, skip)].filter(node => node.tagName);
}

export function extractEvidence({ html, url }, document = parse(html)) {
  const elements = [...walk(document)].filter(node => node.tagName);
  const metas = elements.filter(node => node.tagName === "meta");
  const title = textOf(elements.find(node => node.tagName === "title") ?? document.childNodes[0]);
  if (metas.some(node => /^(robots|jammie(?:morning)?)$/i.test(attr(node, "name")) &&
      /(?:^|[\s,;])noai(?:$|[\s,;])/i.test(attr(node, "content")))) {
    throw new MorningError("website_access", "This page does not permit AI use. Try another public page or use the sample brief.");
  }
  const content = contentOf(document);
  const hero = heroFrom(content, url)?.copy ?? null;
  if (challenge.test(title) || challenge.test(hero?.headline || "")) {
    throw new MorningError("website_access", "The website presented an access challenge. Use another public page or founder-supplied information.");
  }
  const observations = [];
  const seen = new Set();
  const add = (label, text) => {
    if (typeof text !== "string") return;
    const value = safeObservation(text);
    if (!value || seen.has(value.toLowerCase())) return;
    seen.add(value.toLowerCase());
    observations.push({ id: `E${observations.length + 1}`, label, text: value, sourceUrl: url });
  };
  const { product, business } = structuredMetadata(elements);
  add("Public product name", product.name);
  if (!product.name && /\/products?\/[^/]+\/?$/i.test(new URL(url).pathname)) {
    add("Public product name", hero?.headline || title.split(/\s[|–—]\s/)[0]);
  }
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
  let brand = "";
  for (const node of metas) {
    const key = (attr(node, "property") || attr(node, "name")).toLowerCase();
    if (key === "og:site_name" && !brand) brand = attr(node, "content");
    if (key === "og:title" && observations.length < 9) add("Open Graph title", attr(node, "content"));
    if (["description", "og:description"].includes(key) && observations.length < 9) add("Page description", attr(node, "content"));
    if (["product:price:amount", "product:price:currency"].includes(key) && observations.length < 9) {
      add(key.endsWith("amount") ? "Public price amount" : "Public price currency", attr(node, "content"));
    }
  }
  add("Visible heading", hero?.headline);
  add("Visible copy", hero?.copy);
  add("Visible call to action", hero?.cta);
  for (const node of content) {
    const tag = node.tagName;
    if (!/^(h[1-3]|p|li|button|a)$/.test(tag)) continue;
    const value = textOf(node);
    if ((tag === "p" || tag === "li") && value.length < 30) continue;
    if (["a", "button"].includes(tag) && (value.length > 80 || !actionWords.test(value))) continue;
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
  return { brand: name, sourceUrl: url, observations, hero, sourceMode: "website" };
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

function priority(pathname) {
  if (/\/(?:products?|services?|solutions?|features)\/[^/]+\/?$/i.test(pathname)) return 4;
  if (/\/(?:product|features|how-it-works|pricing|menu)\/?$/i.test(pathname)) return 3;
  if (/\/(?:products|shop|services|solutions|collections)(?:\/[^/]+)?\/?$/i.test(pathname)) return 2;
  if (/\/(?:about|about-us)\/?$/i.test(pathname)) return 1;
  return 0;
}

function relatedPages(document, homepage) {
  const candidates = new Map();
  const primaryLink = heroFrom(contentOf(document), homepage.href)?.link;
  if (primaryLink && !primaryLink.startsWith("#")) {
    try {
      const target = normalizeWebsite(primaryLink, homepage);
      if (target.origin === homepage.origin && target.pathname !== "/" &&
          !/\/(?:terms|privacy|cookie|news|blog|stories|support)(?:[-/]|$)/i.test(target.pathname)) {
        candidates.set(target.pathname.replace(/\/$/, ""), { url: target.href, score: 5 });
      }
    } catch { /* A malformed or restricted CTA is not an evidence source. */ }
  }
  for (const node of walk(document, node => isHidden(node) || ["form", "script", "footer", "aside"].includes(node.tagName))) {
    if (node.tagName !== "a") continue;
    const href = attr(node, "href");
    if (!href || href.startsWith("#")) continue;
    let target;
    try { target = normalizeWebsite(href, homepage); }
    catch { continue; }
    if (target.origin !== homepage.origin) continue;
    const score = priority(target.pathname);
    const key = target.pathname.replace(/\/$/, "");
    if (score && !candidates.has(key)) candidates.set(key, { url: target.href, score });
  }
  return [...candidates.values()].sort((a, b) => b.score - a.score).slice(0, 2);
}

function includeDetail(home, detail) {
  const seen = new Set(home.observations.map(item => item.text.toLowerCase()));
  const additions = detail.observations.filter(item => !seen.has(item.text.toLowerCase()))
    .slice(0, 7).map((item, index) => ({ ...item, id: `E${home.observations.length + index + 1}` }));
  return { ...home, observations: [...home.observations, ...additions] };
}

export async function retrieveEvidence(url, { readWebsite = fetchPublicWebsite, onExtract, enrichmentMs = 2600,
  deadline = AbortSignal.timeout(8_000) } = {}) {
  const robots = new Map();
  const read = (target, signal, sameOrigin) => withDeadline(
    Promise.resolve().then(() => readWebsite(target, { deadline: signal, robots, sameOrigin })), signal);
  const page = await read(url, deadline);
  onExtract?.();
  const document = parse(page.html);
  let home, insufficient;
  try { home = extractEvidence(page, document); }
  catch (error) {
    if (error.code !== "insufficient_content") throw error;
    insufficient = error;
  }
  const homepage = new URL(page.url);
  if (homepage.pathname === "/") {
    const relatedDeadline = home ? AbortSignal.any([deadline, AbortSignal.timeout(enrichmentMs)]) : deadline;
    for (const candidate of relatedPages(document, homepage)) {
      if (relatedDeadline.aborted) break;
      try {
        const detail = extractEvidence(await read(candidate.url, relatedDeadline, homepage.origin));
        if (detail.sourceUrl === homepage.href) continue;
        return home ? includeDetail(home, detail) : detail;
      } catch (error) {
        if (error.code === "website_access" || error.code === "restricted_host" || error.code === "invalid_url" || error.code?.startsWith("robots_")) {
          if (home) break;
          throw error;
        }
      }
    }
  }
  if (home) return home;
  if (deadline.aborted) throw new MorningError("website_timeout", "Reading the website took too long. Try another public page or paste public copy.", 504);
  throw insufficient;
}
