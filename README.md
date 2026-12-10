# dsh-pa

**Personal Agent plugin suite for [DeepSeek Harness](https://github.com/deepseek-ai) Desktop.**

`dsh-pa` extends DeepSeek Harness Desktop into a persistent, always-on personal assistant with an isolated background kernel, long-term memory, background task orchestration, scheduled timers, proactive care, external IM channels, and a native-styled Desktop UI — packaged as a single self-contained bundle.

## Highlights

- **Process-Isolated Architecture**: The Desktop UI (`pa-desktop-ui`) communicates over a local authenticated bridge (`pa-host-bridge`) with an independent `dsh-base` kernel (`pa-kernel`) so conversations, memory, timers, and background tasks stay isolated and resilient.
- **Zero-Config Bootstrap**: `pa-init` silently provisions `~/.ds-dot` and `~/.dsh/profiles/pa-kernel`, dynamically locates the host `dsh` CLI, and automatically upgrades outdated background kernel processes on Desktop restart.
- **Full Personal Agent Capabilities**:
  - Unified foreground dialogue with auto-handoff to background tasks (`pa-foreground`, `pa-tasks`)
  - Account-level and bot-level long-term memory with distillation & rollback (`pa-memory`)
  - Offline sleep-time compute engine for cross-session reflection, Wiki consolidation, and proactive rule evolution (`pa-dreaming`)
  - One-shot and recurring calendar timers & reminders (`pa-timers`)
  - High-risk command interception and natural-dialogue approval flow (`pa-approvals`)
  - Proactive check-ins with quiet hours and daily notification caps (`pa-proactive`)
  - Unified activity feed and real-time bot state aggregation (`pa-activity`, `pa-state`)
  - Pluggable IM channel runtime (`pa-im`)
  - Native Desktop UI with clipboard image/file paste, reactions, quotes, search, activity view, and settings (`pa-desktop-ui`)
- **Single-Bundle Distribution**: All 17 plugins and runtime launchers pack into one `.tgz` (~300 KB) with a zero-dependency installer that reuses DeepSeek Harness's bundled Node.js and pnpm.

## Quick Start

### Prerequisites

- **DeepSeek Harness Desktop** (`>=0.2.2-rc.5 <0.3.0`) installed and launched at least once (macOS, Linux, or Windows).
- For building from source: **Node.js >= 22.13.0**.

### Install (One-Line)

**macOS / Linux:**

```bash
curl -fsSL https://github.com/ruibin666/dsh-pa/releases/download/v0.3.59/install.sh -o /tmp/dsh-pa-install.sh && bash /tmp/dsh-pa-install.sh https://github.com/ruibin666/dsh-pa/releases/download/v0.3.59/personal-agent-dsh-bundle-0.3.59.tgz
```

**Windows (PowerShell):**

```powershell
Invoke-WebRequest https://github.com/ruibin666/dsh-pa/releases/download/v0.3.59/install.ps1 -OutFile $env:TEMP\dsh-pa-install.ps1; & $env:TEMP\dsh-pa-install.ps1 -Source https://github.com/ruibin666/dsh-pa/releases/download/v0.3.59/personal-agent-dsh-bundle-0.3.59.tgz
```

> Installers automatically verify `SHA256SUMS.txt` when present and stop existing kernels via their `gateway.json` PID before upgrading.

### Uninstall

```bash
# macOS / Linux
./scripts/uninstall.sh                # Keeps user data in ~/.ds-dot
./scripts/uninstall.sh --purge-data   # Removes ~/.ds-dot and pa-kernel profile
```

```powershell
# Windows (PowerShell)
.\scripts\uninstall.ps1               # Keeps user data in %USERPROFILE%\.ds-dot
.\scripts\uninstall.ps1 -PurgeData
```

### Build & Test from Source

```bash
npm install
npm run check
npm test
npm run pack:suite   # Outputs dist/personal-agent-dsh-bundle-<version>.tgz + install.sh + uninstall.sh
```

## Documentation

- [Architecture Overview](./docs/ARCHITECTURE.md) — Two-process runtime topology, data storage layout, security model, and IPC/HTTP boundaries.
- [Plugin Reference](./docs/PLUGINS.md) — Responsibility matrix for all 17 `@personal-agent/*` plugins.
- [Configuration & Permissions](./docs/CONFIGURATION.md) — Plugin config options, validation rules, and network/credential/filesystem boundaries.
- [Packaging & Deployment](./docs/DEPLOYMENT.md) — Building bundles, SHA-256 verification, cross-platform installation, and troubleshooting.
- [Development Guide](./docs/DEVELOPMENT.md) — Local development workflow, test stages, and coding conventions.
- [Changelog](./CHANGELOG.md) — Release history.
- [Contributing](./CONTRIBUTING.md) — How to propose changes and submit pull requests.
- [Security Policy](./SECURITY.md) — Threat model and vulnerability reporting.
- [Third-Party Notices](./THIRD_PARTY_NOTICES.md) — Open-source dependencies and license attributions.

## License

Released under the [MIT License](./LICENSE). See [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md) for third-party component licenses.
