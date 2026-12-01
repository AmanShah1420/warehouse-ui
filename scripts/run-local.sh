#!/usr/bin/env bash
# Run sibling UI/API checkouts against SQLite without deleting existing data.
set -euo pipefail
UI_DIR="$(cd "$(dirname "$0")/.." && pwd)"
if [ -n "${LOCAL_ENV_FILE:-}" ]; then
  set -a
  source "$LOCAL_ENV_FILE"
  set +a
fi
if [ "${FRESH:-0}" != "0" ]; then
  echo 'Startup preserves data. Use reset_demo --confirm-db explicitly for a demo-only reset.' >&2
  exit 1
fi
if [ -n "${DATABASE_URL:-}" ]; then
  echo 'Unset DATABASE_URL before using this local SQLite launcher.' >&2
  exit 1
fi
API_DIR="${API_DIR:-$UI_DIR/../warehouse-api}"
API_DIR="$(cd "$API_DIR" && pwd)"
PYTHON="$API_DIR/.venv/bin/python"
if [ ! -x "$PYTHON" ]; then
  echo "Create $API_DIR/.venv and install the API requirements first." >&2
  exit 1
fi
API_PORT="${API_PORT:-8000}"
UI_PORT="${UI_PORT:-5173}"
export SQLITE_PATH="${SQLITE_PATH:-$API_DIR/db.sqlite3}"
export API_BASE_URL="${API_BASE_URL:-http://127.0.0.1:$API_PORT}"
export UI_BASE_URL="${UI_BASE_URL:-http://127.0.0.1:$UI_PORT}"
export VITE_API_BASE_URL="$API_BASE_URL"
export CORS_ALLOWED_ORIGINS="${CORS_ALLOWED_ORIGINS:-$UI_BASE_URL}"
mkdir -p "$(dirname "$SQLITE_PATH")" "$UI_DIR/.local"
API_PID=''
UI_PID=''
cleanup() {
  [ -z "$API_PID" ] || kill "$API_PID" 2>/dev/null || true
  [ -z "$UI_PID" ] || kill "$UI_PID" 2>/dev/null || true
}
trap cleanup EXIT
trap 'exit 130' INT TERM
cd "$API_DIR"
"$PYTHON" manage.py migrate --noinput
"$PYTHON" manage.py seed_demo
"$PYTHON" manage.py runserver "127.0.0.1:$API_PORT" --noreload > "$UI_DIR/.local/api.log" 2>&1 &
API_PID=$!
cd "$UI_DIR"
# Launch Vite directly so cleanup owns the actual server PID, not an npm wrapper.
HOST=127.0.0.1 PORT="$UI_PORT" node node_modules/vite/bin/vite.js > "$UI_DIR/.local/ui.log" 2>&1 &
UI_PID=$!
echo "API: $API_BASE_URL | UI: $UI_BASE_URL | Database preserved: $SQLITE_PATH"
echo "Logs: $UI_DIR/.local/api.log and $UI_DIR/.local/ui.log"
while kill -0 "$API_PID" 2>/dev/null && kill -0 "$UI_PID" 2>/dev/null; do sleep 1; done
echo 'A server stopped; see the local logs.' >&2
exit 1
