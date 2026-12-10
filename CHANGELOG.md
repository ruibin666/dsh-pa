# Changelog

All notable changes to `dsh-pa` are documented in this file. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.3.59] - 2026-12-10

### Added
- **Offline Dreaming engine (`pa-dreaming`)**: new independent sleep-time compute plugin with Outbox↔Inbox stimulus-response pair collection, stateful rolling dream session (`working_notes` + `open_hypotheses`), Wiki entity consolidation & broken-link repair, Clue→Proactive Rule promotion, provenance verification, destructive circuit-breaker staging, daily token/run budget gating, and one-click run rollback via `/api/v1/dreaming/*`.
- **Bidirectional background tasks & approval sync (`pa-tasks`, `pa-host-bridge`, `pa-core`)**: enhanced DSH task driver, Desktop task executor bridge, and approval state synchronization.
- **Quiet handoff (`pa-foreground`)**: smoother silent handoff from slow foreground turns into background tasks.

### Fixed
- **Host bridge dreaming allowlist (`pa-host-bridge`)**: allowlisted `/api/v1/dreaming/status`, `/api/v1/dreaming/runs`, `/api/v1/dreaming/runs/:id`, `/api/v1/dreaming/run`, and `/api/v1/dreaming/runs/:id/rollback`.
- **Dreaming budget polling (`pa-dreaming`)**: skipped background `tick()` early when daily budget is exhausted instead of writing repeated `skipped_budget` run records.
- **Workspace dependency alignment (`pa-host-bridge`)**: switched internal `@personal-agent/client` dependency to `file:../pa-client` and refreshed `package-lock.json`.

## [0.3.53] - 2026-12-06

### Fixed
- **Chat bubble text overflow & currency `$` misparsing (`pa-desktop-ui`)**:
  - Added `escapeNonMathDollars()` preprocessing before `MarkdownText` rendering so currency/prose dollar pairs (e.g. `$30 ... $90`, `$8 和 $30`, `$10-$20`) are not misparsed as non-wrapping KaTeX inline math, while preserving real inline/display math (`$E = mc^2$`, `$$...$$`), inline code, and fenced code blocks.
  - Added defensive overflow containment CSS on `.pa-message-bubble` (`overflow-x: clip`), `.pa-feedback` (`grid-template-columns: minmax(0, 1fr)`), and `.pa-message-markdown` (`.katex` / `.katex-display` horizontal scrolling and paragraph/list/image bounds).

## [0.3.52] - 2026-12-06

### Fixed
- **Windows discovery compatibility**: skipped POSIX `stat.mode & 0o077` bitmask checks on `win32` in `pa-client/src/discovery.js` while preserving symlink rejection via `lstat`, file size bounds, and live `/health` verification.
- **Windows & Linux CLI discovery and hidden spawn**: added cross-platform `dsh` CLI path resolution (`resources/`, `dsh.cmd`/`dsh.exe`, `LOCALAPPDATA`, `ProgramFiles`, `/opt`, `/usr/lib`, `~/.local/share`, and `PATH` fallback), `shell: true` for Windows `.cmd`/`.bat` execution, and `windowsHide: true` to prevent console window flashes.
- **Cross-platform packaging & file permissions**: normalized backslash path filters in `scripts/pack-suite.js` / `scripts/export-oss.js`, enabled `shell: true` for `npm pack` on Windows, and guarded POSIX `chmodSync` in `pa-im/src/store.js`.

### Added
- 3-OS GitHub Actions CI matrix (`ubuntu-latest`, `macos-latest`, `windows-latest`) running all 120 tests, packaging, and `SHA256SUMS.txt` verification on every push.

## [0.3.51] - 2026-12-06

### Fixed
- Fixed Node 22 event-loop drain in `pa-foreground` auto-handoff timer (`dsh-runner.js`), ensuring all 120 tests pass on both Node 22 CI and Node 26.

### Added
- Cross-platform installers: Linux support in `scripts/install.sh` & `scripts/uninstall.sh`, plus native Windows PowerShell scripts `scripts/install.ps1` & `scripts/uninstall.ps1`.
- Automatic `SHA256SUMS.txt` generation in `scripts/pack-suite.js` and SHA-256 verification + host version check in installers.
- Explicit runtime configuration validation in `apply(ctx, config)` for `pa-core`, `pa-gateway`, `pa-foreground`, `pa-proactive`, `pa-init`, and `pa-host-bridge`.
- Comprehensive configuration & permissions reference in `docs/CONFIGURATION.md`.

### Changed
- Unified all 16 workspace plugin versions to `0.3.51`.
- Relaxed `engines.dsh` from exact `0.2.2-rc.5` to `>=0.2.2-rc.5 <0.3.0` and declared injected DSH Desktop UI modules as optional `peerDependencies`.
- Added full open-source package metadata (`license`, `author`, `repository`, `homepage`, `bugs`, `keywords`) and removed `private: true` from `@personal-agent/dsh-bundle`.
- Replaced broad `pkill -f` shutdown in installers with precise PID termination via `gateway.json`.

## [0.3.50] - 2026-12-06

### Added
- Initial open-source release of `dsh-pa` (16-plugin Personal Agent suite for DeepSeek Harness Desktop).
- Silent `pa-init` bootstrap with dynamic `dsh` CLI discovery and automatic kernel version reconciliation on upgrade.
- Self-contained single-tarball packaging (`npm run pack:suite`) with allowlisted runtime files.
