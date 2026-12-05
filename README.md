# Jammie — The Decision Room

Jammie prepares the marketing work. The reviewer makes the call. Each fictional brand brief includes three proposals, context, rationale and original creative mockups. Yes and no both lead forward. The review summary shows the decisions made and introduces Jammie only after the workflow is complete.

This evolves Vritika Sheth’s **Jammie Toast** and Pranay Sah’s **Spare Chair / Breakfast Table** contribution in the same repository. The original palette and font choices stay. The earlier invitations, toast, chair, private freshness score, and public rankings remain recoverable from Git history.

## Run and test

The site uses static HTML, CSS and JavaScript modules. There are no application dependencies, build steps or backend credentials.

```sh
python3 -m http.server 8000
node --test
```

Open http://localhost:8000. Enter the room for a solo review, choose another brief from the library, or open the daily brief. The daily brief rotates through the versioned library by UTC date. It is curated, and does not imply fresh research or a live campaign.

Set `officialWaitlist` in [decision-config.mjs](decision-config.mjs) to the confirmed HTTPS destination. With a blank or invalid URL, the CTA opens https://jammie.ai/ and labels that fallback.

## Comparisons and privacy

- **Same-device comparison.** Two real people take turns on one device, reviewing the identical brief version and order. The UI reveals both sets only after the second review. State lives in page memory. It is a local handoff, with no authenticated rooms or server-enforced secrecy. Leave the review or reload to discard it.
- **Editorial reference.** Solo reviewers can expand the curated editorial perspective after their three calls. These are illustrative recommendations written for the demo, separate from actual Jammie output.
- **Online matching and community stats.** The repo has no verified private review backend. These features are unavailable. The historical [Supabase schema](supabase.sql) allows public reads and anonymous inserts to the old toast table. The Decision Room sends no requests to it, and no policies or data were changed. A future remote implementation needs isolated, authenticated rooms, authorized submissions, server-side reveal rules, expiry and abuse protections.

## Measurement

The app emits allowlisted `decision-room:event` DOM events and keeps page-local counters for entry, brief starts and completions, elapsed solo time, same-device comparison, editorial comparison, daily brief starts, and Jammie CTA views and clicks. Events include curated IDs, review mode and measured duration where relevant. Individual votes, identity, IP addresses and private business data are excluded.

[decision-analytics.mjs](decision-analytics.mjs) exposes the in-memory counters and rates for inspection. The CTA view uses viewport intersection and the elapsed time uses the browser’s monotonic clock. Refreshing clears metrics. There is no analytics collector, cross-visitor funnel, returning-visitor attribution, matching or community event stream. A CTA click measures intent. Verified waitlist conversion requires authoritative events from Jammie’s official destination.

## Codex skill

Use `$jammie-decision-room` from this checkout when extending or reviewing the workflow. The [project skill](.agents/skills/jammie-decision-room/SKILL.md) documents product, brand and privacy invariants. Test entry, decisions, comparisons, summary and the CTA before review.
