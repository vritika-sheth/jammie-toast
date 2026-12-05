# Jammie — Your First Morning

Your business. Your decisions. Our preparation. Enter a public website, review three prepared marketing drafts, and copy, download or print only what you approve. This is a hackathon prototype that preserves Vritika Sheth’s Jammie Toast visual identity and Pranay Sah’s Decision Room. Fictional sample briefs, same-device review and editorial perspectives remain available independently of the API.

## Run and configure

Use Node.js 22 or later. The vanilla frontend has no build step or packages to install. The Vercel Node function accepts `GET /api/morning` for configuration availability and `POST /api/morning` for generation.

```sh
node --test
node scripts/serve.cjs
```

Open http://127.0.0.1:8000. For local generation, copy [.env.example](.env.example) to `.env`, set an authorized `GEMINI_API_KEY`, and run `node --env-file=.env scripts/serve.cjs`.

### Enable live generation on Vercel

1. In the Jammie Toast Vercel project, confirm that `GEMINI_API_KEY` is set as a server-side variable for **Production**. Add it to **Preview** as well if preview deployments should generate briefs.
2. Use `AI_PROVIDER=gemini` or leave it unset. `GEMINI_MODEL` is optional and defaults to `gemini-3.5-flash-lite`, which Google lists for free-tier text generation and structured output. An explicitly selected provider uses only its own credentials. Legacy OpenAI generation is available with `AI_PROVIDER=openai`, `OPENAI_API_KEY`, and optional `OPENAI_MODEL`.
3. Deploy the Gemini hotfix commit to the intended environment. `GET /api/morning` returns `{"status":"configured"}` when the selected provider has a key. This checks presence only. It does not validate the key, model permissions, or quota.
4. For a live smoke test, submit a permitted business URL and confirm the API returns all three validated proposals. Check that discovery cites the expected source and that the approved work exports.

The prototype calls the [Gemini Interactions API](https://aistudio.google.com/docs/structured-output) with structured output and no tools or stored conversation state. Public website evidence and pasted copy are sent to the configured AI provider. Keep private information out of the input. The API distinguishes invalid credentials, exhausted quota, model configuration, rate limits, network failures, timeouts, invalid output, and blocked or unreadable sites.

The CTA uses the confirmed HTTPS address configured in [decision-config.mjs](decision-config.mjs), with a labeled Jammie.ai homepage fallback.

## Network and provider boundaries

The fetcher analyzes the supplied public HTML plus robots checks. If a homepage has insufficient evidence, it may check up to two clearly linked same-origin product, menu, pricing or service pages under the same eight-second deadline. An alternate public product URL can be entered directly. The paste fallback sends bounded, explicitly labeled founder-supplied public copy to the AI provider without fetching or claiming to verify a website. Automated retrieval uses no cookies, authentication, JavaScript or outbound link crawling. URL queries and fragments are discarded, raw IP URLs and non-default ports are rejected, DNS answers must be public, and each HTTPS/HTTP connection uses a validated pinned address. Redirect destinations are revalidated. Robots handling follows up to five validated redirects and applies the final policy to the initial origin. HTTP 404/410 or an explicit empty response is treated as absent. Restrictions, unsupported replies, timeouts and temporary upstream failures stop automated retrieval. The parser reads up to 500 KiB. HTML larger than 600 KB, unrecognized media, excessive redirects, blocked sites and unreadable content fail explicitly. Some sites, including JavaScript-only storefronts and sites with restrictive or unusual robots rules, will need a different public page or sample mode.

The provider receives a bounded set of extracted public snippets, separate from its instructions. Strict structured validation enforces references to real extracted evidence and rejects incomplete drafts. This reduces prompt-injection risk. It does not verify every product claim or guarantee the factual accuracy of generated drafts. Review copy before using it. Provider credentials are never sent to the browser. The site and provider stages each have bounded deadlines.

Rate limits are per running server instance, with in-memory request buckets and a concurrency limit. A public paid deployment should also use a centralized Vercel Firewall rate rule or equivalent quota controls. No Supabase migration or writes are required.


## Reliability and fallback

Founder-supplied briefs accept an optional public business name, a product or service description, and an optional main benefit. The brief identifies this source instead of citing a website. If the provider is unavailable, the API returns clearly labeled rule-based drafts grounded in retrieved or supplied evidence. The in-app review and Markdown export carry this label. Fictional sample mode remains a separate entry.

See the [verification record](docs/reliable-analysis-verification.md) for measured website results. For a live deployment check, confirm the response has three validated proposals and `generationMode: "ai"`. A response with `generationMode: "rule_based"` is a valid fallback, with a safe `fallbackReason` indicating a missing key, provider quota, timeout or another provider error.

## Editorial review studio

The landing uses an original geometric wordmark, local campaign photography studies generated for this project, and a keyboard- and pointer-operable gallery with native touch scrolling. A dark analysis board shows server-reported stages, followed by a discovery board that shows attributed public copy and marks draft opportunities as suggestions. The review studio uses HTML/CSS mockups with a keyboard-, pointer- and touch-operable comparison. Website comparisons quote observed public wording. Ads and campaigns compare proposed treatments and show recommendation-specific formats. Both versions can be read together without a mask, and the vertical ad preview can step through the actual storyboard frames. Fictional briefs and the landing comparison are visibly labeled examples.

The client opts into newline-delimited JSON progress from the Node function. The existing JSON response remains available for other callers. Status changes reflect website retrieval, evidence extraction, provider generation and final validation. Approved drafts support individual copy, bulk Markdown and a print layout.

Browser captures: [desktop](docs/screenshots/studio-desktop.jpg), [tablet](docs/screenshots/studio-tablet.jpg), [mobile](docs/screenshots/studio-mobile.jpg), [gallery](docs/screenshots/studio-gallery-desktop.jpg), [analysis](docs/screenshots/studio-loading-mobile.jpg), [discovery](docs/screenshots/studio-discovery-desktop.jpg), [comparison](docs/screenshots/studio-comparison-desktop.jpg), and [approved portfolio](docs/screenshots/studio-portfolio-desktop.jpg). The analysis-to-portfolio captures use mocked provider drafts.

## Analytics

The existing `decision-room:event` DOM events distinguish personalized and sample flows. Website analysis, decisions, completion, copy, download and Jammie clicks are measured locally in the page. The app has no analytics collector and emits no website URLs, source text, drafts or identities as analytics. Approved drafts and decisions are held in the current page. A CTA click is not a registration.

## Codex project skill

Invoke `$jammie-first-morning` from this checkout. The [skill](.agents/skills/jammie-first-morning/SKILL.md) covers the founder workflow, secure fetch boundaries, drafting, approval and verification.
