# AI usage

**Tools:** Claude Code (Anthropic's CLI agent) for the initial implementation, and OpenAI Codex for code review, corrections, regression tests, local verification, Git repository preparation and deployment configuration.

## What the AI did
- Helped turn the brief into a written plan (stack, data model, permissions, test strategy).
- Wrote most of the first draft of the Django API, the React UI, the seed command, the pytest suite, the Playwright suite and these documents. Candidate review notes below remain to be completed by the candidate.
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
- Deployment and hosted Chromium verification are recorded below. Free provider cold starts, quotas and outages remain possible; no paid uptime service is used.
- Time-zone edge cases around DST are not an issue for Asia/Kolkata but are untested for other zones.

## Candidate review notes
_To be completed by me before submission: parts I read through and walked myself, anything I changed by hand._

## Codex review and verification — December 1, 2026
- Read the assessment, backend, frontend, setup commands, documentation, and test suites.
- Ran the production UI build, 46 passing pytest tests, and 14 passing Chromium Playwright tests against an isolated local database and running API/UI. Django system checks and the missing-migration check also passed.
- Inspected the desktop warehouse map and auditor dashboard in Chrome. The existing Playwright mobile-layout test passed; this review did not inspect a real mobile device.
- Additional simultaneous-load checks exposed SQLite lock contention: one request succeeded while the other returned HTTP 500 in each of 12 trials. Direct service calls confirmed `OperationalError: database is locked`. The follow-up below corrects this finding.
- Identified stale frontend permissions after an account role change and an unpopulated last-login field; the follow-up below corrects both findings.
- Prepared separate UI/API Git repositories using the candidate's personal GitHub noreply identity and expanded ignore rules for local environment files, database sidecars, and logs. With explicit candidate approval, created the two public repositories under `AmanShah1420`, pushed the initial commits, and verified that the remote commit hashes matched the local commits. The subsequent deployment is recorded below.

## Codex implementation and regression verification — December 1, 2026
- Added whole-transaction SQLite busy/locked retries to load and unload, a bounded one-second database lock wait, and a structured 503 with `Retry-After` when all attempts fail. Unexpected database errors are still raised. Added overlapping-request tests using separate DB connections and tests proving rollback, retry exhaustion and single movement creation.
- Updated successful login timestamps. Added visible-session role refresh every three seconds and on focus, cache clearing on role changes, automatic route/form updates, and protection against old-session responses clearing a newer login.
- Added warehouse-full and refresh feedback, search loading/empty/error states, password-dialog draft/error isolation, responsive user-creation fields and lazy-loaded pages/dialogs. Corrected runtime/admin-setup documentation and added a non-destructive local launcher, Vercel SPA routing and a Render Free native-Python configuration/build script.
- Verification: 56 backend tests passed. The first expanded Playwright run had 16 passes and one timeout because an exact label selector missed a required-field marker. After correcting the selector, all 17 Chromium tests passed against the running local API/UI and the same isolated database, with no skips. Production build and Django checks passed; the entry JavaScript chunk is about 463 kB before compression, compared with about 978 kB in the baseline.
- Repeated the original contention scenario over real HTTP: 12 simultaneous-load pairs and 12 double-unload pairs (48 requests) yielded only the expected 201/200/409 responses. Started/stopped the versioned launcher twice in isolated checkouts and verified that a loaded pallet survived restart, child servers stopped and `FRESH=1` could not change the database. The search-error browser check deliberately injects a 503 response; all normal warehouse workflows use the real local API/database.
- At that stage deployment files were prepared but hosting was unverified; the subsequent deployment is recorded below. Candidate technical ownership and the review notes above cannot be supplied by an AI verification run.

## Hosted deployment and verification — December 1, 2026
- Used the candidate's signed-in dashboards to create Neon Free PostgreSQL and a native Python Render Free API in Singapore, plus a Vercel Hobby frontend. The candidate approved Vercel's GitHub installation scoped to `warehouse-ui` and completed Vercel's email verification. No payment card, paid hosting or Docker deployment was used.
- Generated three different disposable hosted demo passwords and a private Django secret. Database credentials and demo passwords were stored in Render's environment settings and private local files outside both public repositories. Only the public API URL was configured in Vercel.
- Verified PostgreSQL connectivity, 25 locations, database uniqueness/CHECK constraints, the unauthenticated API health endpoint, all three demo logins, map/history/shuttle data and backend role restrictions. Verified anonymous public UI access, direct SPA links and production CORS; inspected the live map and dashboard in Chrome.
- Ran the complete Chromium suite against the real HTTPS UI/API and PostgreSQL. The first hosted run had 16 passes and one failure: a test sampled “Loading…” before the map arrived. Added an assertion waiting for the occupied cell, then all 17 tests passed (0 failures/skips, about 1.7 minutes). Traces were disabled and captured output/report text was checked/redacted for hosted passwords. The search-error test deliberately simulates a 503; normal stock and account workflows use the live API.
- Updated the public README/design with service URLs, test results, free-tier limitations and the difference between Vercel auto-deploys and the public-URL Render service's manual deploys.
- Verified durable data across a real Render redeploy to the latest API commit: a test pallet kept its ID, location and quantity; all three demo accounts could still sign in. Unloaded the test pallet afterwards and verified its retained PostgreSQL row and matching map/history totals of 12 occupied / 12 free.
