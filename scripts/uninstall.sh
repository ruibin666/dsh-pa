#!/usr/bin/env bash
set -euo pipefail

# Uninstall Personal Agent (@personal-agent/dsh-bundle) from DeepSeek Harness Desktop (macOS & Linux).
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

OS="$(uname -s)"
find_resources_dir() {
  if [[ "$OS" == "Darwin" ]]; then
    for candidate in \
      "${DSH_APP_PATH:-}" \
      "/Applications/DeepSeek Harness.app" \
      "$HOME/Applications/DeepSeek Harness.app"; do
      if [[ -n "$candidate" && -d "$candidate/Contents/Resources" ]]; then
        echo "$candidate/Contents/Resources"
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
        echo "$candidate/resources"
        return 0
      elif [[ -n "$candidate" && -d "$candidate/runtime" ]]; then
        echo "$candidate"
        return 0
      fi
    done
  fi
  return 1
}

RESOURCES_DIR="$(find_resources_dir || true)"
NODE_BIN=""
PNPM_CJS=""
if [[ -n "$RESOURCES_DIR" ]]; then
  NODE_BIN="$RESOURCES_DIR/runtime/primary-runtime/dependencies/node/bin/node"
  PNPM_CJS="$RESOURCES_DIR/runtime/primary-runtime/dependencies/pnpm/bin/pnpm.cjs"
fi
[[ ! -x "$NODE_BIN" ]] && NODE_BIN="$(command -v node || true)"
PROFILE_DIR="${DSH_HOME:-$HOME/.dsh}/profiles/desktop"

if [[ "$OS" == "Darwin" ]] && pgrep -x "DeepSeek Harness" >/dev/null 2>&1; then
  echo "Stopping DeepSeek Harness..."
  osascript -e 'quit app "DeepSeek Harness"' >/dev/null 2>&1 || true
  for _ in $(seq 1 25); do
    pgrep -x "DeepSeek Harness" >/dev/null 2>&1 || break
    sleep 0.2
  done
fi

PA_HOME="${DS_DOT_HOME:-$HOME/.ds-dot}"
if [[ -d "$PA_HOME/accounts" && -n "$NODE_BIN" ]]; then
  while IFS= read -r gw; do
    [[ -f "$gw" ]] || continue
    pid="$("$NODE_BIN" -e 'try{const d=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));if(Number.isInteger(d.pid)&&d.pid>1)console.log(d.pid)}catch{}' "$gw" 2>/dev/null || true)"
    if [[ -n "$pid" ]] && kill -0 "$pid" 2>/dev/null; then
      kill -TERM "$pid" 2>/dev/null || true
    fi
  done < <(find "$PA_HOME/accounts" -maxdepth 4 -name "gateway.json" 2>/dev/null || true)
fi

if [[ -d "$PROFILE_DIR" && -n "$NODE_BIN" && -f "$PNPM_CJS" ]]; then
  echo "Removing @personal-agent/dsh-bundle from $PROFILE_DIR ..."
  (cd "$PROFILE_DIR" && "$NODE_BIN" "$PNPM_CJS" remove @personal-agent/dsh-bundle) || true
fi

if [[ "$PURGE_DATA" -eq 1 ]]; then
  echo "Removing data directory $PA_HOME and pa-kernel profile..."
  rm -rf "$PA_HOME" "${DSH_HOME:-$HOME/.dsh}/profiles/pa-kernel"
else
  echo "User data preserved at $PA_HOME (pass --purge-data to remove)."
fi

echo "Uninstalled @personal-agent/dsh-bundle."
