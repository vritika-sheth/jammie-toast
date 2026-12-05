import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { fetchPublicWebsite, robotsAllows } from "../server/public-site.mjs";
import { extractEvidence, extractPastedEvidence, retrieveEvidence, businessKind } from "../server/evidence.mjs";
import { ruleBasedBrief } from "../server/rule-based-brief.mjs";

const { createHandler } = createRequire(import.meta.url)("../api/morning.js");
const origin = "https://little.example.com";
const resolve = async () => [{ address: "93.184.216.34", family: 4 }];

test("robots HTTP states distinguish absence, explicit restrictions, and transient outages", async () => {
  for (const [status, code] of [[204, null], [404, null], [410, null], [401, "robots_restricted"],
    [403, "robots_restricted"], [429, "robots_restricted"], [503, "robots_unreachable"], [400, "robots_invalid"]]) {
    const seen = [];
    const fetch = fetchPublicWebsite(origin, {
      resolve, request: async url => {
        seen.push(url.pathname);
        return url.pathname === "/robots.txt" ? { status } : { status: 200, body: "public page" };
      },
    });
    if (code) await assert.rejects(fetch, { code });
    else assert.equal((await fetch).html, "public page");
    assert.deepEqual(seen, code ? ["/robots.txt"] : ["/robots.txt", "/"]);
  }
  await assert.rejects(fetchPublicWebsite(origin, {
    resolve, request: async () => ({ status: 200, body: "<html>Not a policy</html>" }),
  }), { code: "robots_invalid" });
});

test("five safe robots redirects inherit the initial site's policy and a Zomato-style wildcard stops page access", async () => {
  const visited = [];
  await assert.rejects(fetchPublicWebsite(origin, {
    resolve, request: async url => {
      visited.push(url.href);
      if (visited.length <= 5) return { status: 302, location: `https://policy.example.com/r${visited.length}` };
      return { status: 200, body: "User-agent: Googlebot\nAllow: /\nUser-agent: *\nDisallow: /" };
    },
  }), { code: "website_access" });
  assert.equal(visited.length, 6);
  assert.equal(visited[0], origin + "/robots.txt");
  assert.equal(robotsAllows("User-agent: *\nDisallow: /caf%C3%A9\nUser-agent: AnotherBot\nDisallow:\nUser-agent: JammieMorning\nDisallow: /café\n", "/caf%C3%A9"), false);
  assert.equal(robotsAllows("User-agent: JammieMorning\nDisallow:\nUser-agent: *\nDisallow: /", "/"), true);
});

test("organization, structured offerings and observed prices inform different business drafts", () => {
  const page = (data, text = "") => extractEvidence({
    url: origin, html: `<script type="application/ld+json">${JSON.stringify(data)}</script>${text}`,
  });
  const restaurant = page({ "@type":"Restaurant", name:"Pine Bistro",
    description:"Pine Bistro is a neighbourhood restaurant serving a changing seasonal vegetarian menu and house-made desserts at lunch." });
  const product = page({ "@type":"Product", name:"Wheel-thrown cup", brand:{ name:"Ridge Ceramics" },
    description:"A wheel-thrown stoneware cup with a wide easy-grip handle and a satin finish. It is glazed in small batches in the studio.",
    offers:{ "@type":"Offer", price:"24.00", priceCurrency:"USD" } });
  assert.equal(businessKind(restaurant), "restaurant");
  assert.equal(businessKind(product), "product");
  assert.equal(ruleBasedBrief(restaurant).proposals[0].deliverable.cta, "Explore the menu");
  assert.equal(ruleBasedBrief(product).proposals[0].deliverable.cta, "Explore the product");
  assert.equal(product.observations.find(observation => observation.label === "Public price").text, "USD 24.00");
  assert.doesNotMatch(JSON.stringify(ruleBasedBrief(product)), /vegetarian|Pine Bistro/);
  assert.throws(() => extractEvidence({
    url: origin, html: "<title>Just a moment...</title><h1>Verify that you are human</h1>",
  }), { code: "website_access" });
});

test("an insufficient homepage tries at most two relevant same-origin pages", async () => {
  const seen = [];
  const evidence = await retrieveEvidence(origin, { readWebsite: async (url, options) => {
    seen.push(url);
    if (seen.length === 1) return { url: origin + "/", html: '<a href="/menu">Menu</a><a href="/services">Services</a>' };
    assert.equal(options.sameOrigin, origin);
    if (seen.length === 2) return { url, html: "<h1>Menu</h1>" };
    return { url, html: "<h1>Bike repairs</h1><p>We repair bicycle drivetrains and brake systems at the workshop. Book a service and bring a description of the problem.</p>" };
  }});
  assert.equal(evidence.sourceUrl, origin + "/services");
  assert.equal(seen.length, 3);
});

test("pasted business details validate and produce a rule-based brief on missing key, quota and timeout", async () => {
  const copy = "We offer bicycle repair services from a workshop. Bring your bicycle for a brake service or drivetrain adjustment.";
  const decoded = extractPastedEvidence(copy, { name:"North Workshop", benefit:"On-site bicycle repairs" });
  assert.equal(decoded.brand,"North Workshop");
  assert.equal(decoded.sourceUrl, null);
  assert.equal(ruleBasedBrief(decoded).proposals[1].deliverable.supportingCopy, "On-site bicycle repairs");
  for (const [key, expected] of [["", "configuration_unavailable"], ["mock", "provider_credits"], ["mock", "provider_timeout"]]) {
    const { MorningError } = await import("../server/public-site.mjs");
    const handler = createHandler({
      key, rateLimit: () => true,
      readWebsite: () => assert.fail("pasted mode cannot fetch"),
      generate: () => { throw new MorningError(expected, "test"); },
    });
    let result;
    const req = { method:"POST", headers:{"content-type":"application/json"}, body:{mode:"pasted",name:"North Workshop",copy,benefit:"On-site bicycle repairs"} };
    const res = { setHeader(){}, end(value){ result=JSON.parse(value); } };
    await handler(req,res);
    assert.equal(res.statusCode,200);
    assert.equal(result.generationMode,"rule_based");
    assert.equal(result.fallbackReason,expected);
    assert.equal(result.proposals.length,3);
    assert.equal(result.sourceUrl,null);
  }
});
