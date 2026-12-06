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

test("requests rendered HTML with the documented browser headers and keeps credentials server-side", async () => {
  const { fetchRenderedPublicWebsite } = await import("../server/public-site.mjs");
  const html = "<html><main><h1>Everyday shirts</h1><p>Shop our seasonal menswear collection, with new printed shirts and comfortable everyday trousers.</p></main></html>";
  const page = await fetchRenderedPublicWebsite("https://store.com/", {
    resolve: async () => [{family:4,address:"93.184.216.34"}],
    apiKey: "test-only-key",
    request: async (url, address, options) => {
      assert.equal(url.href, "https://r.jina.ai/https://store.com/");
      assert.equal(options.headers["X-Respond-With"], "html");
      assert.equal(options.headers["X-Engine"], "browser");
      assert.equal(options.headers["X-No-Cache"], "true");
      assert.equal(options.headers.Authorization, "Bearer test-only-key");
      assert.ok(options.headers["X-Wait-For-Selector"]);
      return {status:200,body:html};
    },
  });
  assert.equal(page.html, html);
  assert.equal(page.url, "https://store.com/");
  assert.ok(!JSON.stringify(page).includes("test-only-key"));
});
test("distinguishes browser authentication, credits and access denials", async () => {
  const { fetchRenderedPublicWebsite } = await import("../server/public-site.mjs");
  for (const [status, code] of [[401,"website_reader_auth"],[402,"website_reader_credits"],[403,"website_reader_denied"]]) {
    await assert.rejects(fetchRenderedPublicWebsite("https://store.com/", {
      resolve: async () => [{family:4,address:"93.184.216.34"}],
      apiKey:" test-only-key ",
      request: async (url, address, options) => {
        assert.equal(options.headers.Authorization,"Bearer test-only-key");
        return {status};
      },
    }), {code});
  }
});
