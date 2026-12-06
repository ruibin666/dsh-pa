# Architecture Overview

`dsh-pa` uses a **two-process architecture** built on top of DeepSeek Harness (`dsh-base` + Cordis).

## Process Topology

```mermaid
flowchart LR
  subgraph Desktop["DeepSeek Harness Desktop (profile: desktop)"]
    Init["pa-init\n(bootstrap & version reconcile)"]
    Bridge["pa-host-bridge\n(allowlisted HTTP/SSE proxy)"]
    UI["pa-desktop-ui\n(main panel + webview)"]
    UI <--> Bridge
    Init --> Bridge
  end

  subgraph Kernel["Independent PA Kernel (profile: pa-kernel on dsh-base)"]
    GW["pa-gateway\n127.0.0.1 HTTP + SSE"]
    Core["pa-core\nSQLite Ledger / Inbox / Outbox"]
    FG["pa-foreground\nDSH Runner + Effort Router"]
    Mem["pa-memory"]
    Tasks["pa-tasks"]
    Timers["pa-timers"]
    App["pa-approvals"]
    Pro["pa-proactive"]
    IM["pa-im"]
    State["pa-state"]
    Act["pa-activity"]

    GW <--> Core
    Core <--> FG
    Core <--> Mem
    Core <--> Tasks
    Core <--> Timers
    Core <--> App
    Core <--> Pro
    Core <--> IM
    Core --> State
    Core --> Act
  end

  Bridge <-->|"Bearer token + 127.0.0.1"| GW
```

## Key Architectural Principles

1. **Host / Kernel Isolation**
   - DeepSeek Harness Desktop loads only three lightweight plugins declared in `plugins/pa-bundle/cordis.patch.yml`: `pa-init`, `pa-host-bridge`, and `pa-desktop-ui`.
   - All business logic, SQLite persistence, model calls, timers, and IM runtimes execute in a detached `dsh-base` process launched via `scripts/start-dsh-kernel.js`.
   - Desktop crashes or reloads do not interrupt running background tasks, timers, or IM polling.

2. **Discovery & Lifecycle**
   - On startup, `pa-gateway` binds an ephemeral port on `127.0.0.1`, generates a 256-bit bearer token, and atomically writes `gateway.json` (`0600`) under the bot directory.
   - `pa-init` verifies `~/.ds-dot` and `~/.dsh/profiles/pa-kernel`, resolves the host `dsh` CLI path dynamically, and compares the live kernel's `/health` `bundle_version` against the installed bundle. Outdated kernels are gracefully terminated so `pa-host-bridge` auto-starts the updated version on demand.

3. **Data Storage Layout**
   All business data is isolated under `${DS_DOT_HOME:-~/.ds-dot}` (mode `0700`):

   ```text
   ~/.ds-dot/
   └── accounts/<accountId>/
       ├── storages/                     # JSON storage redirected from dsh-base
       ├── workspaces/default-workspace/ # Default agent workspace
       └── bots/<botId>/
           ├── gateway.json              # Ephemeral loopback discovery (0600)
           ├── pa-kernel.patch.yml       # Generated Cordis overlay (0600)
           ├── sessions/                 # JSONL session transcripts
           └── *.db / *.json             # Core ledger, memory, tasks, timers, approvals
   ```

4. **Frontend Integration**
   - `pa-desktop-ui` registers a native Desktop panel (`personal-agent`) and embeds vendored DSH composer primitives (MIT) alongside custom chat transcript, quote/reaction, search, activity feed, and settings views.
   - The webview never holds kernel credentials; all requests flow through `/api/personal-agent/request` and `/api/personal-agent/stream` on `pa-host-bridge`.
