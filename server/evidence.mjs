import { MorningError } from "./public-site.mjs";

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

export function extractEvidence({ html, url }) {
  const page = html.replace(/<!--[\s\S]*?(?:-->|$)/g, " ")
    .replace(/<(script|style|noscript|template|svg|form|nav|footer)\b[^>]*>[\s\S]*?(?:<\/\1\s*>|$)/gi, " ")
    .replace(/<(div|section|p|span|aside)\b[^>]*(?:\shidden(?:[\s=>])|aria-hidden\s*=\s*["']true["'])[^>]*>[\s\S]*?<\/\1\s*>/gi, " ");
  const observations = [];
  const add = (label, text) => {
    const value = clean(text).slice(0, 300).trim();
    if (value.length < 4 || observations.some(item => item.text.toLowerCase() === value.toLowerCase())) return;
    if (/\b[\w.+-]+@[\w.-]+\.[a-z]{2,}\b/i.test(value) || /(?:\+?\d[\s().-]*){10,}/.test(value)) return;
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
  const substantial = observations.filter(item => item.label === "Visible copy" || item.label === "Page description" || item.label === "Visible heading");
  if (substantial.length < 2 || substantial.reduce((size, item) => size + item.text.length, 0) < 65) {
    throw new MorningError("insufficient_content", "There isn’t enough readable public copy to prepare a grounded brief. Try another product page or use sample mode.");
  }
  const candidate = brand || title.split(/\s[|–—-]\s/)[0];
  const name = candidate && candidate.length <= 100 && !candidate.includes("@") ? candidate : new URL(url).hostname;
  return { brand: name, sourceUrl: url, observations };
}
