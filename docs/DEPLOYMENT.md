# Packaging & Deployment

## Building a Distributable Release

```bash
npm install
npm run check
npm test
npm run pack:suite
```

`scripts/pack-suite.js` stages all 16 workspace plugins into a single self-contained npm tarball using `bundledDependencies` and each plugin's `package.json#files` allowlist (excluding `tests/`, `vendor/`, and development files).

Artifacts generated in `./dist/` (or a custom output directory passed as `node scripts/pack-suite.js <out-dir>`):

- `personal-agent-dsh-bundle-<version>.tgz` — Self-contained bundle (~300 KB)
- `SHA256SUMS.txt` — SHA-256 checksum for integrity verification
- `install.sh` / `uninstall.sh` — Zero-dependency macOS & Linux installers
- `install.ps1` / `uninstall.ps1` — Zero-dependency Windows PowerShell installers

## Installing on Target Machines

The installers require **only DeepSeek Harness Desktop** (they use the `node` and `pnpm` binaries bundled inside DeepSeek Harness):

### macOS & Linux

```bash
# 1. Auto-detect the latest .tgz in the same directory as install.sh (verifies SHA256SUMS.txt automatically)
./install.sh

# 2. Install a specific local tarball
./install.sh /path/to/personal-agent-dsh-bundle-0.3.52.tgz

# 3. Install directly from a GitHub Release URL
./install.sh https://github.com/ruibin666/dsh-pa/releases/download/v0.3.52/personal-agent-dsh-bundle-0.3.52.tgz

# Optional flags / environment overrides
./install.sh --no-restart
./install.sh --sha256 <expected-hex>
DSH_APP_PATH="$HOME/Applications/DeepSeek Harness.app" ./install.sh
```

### Windows (PowerShell)

```powershell
.\install.ps1
.\install.ps1 -Source .\personal-agent-dsh-bundle-0.3.52.tgz
.\install.ps1 -Source https://github.com/ruibin666/dsh-pa/releases/download/v0.3.52/personal-agent-dsh-bundle-0.3.52.tgz
```

## Upgrading

Run `./install.sh <new-version.tgz>`. On Desktop startup, `pa-init` automatically checks `/health` on any previously running kernel; if `bundle_version` differs, it stops the outdated kernel and `pa-host-bridge` starts the new version cleanly. User data in `~/.ds-dot` is preserved across upgrades.

## Uninstalling

```bash
./uninstall.sh                # Removes bundle from Desktop profile; keeps ~/.ds-dot
./uninstall.sh --purge-data   # Also removes ~/.ds-dot and ~/.dsh/profiles/pa-kernel
```

## Troubleshooting

- **`Desktop profile directory not found`**: Launch DeepSeek Harness Desktop at least once so `~/.dsh/profiles/desktop` is initialized, then re-run `install.sh`.
- **`dsh_cli_not_found`**: Set `DSH_APP_PATH` (for `install.sh`) or `DSH_CLI_BIN` (for standalone kernel CLI execution) if DeepSeek Harness is installed in a non-standard directory.
- **Inspecting live kernel health**:
  ```bash
  node -e 'import("./plugins/pa-client/src/discovery.js").then(async m => console.log(await (await m.discover()).health()))'
  ```
