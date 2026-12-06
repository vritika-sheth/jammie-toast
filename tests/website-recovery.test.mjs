import test from "node:test";
import assert from "node:assert/strict";
import { retrieveEvidence } from "../server/evidence.mjs";
import { MorningError } from "../server/public-site.mjs";

const blocked = () => { throw new MorningError("website_access", "This site restricted automated access."); };
test("uses a published business profile when the homepage and categories deny reading", async () => {
  const evidence = await retrieveEvidence("https://brand.com/", {
    readWebsite: blocked,
    readProfile: async () => ({url:"https://brand.com/llms.txt",
      text:"# Bright Cafe\n> Bright Cafe serves freshly roasted coffee and seasonal breakfast dishes throughout the morning."}),
  });
  assert.equal(evidence.brand, "Bright Cafe");
  assert.deepEqual(evidence.sources, ["https://brand.com/llms.txt"]);
  assert.ok(evidence.observations.every(item => item.sourceUrl === evidence.sources[0]));
});
test("uses an accessible category and cites its actual source", async () => {
  const evidence = await retrieveEvidence("https://brand.com/in/", {
    readProfile: blocked,
    readWebsite: async url => {
      if (!url.endsWith("/shop/")) return blocked();
      return {url, html:"<title>Bright</title><main><h1>Morning coffee</h1><p>Explore our freshly roasted coffee beans, sourced from seasonal harvests and roasted every week for your daily brewing routine.</p></main>"};
    },
  });
  assert.equal(evidence.sourceUrl, "https://brand.com/in/shop/");
});
test("preserves an explicit AI use opt out", async () => {
  await assert.rejects(retrieveEvidence("https://brand.com/", {
    readWebsite: () => {throw new MorningError("website_access", "This page does not permit AI use.");},
    readProfile: () => {throw new Error("Must not request fallback");},
  }), /does not permit/);
});
test("renders a JavaScript storefront before rejecting its loading shell", async () => {
  const url = "https://store.com/";
  const evidence = await retrieveEvidence(url, {
    readWebsite: async () => ({ url, html: "<title>Store</title><main><p>Loading...</p></main>" }),
    renderWebsite: async source => {
      assert.equal(source, url);
      return {url, html:"<title>Snitch</title><main><h1>Shirts for men</h1><p>Explore our range of printed shirts, casual trousers and everyday menswear. Choose your size and discover new seasonal collections.</p></main>"};
    },
  });
  assert.ok(evidence.observations.some(item => item.text.includes("printed shirts")));
  assert.equal(evidence.sourceUrl, url);
});
test("a stalled category cannot delay an already usable business profile", async () => {
  const result = await retrieveEvidence("https://brand.com/", {
    readWebsite: async url => {
      if (url === "https://brand.com/") return blocked();
      await new Promise(resolve => setTimeout(resolve, 60));
      return blocked();
    },
    readProfile: async () => ({url:"https://brand.com/llms.txt",
      text:"# Bright Cafe\n> Bright Cafe serves freshly roasted coffee and seasonal breakfast dishes throughout the morning."}),
    deadline: AbortSignal.timeout(25),
  });
  assert.equal(result.brand, "Bright Cafe");
});

test("reports browser reader rate limits instead of claiming the site has too little content", async () => {
  await assert.rejects(retrieveEvidence("https://store.com/", {
    readWebsite: async url => ({url, html:"<title>Store</title><p>Loading...</p>"}),
    renderWebsite: () => {throw new MorningError("website_reader_busy", "The browser reader is busy.", 503);},
  }), {code:"website_reader_busy"});
});

test("uses the standard anonymous reader and safely extracts its text", async () => {
  const { fetchRenderedPublicWebsite } = await import("../server/public-site.mjs");
  const { extractEvidence } = await import("../server/evidence.mjs");
  const page = await fetchRenderedPublicWebsite("https://store.com/", {
    resolve: async () => [{family:4,address:"93.184.216.34"}],
    apiKey: "unused-key",
    request: async (url, address, options) => {
      assert.equal(url.href, "https://r.jina.ai/https://store.com/");
      assert.deepEqual(options.types, ["application/json"]);
      assert.equal(options.headers.Authorization, undefined);
      assert.equal(options.headers["X-Engine"], undefined);
      assert.equal(options.headers["X-Respond-With"], undefined);
      return {status:200,body:JSON.stringify({data:{url:"https://store.com/",title:"Everyday menswear",
        content:"# Shirts for men\nShop our seasonal menswear collection, with new printed shirts and comfortable everyday trousers.\n<script>alert(1)</script>"}})};
    },
  });
  assert.equal(page.url, "https://store.com/");
  assert.ok(!page.html.includes("<script>"));
  assert.ok(extractEvidence(page).observations.some(item => item.text.includes("printed shirts")));
});
test("preserves a clear error when the anonymous reader declines access", async () => {
  const { fetchRenderedPublicWebsite } = await import("../server/public-site.mjs");
  for (const status of [401,402,403]) {
    await assert.rejects(fetchRenderedPublicWebsite("https://store.com/", {
      resolve: async () => [{family:4,address:"93.184.216.34"}],
      request: async () => ({status}),
    }), {code:"website_reader_denied"});
  }
});
test("rejects malformed responses from the standard reader", async () => {
  const { fetchRenderedPublicWebsite } = await import("../server/public-site.mjs");
  await assert.rejects(fetchRenderedPublicWebsite("https://store.com/", {
    resolve: async () => [{family:4,address:"93.184.216.34"}],
    request: async () => ({status:200,body:'{"data":null}'}),
  }), {code:"website_response"});
});
