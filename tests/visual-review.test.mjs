import assert from "node:assert/strict";
import test from "node:test";
import { gzipSync } from "node:zlib";
import { extractEvidence, retrieveEvidence } from "../server/evidence.mjs";
import * as transport from "../server/public-site.mjs";
import { previewPlan } from "../creative-studio.mjs";
import { ruleBasedBrief } from "../server/rule-based-brief.mjs";

const url = "https://brand.example.com/";
const address = async () => [{ address: "93.184.216.34", family: 4 }];
const offer = "/products/evergreen";
const homepage = `<title>Brand Coffee</title><meta property="og:image" content="/social.jpg?v=123&amp;width=600">
<main><section class="hero-promo"><img src="/hero.jpg?width=600" alt="Gift collection"><p>Send a winter roast to someone who enjoys making coffee at home.</p><a href="/pages/gift-guide">Shop the gift guide</a></section>
<section><h2>Evergreen</h2><p>A dark roast with notes of baking spice and orange.</p><a href="${offer}">Shop Evergreen</a></section>
</main>`;

test("uses the actual first section as an introduction on an image-led homepage", () => {
  const e = extractEvidence({ html: homepage, url });
  assert.equal(e.hero.headline, undefined);
  assert.equal(e.hero.cta, "Shop the gift guide");
  assert.match(e.hero.copy, /winter roast/);
  assert.equal(e.imageCandidates[0].url, url + "hero.jpg?width=600");
});

test("reads the linked offer alongside a featured page and keeps image provenance", async () => {
  const fetched = [];
  const evidence = await retrieveEvidence(url, {
    readWebsite: async input => {
      fetched.push(input);
      if (input === url) return { url, html: homepage };
      const isOffer = input.endsWith(offer);
      const name = isOffer ? "Evergreen" : "Winter gift guide";
      return { url: input, html: `<title>${name}</title><meta property="og:image" content="/${isOffer ? "coffee" : "pack"}.jpg"><h1>${name}</h1>
        <p>${isOffer ? "Evergreen is a chocolate and orange roast for winter mornings." : "The gift guide covers several different options for coffee drinkers."}</p>` };
    },
    readImage: async () => ({ src: "data:image/jpeg;base64,AA==", width: 400, height: 300 }),
  });
  assert.equal(fetched.length, 3);
  assert.ok(evidence.observations.some(item => item.sourceUrl.endsWith(offer)));
  assert.deepEqual(evidence.images.map(image => image.sourceUrl), [url, new URL(offer, url).href]);
});

test("applies size limits to decoded content and preserves only specific public image parameters", () => {
  assert.equal(transport.decodePublicBody(gzipSync("Hello site"), "gzip", 64).toString(), "Hello site");
  assert.throws(() => transport.decodePublicBody(gzipSync("A".repeat(100)), "gzip", 64), { code: "website_response" });
  assert.equal(transport.normalizeImage("/cdn/store.jpg?width=600&token=secret&v=334&q=85", url).href,
    url + "cdn/store.jpg?width=600&v=334&q=85");
  assert.throws(() => transport.normalizeImage("https://127.0.0.1/image.jpg", url), { code: "invalid_url" });
});

test("honors the asset host’s robots policy before requesting a preview image", async () => {
  let calls = 0;
  await assert.rejects(transport.fetchPublicImage("https://assets.example.com/front.jpg", {
    resolve: address,
    request: async target => {
      calls++;
      assert.equal(target.pathname, "/robots.txt");
      return { status: 200, body: "User-agent: *\nDisallow: /\n" };
    },
  }), { code: "website_access" });
  assert.equal(calls, 1);
});

test("respects page media opt-outs without hiding the public text", () => {
  const result = extractEvidence({ html: homepage.replace("<main>", '<meta name="robots" content="noimageindex"><main>'), url });
  assert.deepEqual(result.imageCandidates, []);
  assert.match(result.hero.copy, /winter roast/);
});

test("offers two different website compositions and avoids mixing unrelated source calls to action", () => {
  const plan = previewPlan({
    id: "website",
    evidence: [
      { label: "Visible heading", text: "Join the Club", sourceUrl: url },
      { label: "Visible call to action", text: "Shop the gift guide", sourceUrl: url },
    ],
    deliverable: { headline: "Pick a roast for your mornings", supportingCopy: "Explore our regular deliveries.", cta: "See the coffees" },
  });
  assert.deepEqual(plan.options.map(item => item.layout), ["feature", "offer"]);
  assert.equal(plan.current.cta, undefined);
  assert.equal(plan.options[1].headline, plan.options[0].headline);
});

test("keeps an allowed homepage’s own product thumbnail when the linked product page declines access", async () => {
  const reads = [];
  const evidence = await retrieveEvidence(url, {
    readWebsite: async input => {
      reads.push(input);
      if (input !== url) throw new transport.MorningError("website_access", "fixture opt-out");
      return { url, html: homepage.replace("</main>", `<a href="${offer}"><img alt="Evergreen coffee" src="/evergreen.jpg?width=640"></a></main>`) };
    },
    readImage: async () => ({ src: "data:image/jpeg;base64,AA==", width: 600, height: 450 }),
  });
  assert.deepEqual(reads, [url, new URL(offer, url).href]);
  assert.deepEqual(evidence.sources, [url]);
  const asset = evidence.images.find(image => image.role === "offer");
  assert.equal(asset.alt, "Evergreen coffee");
  assert.equal(asset.sourceUrl, url);
  const draft = ruleBasedBrief(evidence);
  assert.doesNotMatch(draft.proposals[0].deliverable.cta, /gift guide/i);
  assert.match(draft.proposals[0].title, /Evergreen/);
});

test("reads linked editorial and action pages within a country storefront and captures responsive imagery", async () => {
  const homepage = "https://brand.example.com/in/";
  const collection = homepage + "fragrance/";
  const visit = homepage + "fragrance-beauty/boutiques/";
  const calls = [];
  const evidence = await retrieveEvidence(homepage, {
    readWebsite: async url => {
      calls.push(url);
      if (url === homepage) return { url, html: `<title>Perfume House</title><main><section>
        <picture><source data-srcset="https://images.example.com/asset/collection?width=640 640w"><img alt="Fragrance collection" src="/placeholder.svg"></picture>
        <h2>Fragrance</h2><p>Explore the house fragrances and visit a beauty advisor near you.</p><a href="${collection}">See more</a>
        </section><a href="${visit}">Find a boutique</a><a href="/us/products/foreign">Foreign store</a></main>` };
      const name = url === collection ? "Three fragrance formats" : "Book a fragrance consultation";
      return { url, html: `<title>Perfume House</title><h1>${name}</h1><p>Read about the different options before planning a visit.</p>` };
    },
    readImage: async url => {
      assert.equal(url, "https://images.example.com/asset/collection?width=640");
      return { src: "data:image/jpeg;base64,AA==", width: 640, height: 480 };
    },
  });
  assert.deepEqual(calls, [homepage, collection, visit]);
  assert.equal(evidence.images[0].alt, "Fragrance collection");
  assert.equal(evidence.images[0].sourceUrl, homepage);
});

test("an index description alone cannot produce three personalized recommendations", () => {
  assert.throws(() => extractEvidence({ url: "https://brand.example.com/in/", html:
    '<title>Store</title><meta name="description" content="Explore Store and discover the latest in accessories, eyewear, fragrances, cosmetics, timepieces and jewellery.">' }), { code: "insufficient_content" });
});

test("keeps CDN transform commas and skips a favicon advertised as a social preview", () => {
  const e = extractEvidence({ url: "https://brand.example.com/in/fragrance/", html: `
    <title>Perfume House</title>
    <meta property="og:image" content="/assets/favicon/192x192.png">
    <main><section><picture>
      <source srcset="https://images.example.com/c_limit,w_320/crop,q_auto/bottle.jpg 320w,https://images.example.com/c_limit,w_768/crop,q_auto/bottle.jpg 768w">
      <img alt="Bottle against a snowy backdrop" src="/placeholder.svg">
    </picture><h1>Holiday fragrance selection</h1>
    <p>The first winter-inspired eau from the house fragrance collection.</p></section></main>` });
  assert.deepEqual(e.imageCandidates.map(item => item.url), [
    "https://images.example.com/c_limit,w_768/crop,q_auto/bottle.jpg",
  ]);
});

test("uses a cited scent note and differentiates a fragrance feature from a bag demonstration", () => {
  const fragrance = extractEvidence({ url: "https://brand.example.com/in/fragrance/", html: `
    <title>Perfume House</title><h1>The fragrance collection</h1>
    <p>The first winter-inspired eau from the collection has a warm, woody scent.</p><p>Discover the holiday fragrance selection.</p>` });
  const bag = extractEvidence({ url: "https://brand.example.com/products/weekender/", html: `
    <title>Pack Shop</title><h1>Weekender</h1><p>A day pack with a removable laptop sleeve and front pocket for keys.</p>` });
  const [perfumeAd, perfumePage, perfumeCampaign] = ruleBasedBrief(fragrance).proposals;
  const [bagAd, bagPage] = ruleBasedBrief(bag).proposals;
  assert.match(perfumeAd.title, /scent note/);
  assert.match(perfumeAd.evidence[0].text, /winter-inspired/);
  assert.match(perfumePage.action, /beside|under each featured bottle/);
  assert.match(perfumeCampaign.deliverable.variations[1].format, /Gift-selection email/);
  assert.match(bagAd.title, /two ways to pack/);
  assert.doesNotMatch(bagPage.action, /scent|bottle/);
  assert.ok(!perfumeAd.deliverable.copy.includes(perfumeAd.evidence[0].text));
});
