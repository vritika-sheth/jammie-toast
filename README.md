# Jammie — Your First Morning

Your business. Your decisions. Our preparation. Enter a public website, review three prepared marketing drafts, and copy, download or print only what you approve. This is a hackathon prototype that preserves Vritika Sheth’s Jammie Toast visual identity and Pranay Sah’s Decision Room. Fictional sample briefs, same-device review and editorial perspectives remain available independently of the API.

## Run and configure

Use Node.js 22 or later. The frontend has no build step. Install the server-side HTML parser before running the app. The Vercel Node function accepts `GET /api/morning` for configuration availability and `POST /api/morning` for generation.

```sh
npm ci
npm test
npm start
```

Open http://127.0.0.1:8000. For local generation, copy [.env.example](.env.example) to `.env`, set an authorized `GEMINI_API_KEY`, and run `node --env-file=.env scripts/serve.cjs`.

### Enable live generation on Vercel

1. In the Jammie Toast Vercel project, confirm that `GEMINI_API_KEY` is set as a server-side variable for **Production**. Add it to **Preview** as well if preview deployments should generate briefs.
2. Use `AI_PROVIDER=gemini` or leave it unset. `GEMINI_MODEL` is optional and defaults to `gemini-3.5-flash-lite`, which Google lists for free-tier text generation and structured output. An explicitly selected provider uses only its own credentials. Legacy OpenAI generation is available with `AI_PROVIDER=openai`, `OPENAI_API_KEY`, and optional `OPENAI_MODEL`.
3. Verify the selected deployment. `GET /api/morning` returns `{"status":"configured"}` when the selected provider has a key. This checks presence only. It does not validate the key, model permissions, or quota.
4. For a live smoke test, submit a permitted business URL and confirm the API returns all three validated proposals. Check that discovery cites the expected source and that the approved work exports.

The prototype calls the [Gemini Interactions API](https://aistudio.google.com/docs/structured-output) with structured output and no tools or stored conversation state. Public website evidence and pasted copy are sent to the configured AI provider. Keep private information out of the input. The API distinguishes invalid credentials, exhausted quota, model configuration, rate limits, network failures, timeouts, invalid output, and blocked or unreadable sites.

The CTA uses the confirmed HTTPS address configured in [decision-config.mjs](decision-config.mjs), with a labeled Jammie.ai homepage fallback.

## Network and provider boundaries

The fetcher reads the submitted public HTML and its robots policy. At a homepage it can follow a relevant offer and another linked page such as a menu, subscription or gift guide. Up to two same-origin supporting pages are read within the eight-second retrieval deadline. The brief retains page-level provenance. It can recognize an image-led entrance with a prominent call to action and nearby published text, even if the page has no headline.

Up to two source images may appear as review references. Suitable raster candidates come from the opening section, declared Open Graph or product metadata, or a published same-origin product card. Their hosts are checked for public DNS and robots rules. Image opt-outs, media type, byte and pixel limits apply. The browser renders bounded image bytes already provided by Toast. Images stay out of model input and creative downloads.

URL queries and fragments are discarded, except for declared numeric size, quality and version parameters on images. Raw IPs, non-default ports and private or mixed DNS addresses are rejected. Each connection uses a validated pinned address and redirects are revalidated. Robots policy, page opt-outs and explicit access restrictions are honored. Individual HTML, robots and raster responses are capped at 1.2 MB, 512 KB and 320 KB respectively. Gzip, Brotli and deflate responses must also fit those limits after decompression. JavaScript-only or blocked pages can use a different eligible page or the labeled pasted-copy workflow.

The provider receives a bounded set of extracted public snippets, separate from its instructions. Structured validation requires evidence references and test metrics, and screens generated copy for unsupported explicit prices, discounts and selected commercial promises. This reduces prompt-injection risk. It does not verify every product claim or guarantee the factual accuracy of generated drafts. Review copy before using it. Provider credentials are never sent to the browser. The site and provider stages each have bounded deadlines.

Rate limits are per running server instance, with in-memory request buckets and a concurrency limit. A public paid deployment should also use a centralized Vercel Firewall rate rule or equivalent quota controls. No Supabase migration or writes are required.


## Reliability and fallback

Founder-supplied briefs accept an optional public business name, a product or service description, and an optional main benefit. The brief identifies this source. After evidence extraction, the API immediately validates a rule-based brief. Streaming clients may open it while Gemini has up to 12 seconds to enhance it. A missing key, provider failure or expired budget returns the validated rule-based brief. Retrieval shares an eight-second network deadline and the browser stops waiting at 24 seconds. A completed stream ends with one brief or actionable error.

See the [verification record](docs/reliable-analysis-verification.md) for measured website results. For live verification, confirm that the response has three proposals and `generationMode: "ai"`. The `rule_based` mode is separately labeled and carries a safe `fallbackReason`. Fictional samples remain available separately.

## Editorial review studio

The landing uses Jammie’s red and cream palette with an original photographic example. Discovery keeps concise facts beside the opening preview and lists three opportunities. The review puts each approval question next to its draft, with Overview, Draft and Sources views. Ad treatments use headline-led and hook-led compositions, and website drafts can be viewed as a story-led hero or as a layout with a more prominent action. Different layouts preserve the approved copy. The approved portfolio keeps detailed evidence expandable and preserves complete print and Markdown exports.

The client opts into newline-delimited JSON progress from the Node function. The existing JSON response remains available for other callers. Status changes reflect website retrieval, evidence extraction, provider generation and final validation. Approved drafts support individual copy, bulk Markdown and a print layout.

Earlier workflow captures: [desktop](docs/screenshots/studio-desktop.jpg), [tablet](docs/screenshots/studio-tablet.jpg), [mobile](docs/screenshots/studio-mobile.jpg), [gallery](docs/screenshots/studio-gallery-desktop.jpg), [analysis](docs/screenshots/studio-loading-mobile.jpg), [discovery](docs/screenshots/studio-discovery-desktop.jpg), [comparison](docs/screenshots/studio-comparison-desktop.jpg), and [approved portfolio](docs/screenshots/studio-portfolio-desktop.jpg). The analysis-to-portfolio captures use mocked provider drafts.

## Ready to Use portfolio

The completed portfolio includes approved ad copy, website copy, storyboards, campaign variations and social captions. Each approved deliverable can be copied or downloaded separately. Approved ads export as Canvas PNG mockups in square, story and landscape formats. Full Markdown and print remain available. Tomorrow’s First Move shows the suggested starting action and its exact draft, selected only from the approved work.

## Analytics

The existing `decision-room:event` events and aggregate counters are browser-local and in memory for the current page session. Personalized successes include duration and whether the draft was AI-generated or rule-based. Decisions, download requests, optional founder feedback and Jammie CTA clicks are tracked without sending URLs, draft text, business identity or feedback to a server. CTA clicks measure navigation intent. Confirmed signups require a separate authoritative source.

## Codex project skill

Invoke `$jammie-first-morning` from this checkout. The [skill](.agents/skills/jammie-first-morning/SKILL.md) covers the founder workflow, secure fetch boundaries, drafting, approval and verification.
