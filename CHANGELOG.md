# Changelog

All notable changes to `dsh-pa` are documented in this file. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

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
