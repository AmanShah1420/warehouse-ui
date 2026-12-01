# Warehouse Management System: UI

React + TypeScript (Vite, Mantine, TanStack Query, Recharts) front end for a 5×5 warehouse floor, with a Django REST Framework API.

| | |
|---|---|
| UI repo (this) | [AmanShah1420/warehouse-ui](https://github.com/AmanShah1420/warehouse-ui) |
| API repo | [AmanShah1420/warehouse-api](https://github.com/AmanShah1420/warehouse-api) · [API setup README](https://github.com/AmanShah1420/warehouse-api/blob/main/README.md) |
| Hosted UI / API | Pending deployment |
| Docs | [DESIGN.md](DESIGN.md) · [AI_USAGE.md](AI_USAGE.md) |

**Demo users** (passwords are supplied separately): `demo_admin`, `demo_auditor`, `demo_technician`.

## What it does
Map with live status (polled every 3 s), pallet details, Load and Unload for technicians/admins, shuttle status for everyone, an auditor dashboard (counts, 7-day occupancy chart, pallet list, movements) and admin user management. Roles are enforced by the API; the UI only mirrors them. Responsive from 375 px up.

## Runtimes
Node.js ≥ 20 (developed on 22) · Python ≥ 3.11 for the API.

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

## Tests
```bash
npx playwright install chromium          # once
# API + UI already running, same EVAL_* values the API was seeded with:
export UI_BASE_URL=http://127.0.0.1:5173 API_BASE_URL=http://127.0.0.1:8000
export EVAL_ADMIN_PASSWORD=... EVAL_AUDITOR_PASSWORD=... EVAL_TECHNICIAN_PASSWORD=...
npm test                                 # honours PLAYWRIGHT_JSON_OUTPUT_FILE (default test-results/results.json)
```
No `webServer` is configured; the suite expects running servers. Chromium only. Usernames come from `EVAL_*_USERNAME` (default `demo_*`).

**Results (local, 2026-11-29):** 14 passed, 0 failed, 0 skipped, run twice back-to-back on the same database. API unit/integration tests: `pytest`, 46 passed.

Coverage: login (bad/good/refresh/sign-out), independent sessions, load via dialog → map → details → unload, client + server validation, two-session race for one cell, stale unload, auditor read-only (UI + API 403), technician blocked from dashboard/users, unauthenticated 401, shuttle page for all roles, dashboard counts vs. live state, cross-session sync inside 5 s, admin creates user → user logs in → access removed → blocked, mobile 375 px layout.
Tests create uniquely named pallets (`E2E-…`) in free cells and unload them afterwards. Users created by the admin test are deactivated, not deleted (the API has no hard delete by design), so each run leaves one inactive `e2e_…` account.

## Known limitations
- Simultaneous SQLite stock writes can currently return HTTP 500 due to database lock contention; stock constraints remain enforced. This was reproduced during the December 1 review and remains to be fixed.
- Updates use polling (3 s map, 5 s dashboard), not push.
- Tokens live in `localStorage` (XSS trade-off, see DESIGN.md); sessions expire after 12 h.
- No hard delete of users; admin accounts can't be created or edited via the API (use `seed_demo` / `createsuperuser`).
- Hosted free tier may cold-start (first request can take ~30–60 s).
- Unfinished/deferred items are listed in DESIGN.md.
