# AI usage

**Tools:** Claude Code (Anthropic's CLI agent) for the initial implementation, and OpenAI Codex for a subsequent code review, local verification, and Git repository preparation.

## What the AI did
- Helped turn the brief into a written plan (stack, data model, permissions, test strategy).
- Wrote most of the first draft of the Django API, the React UI, the seed command, the pytest suite, the Playwright suite and these documents, in phases I reviewed one at a time.
- Ran the code: migrations, seed (twice, to prove idempotency), pytest, a local API+UI stack, screenshots at desktop and 375 px, and the Playwright suite.

## How outputs were checked
- **Automated:** 46 pytest tests and 14 Playwright tests, run repeatedly against a fresh database (Playwright run twice back-to-back to prove repeatability). Assertions check outcomes (DB state, map state, HTTP status), not just that pages render.
- **Visual:** screenshots of the map (desktop/mobile), load dialog, auditor dashboard and users page were inspected.
- **Contract:** the evaluator conventions in the brief (SQLITE_PATH, EVAL_* seeding, JSON reporter, no `webServer`, HOST/PORT, health path) were checked against a clean-clone run, see README.

## Concrete corrections found during verification
- Playwright failed with HTTP 429 because every test logged in and tripped the API's login throttle → tokens are cached per role in the test helpers; the default limit was raised to 120/min.
- A test showed that DRF's built-in token is one-per-user, so signing out in one session signed the user out everywhere, which is wrong for a multi-session warehouse → replaced it with per-session hashed, expiring tokens, plus tests for independent sessions and expiry.
- A missing data migration (locations table empty in the test DB) was caught by the first pytest run.
- Mantine's `Table` no longer accepts a `size` prop (caught by the TypeScript build); the login label query matched the password-visibility button (fixed in tests).
- An unload badge was truncated ("UN…") in the movements table (visible in a screenshot) → fixed.

## Remaining uncertainty
- Not tested on real mobile devices or Safari/Firefox (Chromium emulation only); no automated accessibility audit.
- Hosted deployment is pending and still needs to be completed and verified before submission.
- Time-zone edge cases around DST are not an issue for Asia/Kolkata but are untested for other zones.

## Candidate review notes
_To be completed by me before submission: parts I read through and walked myself, anything I changed by hand._

## Codex review and verification — December 1, 2026
- Read the assessment, backend, frontend, setup commands, documentation, and test suites.
- Ran the production UI build, 46 passing pytest tests, and 14 passing Chromium Playwright tests against an isolated local database and running API/UI. Django system checks and the missing-migration check also passed.
- Inspected the desktop warehouse map and auditor dashboard in Chrome. The existing Playwright mobile-layout test passed; this review did not inspect a real mobile device.
- Additional simultaneous-load checks exposed SQLite lock contention: one request succeeded while the other returned HTTP 500 in each of 12 trials. Direct service calls confirmed `OperationalError: database is locked`. This remains an open issue despite the existing suite passing.
- Identified stale frontend permissions after an account role change and an unpopulated last-login field. These remain open issues.
- Prepared separate UI/API Git repositories using the candidate's personal GitHub noreply identity and expanded ignore rules for local environment files, database sidecars, and logs. With explicit candidate approval, created the two public repositories under `AmanShah1420`, pushed the initial commits, and verified that the remote commit hashes matched the local commits. Hosted deployment remains pending.
