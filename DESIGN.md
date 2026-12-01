# Design

## 1. Interpretation of the brief
A 5×5 grid, columns A–E, rows 1–5. **A1** is the transfer point and never stores a pallet; the other **24** cells each hold at most one pallet. Operations are instantaneous. *Load* = palletise at A1 + shuttle to a free storage cell. *Unload* = shuttle returns the pallet to A1, and it leaves stock (no tray-clear step).

## 2. Architecture
```
React SPA (Vite)  ──HTTPS/JSON──▶  Django + DRF  ──▶  SQLite (local) / Postgres (hosted)
 TanStack Query polling             services.py (all state changes)      same schema + constraints
```
Backend layers: `views` (HTTP, permissions) → `serializers` (input validation/normalisation) → `services` (transactions, business rules) → models/constraints. Frontend: pages per route, a small `api.ts` client, `auth.tsx` context, TanStack Query for caching/polling.

### Data model
| Table | Notes |
|---|---|
| `User` | extends Django user; `role` ∈ admin/auditor/technician; `is_active=false` = access removed |
| `Location` | `code` PK (A1..E5), 25 rows created by a data migration |
| `Pallet` | number, barcode, product, quantity, `status` (in_stock/unloaded), `location` (null once unloaded), loaded/unloaded timestamps and users |
| `Movement` | append-only log of load/unload (who, where, when) |
| `Shuttle` | identifier, status, battery % (read-only in the app) |
| `AuthToken` | one row per login session; SHA-256 of the token, expiry |

Unloaded pallets are **kept**, not deleted: that is what makes history, audit and the chart possible.

### Invariants enforced in the database
Partial unique constraints (only over `in_stock` rows): one pallet per location, unique pallet number, unique barcode. CHECKs: quantity > 0; `in_stock ⇔ location set`; never at A1; battery ≤ 100. So even concurrent requests or a code bug can't produce two pallets in one cell. The service layer checks first to give friendly messages and maps any residual `IntegrityError` to HTTP 409.

## 3. Roles and permissions (enforced in DRF permission classes)
| | admin | auditor | technician |
|---|:-:|:-:|:-:|
| login, map, pallet details, shuttle | ✓ | ✓ | ✓ |
| dashboard, movements | ✓ | ✓ | ✗ |
| load / unload | ✓ | ✗ | ✓ |
| user administration | ✓ | ✗ | ✗ |

The UI hides unavailable actions and redirects, but every rule is tested directly against the API (`tests/test_api.py::test_role_matrix`, Playwright RBAC tests).

## 4. Key workflows and decisions
- **Load** (`POST /api/pallets/load/`): input is trimmed and normalised (pallet number and barcode upper-cased so uniqueness is case-insensitive; charset-restricted; quantity 1–100 000). In one transaction: lock the target location, reject A1 / unknown / occupied, reject a pallet number or barcode already in stock, create pallet + movement. Failure responses use one envelope `{code, message, fields}` so the form can highlight fields. Pallet numbers and barcodes may be reused after a pallet is unloaded.
- **Unload** (`POST /api/locations/{code}/unload/`): the request carries the `pallet_id` the user saw. If the cell is now empty or holds a different pallet → 409 and the UI refreshes. This prevents a stale screen from unloading someone else's pallet. Double-submit is harmless (second call → 409). The UI asks for a confirmation click.
- **Live updates**: the map polls `GET /api/locations/` every 3 s (paused when the tab is hidden, refetched on focus and after each mutation); worst case ≈ 3 s + request time, inside the 5 s target. One compact payload with the whole floor.
- **Auth**: opaque bearer token per login (stored hashed, 12 h expiry). Logout revokes only that session; deactivating a user or resetting a password revokes all of that user's sessions immediately. The frontend checks `/auth/me/` every 3 s while visible and on focus. A role change clears cached data, updates navigation/actions, closes a prohibited load form, and redirects a newly unauthorised dashboard view. Requests from an old login cannot overwrite a newer session. Successful login updates `last_login`. Login is rate-limited (120/min per client, configurable). Chosen over cookies because the hosted UI and API are on different domains. Trade-off: token in `localStorage` is readable by injected script; mitigated by React's escaping, no `dangerouslySetInnerHTML`, and expiry.
- **User administration**: admin can create auditor/technician users, change their role, remove/restore access, and set passwords (validated by Django's validators). Admin accounts are deliberately not creatable/editable via the API (no privilege-escalation path, no "last admin" lockout); an admin can change their own password. "Remove access" deactivates rather than deletes so audit records keep their author.
- **Shuttle**: single row in the DB, read-only.

## 5. The historical chart
Each bar is **the number of occupied storage locations at 23:59:59 local time (Asia/Kolkata) of that day**; free = 24 − occupied. **Today's bar is live** (evaluated "now", not a forecast), so it always equals the current map. Computed from pallet intervals: a pallet counts at time T iff `loaded_at ≤ T` and (`unloaded_at` is null or `> T`). A pallet loaded and unloaded the same day therefore does not appear in that day's bar: this is an end-of-day snapshot, not a peak.

Sample history: `seed_demo` replays ~8 days of loads/unloads in order with a fixed RNG seed (`20261129`) relative to the date it runs, so the sequence is reproducible, the final state matches the current map, and the chart's last point equals the live count (asserted in tests). Demo pallets are numbered `DEMO-nnnn`; the seed never adds history if non-demo stock exists.

## 6. Local vs hosted
Same code and schema. Local uses SQLite (`SQLITE_PATH`); hosted uses `DATABASE_URL` (Postgres) because free web hosts have ephemeral disks. SQLite ignores `select_for_update`, so constraints preserve uniqueness while lock contention needs separate handling: each stock operation retries its entire rolled-back transaction up to four times, using a one-second SQLite lock timeout and 25/50/100 ms backoff. Re-reading after rollback detects a competing winner and returns 409. If SQLite stays locked, the API returns a useful 503 with `Retry-After: 1`, without partial stock or movement changes. PostgreSQL retains row locking; unrelated database errors are not treated as SQLite contention.

The hosted application uses Vercel Hobby for static UI assets, a native-Python Render Free web service for the API, and persistent Neon Free PostgreSQL. Both API and database are in Singapore. Vercel SPA rewrites preserve direct links. Render builds from the public API repository URL using the guarded build script; API updates require a manual deploy, while GitHub-connected Vercel follows UI pushes. Hosted secrets stay in environment settings, separate from Git. Only the production UI origin is allowed by API CORS. Page/dialog code is loaded on demand so the warehouse map does not download the chart up front. The local launcher preserves data; reset is a separate explicit operation.

## 7. Testing
- `pytest` (API): role × endpoint matrix, validation, conflicts, stale unload, DB invariants, history maths at day boundaries, token/session behaviour, last-login timestamps, seed idempotency, overlapping loads/unloads with independent connections, rollback/retry and exhausted-lock responses.
- Playwright (UI + live API): see README for the list. Waits use web-first assertions; the sync test asserts the 5 s bound.

## 8. Deferred / known gaps
Server push (SSE/WebSocket) instead of polling; hard-delete/GDPR flows; password-change self-service for non-admins; audit-log filtering UI; per-user login lockout; automated accessibility audit (labels, text+icon status and keyboard focus are in place, but no axe run). The current-stock table has at most 24 rows, so its API page size of 25 covers the whole warehouse without pagination. Real mobile devices, Safari and Firefox still need verification. Free hosted compute can sleep or hit usage quotas; ordinary cold starts are a documented limitation.
