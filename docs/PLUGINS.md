# Plugin Reference

`dsh-pa` is organized as an npm workspace of 17 `@personal-agent/*` plugins grouped into three runtime layers.

## Desktop Layer (Loaded by `desktop` Profile)

| Plugin | Package Name | Responsibility |
|---|---|---|
| `pa-bundle` | `@personal-agent/dsh-bundle` | Top-level Desktop bundle manifest and `cordis.patch.yml` entrypoint. |
| `pa-init` | `@personal-agent/init` | Silent bootstrap: directory/profile provisioning, dynamic `dsh` CLI discovery, and automatic kernel version reconciliation on upgrade. |
| `pa-host-bridge` | `@personal-agent/host-bridge` | Authenticated loopback HTTP/SSE proxy with strict route allowlist, kernel auto-start lock, and Desktop task execution bridge. |
| `pa-desktop-ui` | `@personal-agent/desktop-ui` | Desktop webview UI (chat transcript, composer with clipboard paste & attachments, profile popover, activity view, and settings). |

## Independent Kernel Layer (Loaded by `pa-kernel` Profile)

| Plugin | Package Name | Responsibility |
|---|---|---|
| `pa-core` | `@personal-agent/core` | SQLite event ledger, idempotent Inbox/Outbox pipeline, message reactions/quotes, unified search, bot profile, and runtime preferences. |
| `pa-gateway` | `@personal-agent/gateway` | Loopback `127.0.0.1` HTTP + SSE server with bearer-token auth, health endpoint, and atomic `gateway.json` discovery. |
| `pa-foreground` | `@personal-agent/foreground` | Foreground turn execution via `dsh-base` runner, effort routing, multimodal attachments, and automatic slow-turn handoff to background tasks. |
| `pa-memory` | `@personal-agent/memory` | Tiered account/bot long-term memory store, candidate distillation, Wiki entities, SSE change notifications, and revision revert. |
| `pa-dreaming` | `@personal-agent/dreaming` | Offline sleep-time compute engine: Outbox↔Inbox stimulus-response reflection, Wiki consolidation, Clue→Proactive Rule promotion, provenance checks, budget gating, and rollback. |
| `pa-tasks` | `@personal-agent/tasks` | Multi-engine background task orchestration, Desktop workspace dispatch, cancellation, and `waiting_user` resume. |
| `pa-timers` | `@personal-agent/timers` | One-shot timers and recurring calendar schedules (daily, weekdays, weekly, monthly) with pause/resume and version history. |
| `pa-approvals` | `@personal-agent/approvals` | High-risk command detection, secret redaction, natural-dialogue approval snapshots, and replay/tamper protection. |
| `pa-proactive` | `@personal-agent/proactive` | Proactive check-in scheduler with quiet hours, daily notification quotas, priority bypass, and buffered delivery windows. |
| `pa-im` | `@personal-agent/im` | Pluggable external IM channel runtime, QR pairing, media transfer, and bidirectional Outbox/Inbox bridging. |
| `pa-state` | `@personal-agent/state` | Real-time parallel aggregation of bot status, pending approvals, active tasks, and pause/resume gating. |
| `pa-activity` | `@personal-agent/activity` | Normalized multi-source activity history stream with cursor pagination and unified action dispatch. |

## Shared SDK Layer

| Plugin | Package Name | Responsibility |
|---|---|---|
| `pa-client` | `@personal-agent/client` | Verified `gateway.json` discovery (`O_NOFOLLOW`, ownership/mode checks, health verification) and typed HTTP/SSE client. |
