# Jammie — Your First Morning

Your business. Your decisions. Our preparation. Enter a public website, review three prepared marketing drafts, and copy, download or print only what you approve. This is a hackathon prototype that preserves Vritika Sheth’s Jammie Toast visual identity and Pranay Sah’s Decision Room. Fictional sample briefs, same-device review and editorial perspectives remain available independently of the API.

## Run and configure

Use Node.js 22 or later. The vanilla frontend has no build step or packages to install. The existing Vercel deployment serves it with a Node function at `POST /api/morning`.

```sh
node --test
node scripts/serve.cjs
```

Open http://127.0.0.1:8000. For local personalized analysis, copy [.env.example](.env.example) to `.env`, set an authorized `OPENAI_API_KEY`, and run `node --env-file=.env scripts/serve.cjs`. In Vercel, configure the same key as a **server-side** environment variable for each environment that should enable analysis, then redeploy. `OPENAI_MODEL` defaults to `gpt-4o-mini` and can be set to a Chat Completions model that supports strict JSON Schema output. Missing credentials produce an explicit unavailable state before requesting the site. This adapter uses OpenAI, separate from Jammie’s production engine.

The CTA uses the confirmed HTTPS address configured in [decision-config.mjs](decision-config.mjs), with a labeled Jammie.ai homepage fallback.

## Network and provider boundaries

The fetcher analyzes one HTML document plus robots checks. It uses no cookies, authentication, JavaScript or outbound link crawling. URL queries and fragments are discarded, raw IP URLs and non-default ports are rejected, DNS answers must be public, and each HTTPS/HTTP connection uses a validated pinned address. Redirect destinations are revalidated. Robots failures are conservative. HTML larger than 600 KB, unrecognized media, excessive redirects, blocked sites and unreadable content fail explicitly. Some sites, including JavaScript-only storefronts and sites with restrictive or unusual robots rules, will need a different public page or sample mode.

The provider receives a bounded set of extracted public snippets, separate from its instructions. Strict structured validation enforces references to real extracted evidence and rejects incomplete drafts. This reduces prompt-injection risk. It does not verify every product claim or guarantee the factual accuracy of generated drafts. Review copy before using it. Provider credentials are never sent to the browser. The site and provider stages each have bounded deadlines.

Rate limits are per running server instance, with in-memory request buckets and a concurrency limit. A public paid deployment should also use a centralized Vercel Firewall rate rule or equivalent quota controls. No Supabase migration or writes are required.

## Editorial review studio

The landing page uses an original geometric wordmark and an optimized, generated campaign still life. The review studio uses HTML/CSS mockups with a keyboard-, pointer- and touch-operable comparison. Website comparisons quote observed public wording. Ads and campaigns compare proposed treatments and show recommendation-specific formats. Fictional briefs and the landing comparison are visibly labeled examples.

The client opts into newline-delimited JSON progress from the Node function. The existing JSON response remains available for other callers. Status changes reflect website retrieval, evidence extraction, provider generation and final validation. Approved drafts support individual copy, bulk Markdown and a print layout.

Browser captures: [desktop](docs/screenshots/premium-desktop.jpg), [tablet](docs/screenshots/premium-tablet.jpg), [mobile](docs/screenshots/premium-mobile.jpg), [review studio](docs/screenshots/premium-studio-desktop.jpg) and [approved portfolio](docs/screenshots/premium-portfolio-desktop.jpg). Studio and portfolio captures use mocked provider drafts.

## Analytics

The existing `decision-room:event` DOM events distinguish personalized and sample flows. Website analysis, decisions, completion, copy, download and Jammie clicks are measured locally in the page. The app has no analytics collector and emits no website URLs, source text, drafts or identities as analytics. Approved drafts and decisions are held in the current page. A CTA click is not a registration.

## Codex project skill

Invoke `$jammie-first-morning` from this checkout. The [skill](.agents/skills/jammie-first-morning/SKILL.md) covers the founder workflow, secure fetch boundaries, drafting, approval and verification.
