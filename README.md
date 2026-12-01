# Warehouse Management System: UI

React + TypeScript (Vite, Mantine, TanStack Query, Recharts) front end for a 5×5 warehouse floor, with a Django REST Framework API.

| | |
|---|---|
| UI repo (this) | [AmanShah1420/warehouse-ui](https://github.com/AmanShah1420/warehouse-ui) |
| API repo | [AmanShah1420/warehouse-api](https://github.com/AmanShah1420/warehouse-api) · [API setup README](https://github.com/AmanShah1420/warehouse-api/blob/main/README.md) |
| Hosted UI / login | [warehouse-ui-amanshah1420.vercel.app](https://warehouse-ui-amanshah1420.vercel.app/) |
| Hosted API | [warehouse-api-amanshah1420.onrender.com](https://warehouse-api-amanshah1420.onrender.com/) · [health check](https://warehouse-api-amanshah1420.onrender.com/health/) |
| Docs | [DESIGN.md](DESIGN.md) · [AI_USAGE.md](AI_USAGE.md) |

**Demo users** (passwords are supplied separately): `demo_admin`, `demo_auditor`, `demo_technician`.

## What it does
Map with live status (polled every 3 s), pallet details, Load and Unload for technicians/admins, shuttle status for everyone, an auditor dashboard (counts, 7-day occupancy chart, pallet list, movements) and admin user management. Roles are enforced by the API; the UI only mirrors them. Responsive from 375 px up.

## Runtimes
Node.js 20.19+ on the 20.x line, or 22.12+ (verified on 22.14) · Python ≥ 3.11 for the API (verified on 3.11).

## Run locally
```bash
# 1. API (other repo)
python -m venv .venv && . .venv/bin/activate && pip install -r requirements.txt
export SQLITE_PATH=./db.sqlite3
export EVAL_ADMIN_PASSWORD=... EVAL_AUDITOR_PASSWORD=... EVAL_TECHNICIAN_PASSWORD=...   # your own disposable values
python manage.py migrate --noinput && python manage.py seed_demo
python manage.py runserver 127.0.0.1:8000 --noreload

# 2. UI (this repo)
npm install
VITE_API_BASE_URL=http://127.0.0.1:8000 npm start      # honours HOST and PORT (default 127.0.0.1:5173)
```
The API URL is read from `VITE_API_BASE_URL`, `REACT_APP_API_BASE_URL` or `API_BASE_URL` (first set wins; default `http://127.0.0.1:8000`) at dev/build time. The API must allow the UI origin via `CORS_ALLOWED_ORIGINS`.

With both repositories checked out as sibling folders and dependencies installed, `bash scripts/run-local.sh` starts both applications. It preserves the SQLite database, writes logs under `.local/`, and stops both servers on Ctrl-C or if either server exits. Export your disposable `EVAL_*` values first, or set `LOCAL_ENV_FILE` to an uncommitted shell environment file. Optional overrides: `API_DIR`, `SQLITE_PATH`, `API_PORT`, `UI_PORT`, `API_BASE_URL`, `UI_BASE_URL`. The launcher refuses `FRESH=1` and refuses an inherited `DATABASE_URL`; use the API's explicit demo-only reset command when needed.

## Hosted deployment
The UI is deployed on Vercel Hobby, the native Python API on a Render Free web service in Singapore, and the persistent PostgreSQL database on Neon Free in Singapore. No payment card, paid service, Docker container or custom domain was used. The production UI is accessible without a Vercel login; the application itself requires a demo login. Hosted passwords are supplied separately and are never committed.

The UI includes `vercel.json` (Vite build, `dist` output, SPA fallback for direct links such as `/dashboard`). `VITE_API_BASE_URL` points to the API's HTTPS origin. Vercel imports this repository's `main` branch; pushes trigger frontend deployments. Preview URLs are not included in the API's production CORS allowlist.

The API includes a free Render blueprint and a guarded hosted build script; see its [deployment instructions](https://github.com/AmanShah1420/warehouse-api#hosted-deployment). `DJANGO_ALLOWED_HOSTS` contains the actual API hostname and `CORS_ALLOWED_ORIGINS` allows the production UI origin. The backend secret key, database credentials and three different disposable hosted passwords are stored in Render's environment settings. This Render service uses the public repository URL, so API changes require **Manual Deploy → Deploy latest commit** in Render after pushing. It uses `.python-version` to select Python 3.11's latest supported patch.

Free-tier limitations: the API can sleep after inactivity and the first request can take about a minute to wake it; Neon can also suspend idle compute without deleting database data. Free provider usage quotas and availability apply. There is no paid uptime upgrade or artificial keep-alive job.

## Tests
```bash
npx playwright install chromium          # once
# API + UI already running, same EVAL_* values the API was seeded with:
export UI_BASE_URL=http://127.0.0.1:5173 API_BASE_URL=http://127.0.0.1:8000
export EVAL_ADMIN_PASSWORD=... EVAL_AUDITOR_PASSWORD=... EVAL_TECHNICIAN_PASSWORD=...
npm test                                 # honours PLAYWRIGHT_JSON_OUTPUT_FILE (default test-results/results.json)
```
No `webServer` is configured; the suite expects running servers. Chromium only. Usernames come from `EVAL_*_USERNAME` (default `demo_*`).

**Results (local, December 1, 2026):** `pytest -q` — **56 passed**; `npm test` against running local UI/API — **17 passed, 0 failed, 0 skipped** (about one minute). `npm run build`, Django system checks, and the missing-migration check passed. The initial expanded browser run had 16 passes and one timeout: an exact password-field label selector did not account for the required-field marker. The selector was corrected and the entire suite passed on the next run against the same database. The production entry JavaScript chunk fell from approximately 978 kB to 463 kB before compression (143 kB gzip); charts and dialogs load separately. Real mobile devices and non-Chromium browsers remain unverified.

Additional local checks: 12 rounds of simultaneous HTTP loads and double unloads (48 requests) produced exactly 12 load successes, 12 unload successes and 24 expected conflicts, with no HTTP 500 responses. The launcher was started and stopped twice against one SQLite database; a newly loaded pallet survived the restart, both child servers stopped, and `FRESH=1` was refused without modifying the database. JSON reports are generated by the configured full Playwright reporter; raw reports, traces and credentials are not committed.

**Hosted results (December 1, 2026):** all **17 Chromium Playwright tests passed**, with no failures or skips, against the public Vercel UI and Render API backed by Neon PostgreSQL (about 1.7 minutes). Run with the separately supplied hosted `EVAL_*` credentials, `UI_BASE_URL=https://warehouse-ui-amanshah1420.vercel.app`, `API_BASE_URL=https://warehouse-api-amanshah1420.onrender.com`, and `npm test -- --trace=off`. Anonymous HTTPS access and direct SPA routes were checked, as were CORS, all three demo roles and the PostgreSQL schema/constraints. The first hosted run had 16 passes and one failure because a test recorded the initial “Loading…” label as its baseline; the test now waits for the expected occupied cell before recording counts, and the full rerun passed. Hosted traces were disabled and report output was checked/redacted for demo passwords.

Persistence was checked across a real Render redeploy: a newly loaded pallet retained its ID, location, product and quantity after the latest API commit went live. All three demo logins still worked. The test pallet was then unloaded, its audit row remained in PostgreSQL, and the warehouse returned to 12 occupied / 12 free with today's history point matching the map.

Coverage: login (bad/good/refresh/sign-out), independent sessions, load via dialog → map → details → unload, client + server validation, stale location conflicts, simultaneous requests for one cell, full warehouse → unload → loading re-enabled, stale unload HTTP 409, auditor read-only (UI + API 403), technician blocked from dashboard/users, unauthenticated 401, shuttle page for all roles, dashboard counts vs. live state, search empty/error states, cross-session sync inside 5 s, admin creates user → live role changes and redirect → access removed without reload → blocked, password-dialog draft/error isolation, mobile 375 px layout.
Tests create uniquely named pallets (`E2E-…`) in free cells and unload them afterwards. Users created by the admin test are deactivated, not deleted (the API has no hard delete by design), so each run leaves one inactive `e2e_…` account.

## Known limitations
- SQLite serialises writes. Stock operations retry recognised lock errors up to four attempts; prolonged contention returns HTTP 503 with a retry message and `Retry-After: 1`. Successful competing operations on the same pallet/location return a conflict to the loser.
- Updates use polling (3 s map, 5 s dashboard), not push.
- Tokens live in `localStorage` (XSS trade-off, see DESIGN.md); sessions expire after 12 h.
- No hard delete of users; admin accounts can't be created or edited via the API (use `seed_demo` for the demo admin). Django's `createsuperuser` does not assign this app's custom admin role automatically.
- Hosted free tier may cold-start (first request can take ~30–60 s).
- Unfinished/deferred items are listed in DESIGN.md.
