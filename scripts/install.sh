#!/usr/bin/env bash
set -euo pipefail

# Personal Agent (@personal-agent/dsh-bundle) installer for DeepSeek Harness Desktop (macOS & Linux).
# Usage:
#   ./install.sh                                      # auto-detect latest bundle .tgz next to this script
#   ./install.sh /path/to/personal-agent-dsh-bundle.tgz
#   ./install.sh https://.../personal-agent-dsh-bundle.tgz
# Options:
#   --no-restart          Install without restarting DeepSeek Harness automatically
#   --sha256 <hex>        Verify tarball against an explicit SHA-256 digest
#   --skip-verify         Skip SHA256SUMS.txt checksum verification
#   --force               Bypass host version compatibility warning
#   DSH_APP_PATH          Override DeepSeek Harness installation directory

NO_RESTART=0
SKIP_VERIFY=0
FORCE=0
EXPECTED_SHA=""
SOURCE=""

while [[ $# -gt 0 ]]; do
  case "$1" in
    --no-restart) NO_RESTART=1; shift ;;
    --skip-verify) SKIP_VERIFY=1; shift ;;
    --force) FORCE=1; shift ;;
    --sha256) EXPECTED_SHA="${2:-}"; shift 2 ;;
    -h|--help)
      sed -n '3,16p' "$0"
      exit 0
      ;;
    *) SOURCE="$1"; shift ;;
  esac
done

OS="$(uname -s)"
if [[ "$OS" != "Darwin" && "$OS" != "Linux" ]]; then
  echo "Error: install.sh supports macOS and Linux. On Windows, use install.ps1." >&2
  exit 1
fi

find_resources_dir() {
  if [[ "$OS" == "Darwin" ]]; then
    for candidate in \
      "${DSH_APP_PATH:-}" \
      "/Applications/DeepSeek Harness.app" \
      "$HOME/Applications/DeepSeek Harness.app"; do
      if [[ -n "$candidate" && -d "$candidate/Contents/Resources" ]]; then
        echo "$candidate|$candidate/Contents/Resources"
        return 0
      fi
    done
  else
    for candidate in \
      "${DSH_APP_PATH:-}" \
      "/opt/DeepSeek Harness" \
      "/usr/lib/deepseek-harness" \
      "$HOME/.local/share/deepseek-harness"; do
      if [[ -n "$candidate" && -d "$candidate/resources" ]]; then
        echo "$candidate|$candidate/resources"
        return 0
      elif [[ -n "$candidate" && -d "$candidate/runtime" ]]; then
        echo "$candidate|$candidate"
        return 0
      fi
    done
  fi
  return 1
}

FOUND="$(find_resources_dir || true)"
if [[ -z "$FOUND" ]]; then
  echo "Error: DeepSeek Harness installation not found. Set DSH_APP_PATH or install DeepSeek Harness first." >&2
  exit 1
fi
DSH_APP="${FOUND%%|*}"
RESOURCES_DIR="${FOUND#*|}"

NODE_BIN="$RESOURCES_DIR/runtime/primary-runtime/dependencies/node/bin/node"
if [[ ! -x "$NODE_BIN" ]]; then
  NODE_BIN="$(command -v node || true)"
fi
PNPM_CJS="$RESOURCES_DIR/runtime/primary-runtime/dependencies/pnpm/bin/pnpm.cjs"
if [[ -z "$NODE_BIN" || ! -f "$PNPM_CJS" ]]; then
  echo "Error: Could not locate DeepSeek Harness bundled node/pnpm under: $RESOURCES_DIR" >&2
  exit 1
fi

# Host version compatibility check (advisory unless incompatible major/minor)
if [[ "$OS" == "Darwin" && -f "$DSH_APP/Contents/Info.plist" ]]; then
  HOST_VER="$(defaults read "$DSH_APP/Contents/Info.plist" CFBundleShortVersionString 2>/dev/null || true)"
  if [[ -n "$HOST_VER" ]]; then
    echo "Detected DeepSeek Harness Desktop v$HOST_VER"
    if [[ "$FORCE" -eq 0 && ! "$HOST_VER" =~ ^0\.2\. ]]; then
      echo "Error: DeepSeek Harness v$HOST_VER may be incompatible with this bundle (expects >=0.2.2-rc.5 <0.3.0). Pass --force to override." >&2
      exit 1
    fi
  fi
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TMP_DIR=""
cleanup() {
  if [[ -n "$TMP_DIR" && -d "$TMP_DIR" ]]; then
    rm -rf "$TMP_DIR"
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

SUMS_FILE=""
if [[ "$SOURCE" =~ ^https?:// ]]; then
  TMP_DIR="$(mktemp -d "${TMPDIR:-/tmp}/dsh-pa-install-XXXXXX")"
  TGZ_NAME="$(basename "${SOURCE%%\?*}")"
  TGZ_PATH="$TMP_DIR/$TGZ_NAME"
  echo "Downloading $SOURCE ..."
  curl -fsSL "$SOURCE" -o "$TGZ_PATH"
  if [[ "$SKIP_VERIFY" -eq 0 && -z "$EXPECTED_SHA" ]]; then
    REMOTE_SUMS="${SOURCE%/*}/SHA256SUMS.txt"
    if curl -fsSL "$REMOTE_SUMS" -o "$TMP_DIR/SHA256SUMS.txt" 2>/dev/null; then
      SUMS_FILE="$TMP_DIR/SHA256SUMS.txt"
    fi
  fi
else
  TGZ_PATH="$(cd "$(dirname "$SOURCE")" && pwd)/$(basename "$SOURCE")"
  if [[ ! -f "$TGZ_PATH" ]]; then
    echo "Error: Bundle file not found: $TGZ_PATH" >&2
    exit 1
  fi
  if [[ "$SKIP_VERIFY" -eq 0 && -z "$EXPECTED_SHA" && -f "$(dirname "$TGZ_PATH")/SHA256SUMS.txt" ]]; then
    SUMS_FILE="$(dirname "$TGZ_PATH")/SHA256SUMS.txt"
  fi
fi

compute_sha256() {
  if command -v shasum >/dev/null 2>&1; then
    shasum -a 256 "$1" | awk '{print $1}'
  elif command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$1" | awk '{print $1}'
  else
    "$NODE_BIN" -e 'const c=require("crypto"),f=require("fs");console.log(c.createHash("sha256").update(f.readFileSync(process.argv[1])).digest("hex"))' "$1"
  fi
}

if [[ "$SKIP_VERIFY" -eq 0 ]]; then
  TGZ_BASE="$(basename "$TGZ_PATH")"
  if [[ -z "$EXPECTED_SHA" && -n "$SUMS_FILE" ]]; then
    EXPECTED_SHA="$(awk -v f="$TGZ_BASE" '$2 == f {print $1; exit}' "$SUMS_FILE")"
  fi
  if [[ -n "$EXPECTED_SHA" ]]; then
    ACTUAL_SHA="$(compute_sha256 "$TGZ_PATH")"
    if [[ "$ACTUAL_SHA" != "$EXPECTED_SHA" ]]; then
      echo "Error: SHA-256 checksum mismatch for $TGZ_BASE" >&2
      echo "  expected: $EXPECTED_SHA" >&2
      echo "  actual:   $ACTUAL_SHA" >&2
      exit 1
    fi
    echo "Verified SHA-256 checksum ($TGZ_BASE)."
  fi
fi

PROFILE_DIR="${DSH_HOME:-$HOME/.dsh}/profiles/desktop"
if [[ ! -d "$PROFILE_DIR" ]]; then
  echo "Error: Desktop profile directory not found: $PROFILE_DIR (launch DeepSeek Harness once first)." >&2
  exit 1
fi

stop_pa_kernels_by_discovery() {
  local pa_home="${DS_DOT_HOME:-$HOME/.ds-dot}"
  [[ -d "$pa_home/accounts" ]] || return 0
  while IFS= read -r gw; do
    [[ -f "$gw" ]] || continue
    local pid
    pid="$("$NODE_BIN" -e 'try{const d=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));if(Number.isInteger(d.pid)&&d.pid>1)console.log(d.pid)}catch{}' "$gw" 2>/dev/null || true)"
    if [[ -n "$pid" ]] && kill -0 "$pid" 2>/dev/null; then
      echo "Stopping existing PA kernel (PID $pid)..."
      kill -TERM "$pid" 2>/dev/null || true
      for _ in $(seq 1 20); do
        kill -0 "$pid" 2>/dev/null || break
        sleep 0.2
      done
    fi
  done < <(find "$pa_home/accounts" -maxdepth 4 -name "gateway.json" 2>/dev/null || true)
}

if [[ "$NO_RESTART" -eq 0 ]]; then
  if [[ "$OS" == "Darwin" ]] && pgrep -x "DeepSeek Harness" >/dev/null 2>&1; then
    echo "Stopping DeepSeek Harness..."
    osascript -e 'quit app "DeepSeek Harness"' >/dev/null 2>&1 || true
    for _ in $(seq 1 25); do
      pgrep -x "DeepSeek Harness" >/dev/null 2>&1 || break
      sleep 0.2
    done
  fi
fi

stop_pa_kernels_by_discovery

echo "Installing $(basename "$TGZ_PATH") into $PROFILE_DIR ..."
(cd "$PROFILE_DIR" && "$NODE_BIN" "$PNPM_CJS" add "$TGZ_PATH")

echo "Installed @personal-agent/dsh-bundle successfully."
if [[ "$NO_RESTART" -eq 0 && "$OS" == "Darwin" ]]; then
  echo "Launching DeepSeek Harness..."
  open "$DSH_APP"
else
  echo "Restart DeepSeek Harness to load the updated bundle."
fi
