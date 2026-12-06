#!/usr/bin/env bash
set -euo pipefail

# Uninstall Personal Agent (@personal-agent/dsh-bundle) from DeepSeek Harness Desktop.
# Note: User data in ~/.ds-dot is preserved unless --purge-data is passed.
# Usage:
#   ./uninstall.sh
#   ./uninstall.sh --purge-data

PURGE_DATA=0
for arg in "$@"; do
  case "$arg" in
    --purge-data) PURGE_DATA=1 ;;
    -h|--help)
      sed -n '3,8p' "$0"
      exit 0
      ;;
  esac
done

find_dsh_app() {
  for candidate in \
    "${DSH_APP_PATH:-}" \
    "/Applications/DeepSeek Harness.app" \
    "$HOME/Applications/DeepSeek Harness.app"; do
    if [[ -n "$candidate" && -d "$candidate" ]]; then
      echo "$candidate"
      return 0
    fi
  done
  return 1
}

DSH_APP="$(find_dsh_app || true)"
if [[ -z "$DSH_APP" ]]; then
  echo "Error: DeepSeek Harness.app not found." >&2
  exit 1
fi

NODE_BIN="$DSH_APP/Contents/Resources/runtime/primary-runtime/dependencies/node/bin/node"
[[ ! -x "$NODE_BIN" ]] && NODE_BIN="$(command -v node || true)"
PNPM_CJS="$DSH_APP/Contents/Resources/runtime/primary-runtime/dependencies/pnpm/bin/pnpm.cjs"
PROFILE_DIR="${DSH_HOME:-$HOME/.dsh}/profiles/desktop"

if pgrep -x "DeepSeek Harness" >/dev/null 2>&1; then
  echo "Stopping DeepSeek Harness..."
  osascript -e 'quit app "DeepSeek Harness"' >/dev/null 2>&1 || true
  sleep 1
fi

pkill -f "pa-kernel.patch.yml" >/dev/null 2>&1 || true
pkill -f "start-dsh-kernel.js" >/dev/null 2>&1 || true

if [[ -d "$PROFILE_DIR" && -n "$NODE_BIN" && -f "$PNPM_CJS" ]]; then
  echo "Removing @personal-agent/dsh-bundle from $PROFILE_DIR ..."
  (cd "$PROFILE_DIR" && "$NODE_BIN" "$PNPM_CJS" remove @personal-agent/dsh-bundle) || true
fi

if [[ "$PURGE_DATA" -eq 1 ]]; then
  PA_HOME="${DS_DOT_HOME:-$HOME/.ds-dot}"
  echo "Removing data directory $PA_HOME and pa-kernel profile..."
  rm -rf "$PA_HOME" "${DSH_HOME:-$HOME/.dsh}/profiles/pa-kernel"
else
  echo "User data preserved at ${DS_DOT_HOME:-$HOME/.ds-dot} (pass --purge-data to remove)."
fi

echo "Uninstalled @personal-agent/dsh-bundle."
