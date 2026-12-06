import { parse } from "parse5";
import { MorningError, fetchPublicProfile, fetchRenderedPublicWebsite, fetchPublicWebsite, fetchPublicImage, imageOptOuts, normalizeImage, normalizeWebsite, withDeadline } from "./public-site.mjs";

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
    if (/^(br|p|li|h[1-6])$/.test(child.tagName) || child.tagName === "span" &&
        /(?:^|\s)(?:reveal|split)-lines(?:\s|$)/.test(attr(child.parentNode, "class"))) text += " ";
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
    openingImage: entries.find(item => type(item).includes("ImageObject"))?.contentUrl,
    business: entries.find(item => type(item).some(value =>
      /^(Organization|Corporation|LocalBusiness|Restaurant|FoodEstablishment|Store|ClothingStore|HealthAndBeautyBusiness|Service|SoftwareApplication|WebApplication|Bakery|CafeOrCoffeeShop)$/.test(value))) ?? {},
  };
}

export function businessKind(evidence) {
  const kind = evidence.observations.filter(item => /category|description|copy|heading/i.test(item.label))
    .slice(0, 11).map(item => item.text).join(" ");
  if (evidence.observations.some(item => item.label === "Public product name" && item.sourceUrl)) return "product";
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

const actionWords = /\b(shop|buy|browse|view|discover|explore|order|get|try|sign up|book|reserve|menu|contact|demo|request|learn|see|join|start|download)\b/i;
const challenge = /^(?:just a moment|access denied|attention required|request blocked|verify (?:that )?you are human)(?:\b|$)/i;

function isAction(node) {
  if (!["a", "button"].includes(node.tagName)) return false;
  const value = textOf(node);
  const buttonLike = attr(node, "role") === "button" || /(?:^|[-_\s])(?:button|btn)(?=$|[-_\s])/i.test(attr(node, "class"));
  return value.length <= 80 && (buttonLike || actionWords.test(value)) && safeObservation(value);
}

function heroFrom(content, url) {
  const firstSection = content.find(node => ["section", "article"].includes(node.tagName));
  const firstSectionContent = firstSection ? [...walk(firstSection, skipContent)].slice(0, 65) : [];
  const heading = content.find(node => node.tagName === "h1" && safeObservation(textOf(node))) ??
    firstSectionContent.find(node => node.tagName === "h2" && safeObservation(textOf(node)));
  let region = heading?.parentNode;
  if (heading) {
    while (region && !["section", "article", "main", "body"].includes(region.tagName)) region = region.parentNode;
  } else {
    region = content.slice(0, 105).find(node => ["div", "section", "header"].includes(node.tagName) &&
      /(?:hero|masthead|full[-_]?bleed|billboard|banner)/i.test(attr(node, "class") + " " + attr(node, "id")) &&
      [...walk(node, skipContent)].slice(0, 100).some(isAction));
    if (!region) return null;
  }

  const inSection = region && (["section", "article"].includes(region.tagName) || !heading);
  const heroContent = inSection ? [...walk(region, skipContent)].filter(node => node.tagName).slice(0, heading ? undefined : 100) : content;
  const nearby = [];
  for (let i = heading ? heroContent.indexOf(heading) + 1 : 0; i < heroContent.length && nearby.length < 65; i++) {
    const node = heroContent[i];
    if (heading && /^h[1-3]$/.test(node.tagName)) break;
    nearby.push(node);
  }
  const actionNode = nearby.find(isAction);
  const action = actionNode && safeObservation(textOf(actionNode));
  const headline = heading && safeObservation(textOf(heading));
  const copy = nearby.filter(node => node.tagName === "p" ||
    /(?:subhead(?:ing)?|lead-copy|hero-copy)/i.test(attr(node, "class") + " " + attr(node, "id")))
    .map(textOf).map(safeObservation).find(Boolean);
  if (!headline && !copy) return null;
  return {
    copy: { ...(headline && { headline }), ...(copy && { copy }), ...(action && { cta: action }), sourceUrl: url },
    link: actionNode && attr(actionNode, "href"),
    media: (inSection ? heroContent : content).slice(0, 65).filter(node => node.tagName === "img" || node.tagName === "video"),
  };
}

function publishedImages({ metas, hero, product, openingImage, url }) {
  const candidates = [];
  const productPage = /\/(?:products?\/[^/]+|p\/[^/]+\/[^/]+)\/?$/i.test(new URL(url).pathname);
  const offerName = productPage ? (product.name || hero?.copy?.headline) : null;
  const seen = new Set();
  function add(raw, alt, label, name = offerName) {
    if (typeof raw !== "string" || !raw.trim() || candidates.length >= 4) return;
    try {
      const target = normalizeImage(raw, url);
      const filename = target.pathname.split("/").at(-1);
      if (!filename || /(?:favicon|\/icons?\/|\/logos?\/)/i.test(target.pathname) || /(?:icon|pixel|spacer|logo|placeholder)\b/i.test(filename) ||
          (/\.[a-z0-9]{2,5}$/i.test(filename) && !/\.(jpe?g|png|webp)$/i.test(filename))) return;
      const key = target.origin + target.pathname;
      if (seen.has(key)) return;
      seen.add(key);
      candidates.push({ url: target.href, alt: typeof alt === "string" ? safeObservation(alt) || "" : "", label,
        sourceUrl: url, ...(typeof name === "string" && { offerName: safeObservation(name) }) });
    } catch { /* An invalid URL is never requested. */ }
  }
  for (const node of hero?.media ?? []) {
    const alt = attr(node, "alt");
    if (/\b(icon|logo|arrow)\b/i.test(alt)) continue;
    const sources = node.parentNode?.tagName === "picture"
      ? [node, ...node.parentNode.childNodes.filter(child => child.tagName === "source")] : [node];
    const sets = sources.map(source => (attr(source, "srcset") || attr(source, "data-srcset")).trim()).filter(Boolean);
    const widths = sets.flatMap(set => [...set.matchAll(/(?:^|,\s*)(\S+)\s+(\d+)w(?=\s*(?:,|$))/g)])
      .filter(item => Number(item[2]) >= 320)
      .sort((a, b) => Math.abs(Number(a[2]) - 720) - Math.abs(Number(b[2]) - 720));
    const fallback = attr(node, "poster") || attr(node, "data-src") || attr(node, "src") || sets.find(set => !/\s/.test(set))?.split(/,(?=(?:https?:)?\/\/|\/[^/])/i)[0];
    for (const source of [widths[0]?.[1], fallback]) add(source, alt, "Image from page opening");
    if (candidates.length) break;
  }
  for (const item of [product.image].flat().slice(0, 2)) {
    add(typeof item === "string" ? item : item?.contentUrl ?? item?.url, product.name, "Product preview image", product.name);
  }
  for (const item of [openingImage].flat().slice(0, 2)) add(item, "", "Published editorial image");
  const imageAlt = metas.find(node => attr(node, "property") === "og:image:alt");
  const fallback = metas.filter(node => /^(og:image(?::secure_url)?|twitter:image)$/i.test(attr(node, "property") || attr(node, "name")));
  for (const node of fallback.sort((a, b) => Number(attr(b, "property") === "og:image:secure_url") - Number(attr(a, "property") === "og:image:secure_url"))) {
    add(attr(node, "content"), imageAlt && attr(imageAlt, "content"), product.name || productPage ? "Product preview image" : "Site preview image");
    if (candidates.length >= 2) break;
  }
  return candidates;
}

function productImageOnPage(content, url) {
  if (new URL(url).pathname !== "/") return null;
  for (const node of content) {
    if (node.tagName !== "img") continue;
    const alt = safeObservation(attr(node, "alt"));
    if (!alt || /\b(icon|logo|arrow|button)\b/i.test(alt)) continue;
    let link = node.parentNode;
    while (link && !["a", "section", "main", "body"].includes(link.tagName)) link = link.parentNode;
    if (link?.tagName !== "a") continue;
    try {
      const item = normalizeWebsite(attr(link, "href"), url);
      if (item.origin !== new URL(url).origin || !/\/products?\/[^/]+\/?$/i.test(item.pathname)) continue;
      const image = normalizeImage(attr(node, "src"), url);
      if (image.origin !== item.origin || !/\.(?:jpeg|jpg|png|webp)$/i.test(image.pathname)) continue;
      return { url: image.href, alt, label: "Product shown on the homepage", sourceUrl: url,
        offerName: alt.replace(/^\d+\s*(?:oz|g|ml)\s+/i, ""), role: "offer" };
    } catch { /* The product preview does not need an image to continue. */ }
  }
  return null;
}

function contentOf(document) {
  const body = document.childNodes.find(node => node.tagName === "html")?.childNodes.find(node => node.tagName === "body") ?? document;
  const main = [...walk(body, skipContent)].find(node => node.tagName === "main" || attr(node, "role") === "main");
  const skip = node => skipContent(node) || (!main && node.tagName === "header" && node.parentNode === body &&
    node.childNodes.some(child => child.tagName === "nav"));
  return [...walk(main ?? body, skip)].filter(node => node.tagName);
}

export function extractEvidence({ html, url, omitImages }, document = parse(html)) {
  const elements = [...walk(document)].filter(node => node.tagName);
  const metas = elements.filter(node => node.tagName === "meta");
  const title = textOf(elements.find(node => node.tagName === "title") ?? document.childNodes[0]);
  if (metas.some(node => /^(robots|jammie(?:morning)?)$/i.test(attr(node, "name")) &&
      /(?:^|[\s,;])noai(?:$|[\s,;])/i.test(attr(node, "content")))) {
    throw new MorningError("website_access", "This page does not permit AI use. Try another public page or use the sample brief.");
  }
  const content = contentOf(document);
  const opening = heroFrom(content, url);
  const hero = opening?.copy ?? null;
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
  const { product, business, openingImage } = structuredMetadata(elements);
  const imagesAllowed = !omitImages && !metas.some(node => /^(robots|jammie(?:morning)?)$/i.test(attr(node, "name")) &&
    attr(node, "content").toLowerCase().split(/[\s,;]+/).some(word => imageOptOuts.includes(word)));
  const imageCandidates = imagesAllowed ? publishedImages({ metas, hero: opening, product, openingImage, url }) : [];
  const homepageProduct = imagesAllowed ? productImageOnPage(content, url) : null;
  add("Public product name", product.name || homepageProduct?.offerName);
  if (!product.name && /\/products?\/[^/]+\/?$/i.test(new URL(url).pathname)) {
    add("Public product name", hero?.headline || title.split(/\s[|–—]\s/)[0]);
  }
  add("Public product category", product.category);
  add("Public product description", product.description);
  add("Public business description", business.description);
  for (const detail of [product.additionalProperty].flat().slice(0, 3)) {
    if (typeof detail?.name === "string" && typeof detail?.value === "string") {
      add("Public product detail", detail.name + " — " + detail.value);
    }
  }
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
  if (substantial.every(item => item.label === "Page description") ||
      (!substantial.some(item => /description|copy/.test(item.label) && item.text.length >= 100) && substantial.length < 2) || substantial.reduce((size, item) => size + item.text.length, 0) < 65) {
    throw new MorningError("insufficient_content", "There isn’t enough readable public copy to prepare a grounded brief. Try another product page or use sample mode.");
  }
  const candidate = brand || business.name || (typeof product.brand === "string" ? product.brand : product.brand?.name) || title.split(/\s[|–—-]\s/)[0];
  const name = typeof candidate === "string" && safeObservation(candidate) && candidate.length <= 100 ? safeObservation(candidate) : new URL(url).hostname;
  return { brand: name, sourceUrl: url, observations, hero, sourceMode: "website", imageCandidates, homepageProduct };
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

function pageKind(url) {
  if (/\/(?:products?\/[^/]+|p\/[^/]+\/[^/]+|(?:services?|solutions?|features)\/[^/]+)\/?$/i.test(url.pathname)) return "offer";
  if (/\/(?:gift-guide|subscribe|subscription|memberships?|pricing|menu|how-it-works|boutiques?|store-?locator|book(?:-an?)?-appointment)\/?$/i.test(url.pathname)) return "action";
  return "other";
}

const localeIndex = /^\/[a-z]{2}(?:[-_][a-z]{2})?\/$/i;

function relatedPages(document, homepage) {
  const candidates = new Map();
  const content = contentOf(document);
  const mainLinks = new Set(content.filter(node => node.tagName === "a"));
  const locale = localeIndex.test(homepage.pathname) ? homepage.pathname : "";
  const eligible = target => target.origin === homepage.origin && target.pathname !== homepage.pathname &&
    (!locale || target.pathname.startsWith(locale));
  const primaryLink = heroFrom(content, homepage.href)?.link;
  if (primaryLink && !primaryLink.startsWith("#")) {
    try {
      const target = normalizeWebsite(primaryLink, homepage);
      if (eligible(target) &&
          !/\/(?:terms|privacy|cookie|news|blog|stories|support)(?:[-/]|$)/i.test(target.pathname)) {
        const kind = pageKind(target);
        candidates.set(target.pathname.replace(/\/$/, ""), { url: target.href, score: 5, kind: kind === "other" && locale ? "collection" : kind });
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
    if (!eligible(target)) continue;
    let kind = pageKind(target);
    const section = locale && target.pathname.slice(locale.length).split("/")[0];
    if (kind === "other" && section && mainLinks.has(node) && /^(?:fashion|eyewear|fragrance(?:-beauty)?|makeup|skincare|watches|fine-jewellery|beauty|shop|collections)$/.test(section)) kind = "collection";
    const score = priority(target.pathname) || (kind === "offer" ? 4 : kind === "action" ? 3 : kind === "collection" ? 2 : 0);
    const key = target.pathname.replace(/\/$/, "");
    if (score && !candidates.has(key)) candidates.set(key, { url: target.href, score, kind });
  }
  return [...candidates.values()].sort((a, b) => b.score - a.score);
}

function includeDetail(home, detail) {
  const observations = [...home.observations];
  const existing = new Map(observations.map((item, index) => [item.text.toLowerCase(), index]));
  let added = 0;
  for (const item of detail.observations) {
    const match = existing.get(item.text.toLowerCase());
    if (match !== undefined) {
      if (item.label === "Public product name" && observations[match].label === "Visible heading") {
        observations[match] = { ...item, id: observations[match].id };
      }
    } else if (added < 9) {
      existing.set(item.text.toLowerCase(), observations.length);
      observations.push({ ...item, id: `E${observations.length + 1}` });
      added++;
    }
  }
  return { ...home, observations };
}

export async function retrieveEvidence(url, { readWebsite = fetchPublicWebsite, readImage = fetchPublicImage, readProfile = fetchPublicProfile, renderWebsite = fetchRenderedPublicWebsite,
  onExtract, enrichmentMs = 2800, mediaMs = 1500, deadline = AbortSignal.timeout(18_000) } = {}) {
  const robots = new Map();
  const read = (target, signal, sameOrigin) => withDeadline(
    Promise.resolve().then(() => readWebsite(target, { deadline: signal, robots, sameOrigin })), signal);
  let page;
  try { page = await read(url, AbortSignal.any([deadline, AbortSignal.timeout(5_000)])); }
  catch (originalError) {
    if (/does not permit/i.test(originalError.message) || !["website_access", "website_unavailable", "website_response"].includes(originalError.code)) throw originalError;
    const target = normalizeWebsite(url);
    if (target.pathname !== "/" && !localeIndex.test(target.pathname)) throw originalError;
    // Public category pages can remain readable when a regional landing page is denied.
    const candidates = ["about", "about-us", "products", "shop", "fashion"].map(path =>
      new URL(target.pathname.replace(/\/?$/, "/") + path + "/", target.origin).href);
    let recovered;
    try { recovered = await Promise.any([
      Promise.resolve().then(() => readProfile(target.href, { deadline })).then(profile => {
        const copy = profile.text.split(/\r?\n/).map(line => line.replace(/^>\s*/, "").trim())
          .filter(line => line.length >= 50 && !/^#|https?:|^[-*]\s*\[/.test(line)).slice(0, 10).join("\n");
        extractPastedEvidence(copy);
        return { profile };
      }),
      ...candidates.map(candidate => read(candidate, deadline, target.origin).then(result => {
        extractEvidence(result);
        return { page: result };
      })),
    ]); } catch { throw originalError; }
    if (recovered.page) page = recovered.page;
    else {
      const profile = recovered.profile;
      const heading = profile.text.match(/^#\s+(.+)$/m)?.[1];
      const copy = profile.text.split(/\r?\n/).map(line => line.replace(/^>\s*/, "").trim())
        .filter(line => line.length >= 50 && !/^#|https?:|^[-*]\s*\[/.test(line)).slice(0, 10).join("\n");
      const evidence = extractPastedEvidence(copy, { name: heading });
      return { ...evidence, sourceMode: "website", sourceUrl: profile.url,
        observations: evidence.observations.map(item => ({ ...item, label: "Published machine-readable description", sourceUrl: profile.url })),
        images: [], sources: [profile.url] };
    }
  }
  onExtract?.();
  let document = parse(page.html);
  let home, insufficient, renderError;
  try { home = extractEvidence(page, document); }
  catch (error) {
    if (error.code !== "insufficient_content") throw error;
    insufficient = error;
    try {
      const rendered = await withDeadline(Promise.resolve().then(() => renderWebsite(page.url, { deadline: AbortSignal.any([deadline, AbortSignal.timeout(11_000)]) })), deadline);
      const renderedDocument = parse(rendered.html);
      home = extractEvidence(rendered, renderedDocument);
      if (rendered.readerText) {
        home.hero = null;
        home.observations = home.observations.map(item => ({ ...item,
          label: item.label.startsWith("Visible") ? item.label.replace("Visible", "Published page") : item.label }));
      }
      document = renderedDocument;
    } catch (error) {
      if (error.code === "website_access") throw error;
      renderError = error;
    }
  }
  const homepage = new URL(page.url);
  const pages = home ? [home] : [];
  if (homepage.pathname === "/" || localeIndex.test(homepage.pathname)) {
    const available = relatedPages(document, homepage);
    const leading = available[0];
    const paired = leading && available.find(item => item.kind !== leading.kind && item.kind !== "other" && leading.kind !== "other");
    const queue = paired ? [leading, paired].sort((a, b) => Number(b.kind === "offer") - Number(a.kind === "offer")) : available.slice(0, 2);
    const relatedDeadline = home ? AbortSignal.any([deadline, AbortSignal.timeout(enrichmentMs)]) : deadline;
    for (const candidate of queue) {
      if (relatedDeadline.aborted) break;
      try {
        const detail = extractEvidence(await read(candidate.url, relatedDeadline, homepage.origin));
        if (pages.some(item => item.sourceUrl === detail.sourceUrl) || detail.sourceUrl === homepage.href) continue;
        pages.push(detail);
        if (!paired) break;
      } catch (error) {
        if (error.code === "website_access" || error.code === "restricted_host" || error.code === "invalid_url" || error.code?.startsWith("robots_")) {
          if (home) break;
          continue;
        }
      }
    }
  }
  if (!pages.length) {
    if (deadline.aborted) throw new MorningError("website_timeout", "Reading the website took too long. Try another public page or paste public copy.", 504);
    if (renderError instanceof MorningError && renderError.code !== "insufficient_content") throw renderError;
    throw insufficient;
  }
  const mediaDeadline = AbortSignal.any([deadline, AbortSignal.timeout(mediaMs)]);
  const detail = pages.slice(1).find(item => pageKind(new URL(item.sourceUrl)) === "offer") ??
    pages.slice(1).find(item => item.imageCandidates.length);
  const opening = pages[0].imageCandidates.map(image => ({ ...image, role: image.label === "Product preview image" && image.offerName ? "offer" : "opening" }));
  const offerImages = [
    ...(detail?.imageCandidates ?? []).map(image => ({ ...image, role: "offer" })),
    ...(pages[0].homepageProduct ? [pages[0].homepageProduct] : []),
  ].filter(image => !opening.some(asset => asset.url === image.url));
  const images = await Promise.all([opening, offerImages].map(async candidates => {
    for (const { url, ...candidate } of candidates.slice(0, 2)) {
      if (mediaDeadline.aborted) break;
      try {
        const preview = await withDeadline(Promise.resolve().then(() => readImage(url, { deadline: mediaDeadline, robots })), mediaDeadline);
        return { ...candidate, ...preview };
      } catch (error) {
        if (error.code === "website_access" || error.code?.startsWith("robots_")) break;
      }
    }
    return null;
  }));
  const [primary, ...details] = pages;
  const merged = details.reduce(includeDetail, primary);
  const { imageCandidates, homepageProduct, ...context } = merged;
  return { ...context, images: images.filter(Boolean), sources: pages.map(item => item.sourceUrl) };
}
