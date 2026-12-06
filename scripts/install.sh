#!/usr/bin/env bash
set -euo pipefail

# Personal Agent (@personal-agent/dsh-bundle) one-line installer for DeepSeek Harness Desktop.
# Usage:
#   ./install.sh                                      # auto-detect latest bundle .tgz next to this script
#   ./install.sh /path/to/personal-agent-dsh-bundle.tgz
#   ./install.sh https://.../personal-agent-dsh-bundle.tgz
# Options:
#   --no-restart    Install without restarting DeepSeek Harness automatically
#   DSH_APP_PATH    Override DeepSeek Harness.app location

NO_RESTART=0
SOURCE=""
for arg in "$@"; do
  case "$arg" in
    --no-restart) NO_RESTART=1 ;;
    -h|--help)
      sed -n '3,12p' "$0"
      exit 0
      ;;
    *) SOURCE="$arg" ;;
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
  echo "Error: DeepSeek Harness.app not found. Set DSH_APP_PATH or install DeepSeek Harness first." >&2
  exit 1
fi

NODE_BIN="$DSH_APP/Contents/Resources/runtime/primary-runtime/dependencies/node/bin/node"
if [[ ! -x "$NODE_BIN" ]]; then
  NODE_BIN="$(command -v node || true)"
fi
PNPM_CJS="$DSH_APP/Contents/Resources/runtime/primary-runtime/dependencies/pnpm/bin/pnpm.cjs"
if [[ -z "$NODE_BIN" || ! -f "$PNPM_CJS" ]]; then
  echo "Error: Could not locate DeepSeek Harness bundled node/pnpm inside: $DSH_APP" >&2
  exit 1
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TMP_TGZ=""
cleanup() {
  if [[ -n "$TMP_TGZ" && -f "$TMP_TGZ" ]]; then
    rm -f "$TMP_TGZ"
  fi
}
trap cleanup EXIT

if [[ -z "$SOURCE" ]]; then
  SOURCE="$(ls -t "$SCRIPT_DIR"/personal-agent-dsh-bundle-*.tgz 2>/dev/null | head -n 1 || true)"
fi
if [[ -z "$SOURCE" ]]; then
  echo "Error: No personal-agent-dsh-bundle-*.tgz specified or found in $SCRIPT_DIR" >&2
  exit 1
fi

if [[ "$SOURCE" =~ ^https?:// ]]; then
  TMP_TGZ="$(mktemp "${TMPDIR:-/tmp}/pa-bundle-XXXXXX.tgz")"
  echo "Downloading $SOURCE ..."
  curl -fsSL "$SOURCE" -o "$TMP_TGZ"
  TGZ_PATH="$TMP_TGZ"
else
  TGZ_PATH="$(cd "$(dirname "$SOURCE")" && pwd)/$(basename "$SOURCE")"
  if [[ ! -f "$TGZ_PATH" ]]; then
    echo "Error: Bundle file not found: $TGZ_PATH" >&2
    exit 1
  fi
fi

PROFILE_DIR="${DSH_HOME:-$HOME/.dsh}/profiles/desktop"
if [[ ! -d "$PROFILE_DIR" ]]; then
  echo "Error: Desktop profile directory not found: $PROFILE_DIR (launch DeepSeek Harness once first)." >&2
  exit 1
fi

if [[ "$NO_RESTART" -eq 0 ]] && pgrep -x "DeepSeek Harness" >/dev/null 2>&1; then
  echo "Stopping DeepSeek Harness..."
  osascript -e 'quit app "DeepSeek Harness"' >/dev/null 2>&1 || true
  sleep 1
fi

# Stop any previous independent PA kernel so the new version starts cleanly.
pkill -f "pa-kernel.patch.yml" >/dev/null 2>&1 || true
pkill -f "start-dsh-kernel.js" >/dev/null 2>&1 || true

echo "Installing $(basename "$TGZ_PATH") into $PROFILE_DIR ..."
(cd "$PROFILE_DIR" && "$NODE_BIN" "$PNPM_CJS" add "$TGZ_PATH")

echo "Installed @personal-agent/dsh-bundle successfully."
if [[ "$NO_RESTART" -eq 0 ]]; then
  echo "Launching DeepSeek Harness..."
  open -a "$DSH_APP"
else
  echo "Restart DeepSeek Harness to load the updated bundle."
fi
