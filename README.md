# Jammie — Your First Morning

Your business. Your decisions. Our preparation. Enter a public website, review three prepared marketing drafts, and copy, download or print only what you approve. This is a hackathon prototype that preserves Vritika Sheth’s Jammie Toast visual identity and Pranay Sah’s Decision Room. Fictional sample briefs, same-device review and editorial perspectives remain available independently of the API.

## Run and configure

Use Node.js 22 or later. The vanilla frontend has no build step or packages to install. The Vercel Node function accepts `GET /api/morning` for configuration availability and `POST /api/morning` for generation.

```sh
node --test
node scripts/serve.cjs
```

Open http://127.0.0.1:8000. For local generation, copy [.env.example](.env.example) to `.env`, set an authorized `OPENAI_API_KEY`, and run `node --env-file=.env scripts/serve.cjs`.

### Enable live generation on Vercel

1. In the OpenAI project authorized for Jammie Toast, confirm API billing and create a project-scoped secret with access to Chat Completions.
2. Open the Jammie Toast Vercel project. In **Settings → Environment Variables**, add the secret as `OPENAI_API_KEY` for **Production**. Select **Preview** too if reviewers should be able to generate live briefs. Keep the variable server-side.
3. Leave `OPENAI_MODEL` unset to use `gpt-4o-mini`, or select an available Chat Completions model that supports strict JSON Schema output.
4. Redeploy the relevant commit so the new deployment receives the variable. `GET /api/morning` should return `{"status":"configured"}`. This checks configuration presence only. It does not validate the key, model permissions, or credits.
5. Test the new deployment end to end with three public business pages that permit automated access. Verify each discovery board cites the correct page and the three drafts are specific to the site. Review the drafts and export the approved work.

The studio uses a separate prototype OpenAI adapter. Generation is unavailable without credentials even for pasted copy. The API distinguishes invalid credentials, exhausted API quota, model configuration, rate limits, network failures, timeouts, invalid output and blocked or unreadable sites.

The CTA uses the confirmed HTTPS address configured in [decision-config.mjs](decision-config.mjs), with a labeled Jammie.ai homepage fallback.

## Network and provider boundaries

The fetcher analyzes the supplied public HTML plus robots checks. If a homepage has insufficient evidence, it may follow one clearly linked same-origin product page under the shared deadline. An alternate public product URL can be entered directly. The paste fallback sends bounded, explicitly labeled founder-supplied public copy to the AI provider without fetching or claiming to verify a website. Automated retrieval uses no cookies, authentication, JavaScript or outbound link crawling. URL queries and fragments are discarded, raw IP URLs and non-default ports are rejected, DNS answers must be public, and each HTTPS/HTTP connection uses a validated pinned address. Redirect destinations are revalidated. Robots failures are conservative. HTML larger than 600 KB, unrecognized media, excessive redirects, blocked sites and unreadable content fail explicitly. Some sites, including JavaScript-only storefronts and sites with restrictive or unusual robots rules, will need a different public page or sample mode.

The provider receives a bounded set of extracted public snippets, separate from its instructions. Strict structured validation enforces references to real extracted evidence and rejects incomplete drafts. This reduces prompt-injection risk. It does not verify every product claim or guarantee the factual accuracy of generated drafts. Review copy before using it. Provider credentials are never sent to the browser. The site and provider stages each have bounded deadlines.

Rate limits are per running server instance, with in-memory request buckets and a concurrency limit. A public paid deployment should also use a centralized Vercel Firewall rate rule or equivalent quota controls. No Supabase migration or writes are required.

## Editorial review studio

The landing uses an original geometric wordmark, local campaign photography studies generated for this project, and a keyboard- and pointer-operable gallery with native touch scrolling. A dark analysis board shows server-reported stages, followed by a discovery board that shows attributed public copy and marks draft opportunities as suggestions. The review studio uses HTML/CSS mockups with a keyboard-, pointer- and touch-operable comparison. Website comparisons quote observed public wording. Ads and campaigns compare proposed treatments and show recommendation-specific formats. Both versions can be read together without a mask, and the vertical ad preview can step through the actual storyboard frames. Fictional briefs and the landing comparison are visibly labeled examples.

The client opts into newline-delimited JSON progress from the Node function. The existing JSON response remains available for other callers. Status changes reflect website retrieval, evidence extraction, provider generation and final validation. Approved drafts support individual copy, bulk Markdown and a print layout.

Browser captures: [desktop](docs/screenshots/studio-desktop.jpg), [tablet](docs/screenshots/studio-tablet.jpg), [mobile](docs/screenshots/studio-mobile.jpg), [gallery](docs/screenshots/studio-gallery-desktop.jpg), [analysis](docs/screenshots/studio-loading-mobile.jpg), [discovery](docs/screenshots/studio-discovery-desktop.jpg), [comparison](docs/screenshots/studio-comparison-desktop.jpg), and [approved portfolio](docs/screenshots/studio-portfolio-desktop.jpg). The analysis-to-portfolio captures use mocked provider drafts.

## Analytics

The existing `decision-room:event` DOM events distinguish personalized and sample flows. Website analysis, decisions, completion, copy, download and Jammie clicks are measured locally in the page. The app has no analytics collector and emits no website URLs, source text, drafts or identities as analytics. Approved drafts and decisions are held in the current page. A CTA click is not a registration.

## Codex project skill

Invoke `$jammie-first-morning` from this checkout. The [skill](.agents/skills/jammie-first-morning/SKILL.md) covers the founder workflow, secure fetch boundaries, drafting, approval and verification.
