# Jammie’s Breakfast Table

Jammie Toast’s original design, toast mascot and private creative check, extended with The Spare Chair. Leave someone a fresh idea, a customer perspective or a few minutes of your time. They can open the contribution, make something useful from it, then pass the toast to someone else.

## Run and test

This is a vanilla HTML, CSS and JavaScript site with no build step or dependencies to install.

```sh
python3 -m http.server 8000
node --test
```

Open `http://localhost:8000`. Create an invitation and open its entire link in a separate browser session. Use an HTTPS preview host to test with a second device. Native mobile sharing and clipboard access depend on the browser. Selectable text is available when clipboard access is denied.

Set `officialWaitlist` in [breakfast-config.mjs](./breakfast-config.mjs) to the confirmed HTTPS waitlist URL. With an empty value the CTA falls back to the Jammie.ai homepage and says so. The current app counts outbound click intent only. Verified registrations would need an agreed campaign identifier and conversion reporting from the official destination. Do not append an invented attribution parameter or count a CTA click as a registration.

## Privacy and Supabase audit

The historical `toasts` schema grants public reads and anonymous inserts. Records can contain a brand, founder name, country, referral values and individual ratings. The previous client pulled full records and displayed named rankings, including negative ratings. The Breakfast Table client makes no Supabase requests. The competitor flow and public rankings are preserved in Git history and absent from the live UI. The original three self-check questions, score formula, mascot and Canvas image can still be used privately. No names or brand inputs are requested for the self-check.

[supabase.sql](./supabase.sql) remains historical reference. No production data or policies were changed. Before operating the old backend again, its owner should separately review public-read and insert policies, existing records, and any necessary access changes.

Invitations are stateless and use a versioned URL fragment with curated codes and a randomly generated identifier. No names, arbitrary messages or contact details go into the link. The URL fragment is handled in the browser. Anyone who receives the link can open it. No messages are stored, and accepting a chair is only a local UI action.

## Analytics

The app emits a `breakfast-table:event` DOM event for each supported interaction. It includes only the event name, fixed campaign code and, where relevant, the contribution or format category. No collector is configured. The Daily Freshness Board shows only activity recorded in the current tab for the current UTC day. A bounded browser-local list deduplicates valid invitation opens and excludes invitations created in that same browser when storage is available. Opens are distinct from share attempts and cannot establish who received a message.

## Codex project skill

From this checkout, ask Codex to use `$jammie-breakfast-table` when editing or reviewing the experience. The skill is in [.agents/skills/jammie-breakfast-table](./.agents/skills/jammie-breakfast-table). Start by reading the existing implementation and test both sides of the invitation.
