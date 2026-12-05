# Final founder workflow verification

## Production baseline

Production reported a configured provider on the deployed PR #7 code. Separate requests to the live API and one via Chrome completed with three validated AI proposals:

| Input | Elapsed |
| --- | --- |
| Buttondown public website | 4.24 s |
| Fairphone public website | 4.14 s |
| Big Bud Press public website, Chrome through discovery | 3.70 s |
| Founder-supplied bicycle workshop copy | 3.62 s |

The production stall did not reproduce in these runs. Vercel runtime logs were unavailable in the development session. Source review found that the previous client awaited cancellation of its stream reader even after decoding a terminal result. The regression test reproduces a terminal result followed by a cancellation promise that never settles. The new client releases the result immediately and bounds the full wait. The server validates the fallback before calling Gemini.

## This branch

Local Chrome covered a no-key founder-supplied session in 23 ms and a no-key session retrieving Buttondown public evidence in 1.43 s, measured to discovery. Chrome verified desktop/mobile review, the approved-only first move, clipboard, individual and complete Markdown downloads, all three PNG signatures and dimensions, feedback, and the CTA click and destination. The portfolio screenshots document rule-based sessions.

[Mobile portfolio](screenshots/ready-portfolio-mobile.jpg) · [Desktop portfolio](screenshots/ready-portfolio-desktop.jpg) · [Downloaded square ad](screenshots/ready-ad-square.png)

A deliberately hung local provider published the validated candidate in 15 ms and closed the stream with a validated fallback in 12.017 s. That test used a simulated provider stall. All 29 Node tests passed.
