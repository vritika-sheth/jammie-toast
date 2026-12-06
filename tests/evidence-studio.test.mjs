import assert from "node:assert/strict";
import test from "node:test";
import { extractEvidence, retrieveEvidence } from "../server/evidence.mjs";
import { validateBrief } from "../server/generate-brief.mjs";
import { ruleBasedBrief } from "../server/rule-based-brief.mjs";
import { previewPlan } from "../creative-studio.mjs";
import { generated, html, publicUrl } from "./morning-fixtures.mjs";

test("extracts the first main hero with its own wording, excluding banners and hidden copy", () => {
  const result = extractEvidence({ url: publicUrl, html: `
    <title>Field Kit</title><header><h1>Site menu</h1><a href="/account">Sign in</a></header>
    <main><section><div hidden><h1>Secret banner</h1></div>
    <h1>One pack for weekdays.</h1>
    <p>Slide out the laptop sleeve when you need a lighter pack.</p>
    <a href="/products/weekender">Shop day packs</a></section>
    <section><h2>Our materials</h2><p>Other information from farther down the page.</p></section></main>` });
  assert.deepEqual(result.hero, {
    headline: "One pack for weekdays.",
    copy: "Slide out the laptop sleeve when you need a lighter pack.",
    cta: "Shop day packs",
    sourceUrl: publicUrl,
  });
  assert.ok(result.observations.every(item => item.sourceUrl === publicUrl));
  assert.ok(!result.observations.some(item => item.text.includes("Secret banner")));
});

test("supplements a usable homepage with the highest-priority same-origin product, deduplicating and preserving citations", async () => {
  const productUrl = new URL("/products/weekender", publicUrl).href;
  const calls = [];
  const source = await retrieveEvidence(publicUrl, { readWebsite: async (url, options) => {
    calls.push({ url, ...options });
    if (url === publicUrl) return { url, html: html + `
      <a href="/about">About</a><a href="/shop">All products</a>
      <a href="https://unrelated.example.com/products/demo">Outside product</a>
      <a href="/products/weekender?campaign=ignore">Weekender pack</a>
      <a href="/products/weekender/">Weekender pack again</a>` };
    assert.equal(url, productUrl);
    return { url, html: `<title>Weekender Pack</title><main><h1>One pack for weekdays.</h1>
      <p>The Weekender has a removable laptop sleeve and a separate pocket for keys.</p></main>` };
  } });
  assert.deepEqual(calls.map(call => call.url), [publicUrl, productUrl]);
  assert.equal(calls[1].sameOrigin, new URL(publicUrl).origin);
  assert.equal(calls[0].robots, calls[1].robots);
  assert.equal(source.hero.sourceUrl, publicUrl);
  assert.equal(source.observations.filter(item => item.text === "One pack for weekdays.").length, 1);
  const detail = source.observations.find(item => item.text.includes("separate pocket"));
  const output = generated();
  output.advertising.evidenceIds = [detail.id];
  const brief = validateBrief(output, source);
  assert.equal(brief.proposals[0].evidence[0].sourceUrl, productUrl);
  assert.equal(brief.hero.headline, "One pack for weekdays.");
});

test("keeps a readable homepage if an optional page stalls or restricts access", async () => {
  const source = await retrieveEvidence(publicUrl, {
    enrichmentMs: 25,
    readWebsite: async url => url === publicUrl
      ? { url, html: html + '<a href="/products/weekender">Weekender pack</a>' }
      : new Promise(() => {}),
  });
  assert.equal(source.sourceUrl, publicUrl);
  assert.equal(source.hero.headline, "One pack for weekdays.");
});

test("a rejected homepage never results in discovery of another page", async () => {
  let calls = 0;
  await assert.rejects(retrieveEvidence(publicUrl, { readWebsite: async () => {
    calls++;
    return { url: publicUrl, html: '<title>Just a moment</title><a href="/products/pack">Pack</a>' };
  } }), { code: "website_access" });
  assert.equal(calls, 1);
});

test("each fallback opportunity keeps a measurable test and actual prepared format", () => {
  const evidence = extractEvidence({ url: publicUrl, html });
  const brief = ruleBasedBrief(evidence);
  assert.ok(brief.proposals.every(item => item.metric && item.action && item.evidence.length));
  assert.equal(new Set(brief.proposals.map(item => item.metric)).size, 3);
  const ad = brief.proposals.find(item => item.id === "advertising");
  const treatment = previewPlan(ad);
  assert.equal(treatment.options.find(option => option.value === "square").copy, ad.deliverable.copy);
});

test("rejects apparent invented offers in provider copy while retaining actual cited offers", () => {
  const source = extractEvidence({ url: publicUrl, html });
  const output = generated();
  output.advertising.deliverable.copy += " Use promo code PACK20 for 20% off.";
  assert.throws(() => validateBrief(output, source, { checkCommercial: true }), { code: "invalid_ai_output" });
  source.observations[0].text += " Use promo code PACK20 for 20% off.";
  assert.equal(validateBrief(output, source, { checkCommercial: true }).proposals.length, 3);
});

test("prefers the observed hero’s explicit same-origin offer over a generic section link", async () => {
  const target = new URL("/weekender", publicUrl).href;
  const source = await retrieveEvidence(publicUrl, { readWebsite: async url => {
    if (url === publicUrl) return { url, html: `
      <title>Field Kit</title><nav><a href="/shop">Shop</a></nav><main><h1>Meet the Weekender.</h1>
      <p>Carry a laptop to work and take the sleeve out for the rest of your day.</p>
      <a href="/weekender">See the Weekender</a></main>` };
    assert.equal(url, target);
    return { url, html: "<h1>Weekender</h1><p>The day pack has a separate pocket for keys and a removable sleeve.</p>" };
  } });
  assert.ok(source.observations.some(item => item.sourceUrl === target));
});

test("first-party sample uses distinct drafts only while their public evidence is present", () => {
  const site = extractEvidence({ url: "https://jammie.ai/", html: `
    <title>Jammie</title>
    <meta name="description" content="Every morning, Jammie brings your brand team ready-to-approve ideas for ads, your store and creatives. No prompts. Nothing ships without your yes.">
    <main><h1>what if doomscrolling made your brand money?</h1>
    <h2>Our demo</h2><a href="/demo">see a demo store</a></main>` });
  assert.match(ruleBasedBrief(site).proposals[0].title, /approval decision/);
  site.observations = site.observations.filter(item => !/see a demo store/i.test(item.text));
  assert.doesNotMatch(ruleBasedBrief(site).proposals[0].title, /approval decision/);
});

test("keeps a product-named hero link with its own section and skips the next promotion", async () => {
  const target = new URL("/studio-buds", publicUrl).href;
  const source = await retrieveEvidence(publicUrl, { readWebsite: async url => {
    if (url === publicUrl) return { url, html: `
      <title>Studio Audio</title><main><section>
      <h1 class="visually-hidden">Introducing the Studio Buds</h1>
      <a class="hero_button" href="/studio-buds"><span>Studio Buds</span></a></section>
      <section><p>Explore the range of products made for different ways to listen.</p>
      <a class="hero_button" href="/studio-max">Learn more</a></section></main>` };
    assert.equal(url, target);
    return { url, html: "<h1>Studio Buds</h1><p>These earbuds have replaceable tips and charging contacts.</p>" };
  } });
  assert.equal(source.hero.cta, "Studio Buds");
  assert.equal(source.hero.copy, undefined);
  assert.ok(source.observations.some(item => item.sourceUrl === target));
});

test("rejects provider briefs that paste the same source description into several drafts", () => {
  const source = extractEvidence({ url: publicUrl, html });
  const excerpt = source.observations.find(item => item.text.split(" ").length >= 9).text;
  const output = generated();
  output.advertising.deliverable.copy = excerpt;
  output.website.deliverable.supportingCopy = excerpt;
  assert.throws(() => validateBrief(output, source, { checkCommercial: true }), { code: "invalid_ai_output" });
});
