# AI usage

## Tools and contributions

I used **Claude Code** for the initial React/TypeScript and Django REST Framework implementation, including sample data, tests and draft documentation. I then used **OpenAI Codex** for an independent code review, corrective code changes, regression tests and additional verification.

## My workflow

After the initial build, I requested a plain-language explanation of the problem, architecture and application flows, followed by a review against the assessment brief. I asked for the identified improvements to be implemented and tested locally before the changes were committed and pushed.

The review identified specific scenarios and proposed fixes; I requested that those corrections be carried through and verified.

## Examples of review and correction

- **Concurrent stock operations:** The original passing suite covered a stale screen, but did not overlap the requests. Additional simultaneous requests exposed SQLite lock errors returning HTTP 500. The correction retries the complete rolled-back transaction, preserves database constraints and returns a structured temporary-busy response when retries are exhausted. Regression tests cover competing loads, duplicate identifiers, double unloads, rollback and retry exhaustion.
- **Permissions in an open session:** Backend restrictions were already enforced, but an open frontend could retain the user's previous role. The UI now refreshes permissions, clears cached data, closes prohibited forms and redirects restricted pages after a role change.
- **Session and account behaviour:** Verification covers independent login sessions, token expiry/revocation and removal of user access. Successful login now records the last-login timestamp. Password dialogs clear drafts and errors when reopened.
- **Browser-test reliability:** Verification exposed a required-field label mismatch and a test that captured the initial loading message as its baseline. The selectors and readiness assertion were corrected, then the complete suites were rerun. The initial failures and final results are recorded in the README.

## Final verification

| Check | Recorded result |
| --- | --- |
| Backend tests against local SQLite | 56 passed |
| Playwright against the local UI and API | 17 passed, no failures or skips |
| Playwright against the public application and PostgreSQL | 17 passed, no failures or skips |
| Production frontend build and Django checks | Passed |
| Additional overlapping HTTP load/unload checks | 48 requests with the expected success/conflict responses; no HTTP 500s |

Normal warehouse and account workflows exercise the real API and database. One browser error-state test deliberately simulates HTTP 503. Verification also confirmed that a pallet persisted across an API restart/rebuild. Commands, service links and fuller results are in [README.md](README.md); design choices and trade-offs are in [DESIGN.md](DESIGN.md).

## Limitations and responsibility

Browser coverage is Chromium, including mobile viewport emulation. Physical mobile devices, Safari, Firefox and an automated accessibility audit remain unverified.

I remain responsible for understanding and explaining the submitted code, its design decisions and its limitations, including the AI-generated parts.
