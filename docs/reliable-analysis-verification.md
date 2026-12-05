# Reliable analysis verification

## Zomato

During the production probe, the prior deployment returned HTTP 422 and `website_access` with its generic robots-policy retrieval message. That code path is reached when the robots result is outside the earlier allowlist of HTTP 200 with a body, 404 or 410. The old response does not provide the specific upstream status.

A separate request with the production crawler identity and the application's pinned DNS and TLS transport retrieved the public robots file with HTTP 200 and a 5,216-byte plain-text response. The wildcard policy disallowed the homepage for the Jammie crawler. The new local pipeline respected it and did not fetch homepage content. In Chrome, the blocked flow offered the public product-page, founder-supplied information, and example options.

## Live retrieval and rule-based verification

These timings cover one local run from retrieval through validated output. Each successful request returned three rule-based proposals using the named site's public evidence. Gemini was deliberately disabled in this run.

| Submitted site | Evidence grounding checked | Validated drafts | Elapsed |
| --- | --- | --- | --- |
| peakdesign.com | Everyday Backpack product copy | 3 | 2.84 s |
| fairphone.com | Long-lasting smartphones and accessories | 3 | 2.26 s |
| buttondown.com | Newsletter and email software | 3 | 1.68 s |
| bigbudpress.com | Los Angeles clothing label | 3 | 0.73 s |
| analogcoffee.ca | Local coffee business and public coffee copy | 3 | 1.15 s |

Zomato was disallowed, Linear returned an unsupported response, and Brooklyn Bagel timed out during its robots check. No brief was generated from those URLs. Browser verification separately covered the live Zomato rejection, founder-supplied fallback, live Buttondown retrieval, proposal comparison and review, clipboard, Markdown, print, sample mode, and the CTA target at mobile, tablet, and desktop sizes.

## Gemini comparisons

The existing production endpoint reported a configured provider. Its Peak Design and Fairphone requests returned `invalid_ai_output` after 4.62 and 5.76 seconds. A separate production request with fictional founder-supplied bicycle-repair copy returned all three validated Gemini proposals in 3.36 seconds. That was a real provider call through the prior deployment. Updated adapter tests mock the provider and verify schema counts, the response envelope, timeouts, credential errors, and quota fallback.

A live Buttondown website request to the prior production deployment also returned all three validated proposals in 4.43 seconds. Every proposal cited buttondown.com and every deliverable referenced its newsletter or email software. This verifies the existing production provider path with real website evidence, separate from the new preview.
