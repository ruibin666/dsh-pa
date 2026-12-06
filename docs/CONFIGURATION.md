# Configuration & Permissions Reference

## Plugin Configuration Options

All core plugins validate incoming `config` objects in `apply(ctx, config)` and fail fast with a `TypeError` on invalid types.

| Plugin | Option | Type | Default | Description |
|---|---|---|---|---|
| `pa-init` | `home` | `string` | `~/.ds-dot` (`DS_DOT_HOME`) | Root directory for PA data and discovery files. |
| `pa-init` | `dshHome` | `string` | `~/.dsh` (`DSH_HOME`) | DeepSeek Harness profile root. |
| `pa-init` | `accountId` | `string` | `default` (`PA_ACCOUNT_ID`) | Account namespace. |
| `pa-init` | `botId` | `string` | `main` (`PA_BOT_ID`) | Bot namespace. |
| `pa-init` | `dshCliBin` | `string` | Auto-detected | Override path to the `dsh` CLI binary. |
| `pa-host-bridge` | `autoStart` | `boolean` | `true` | Automatically spawn `pa-kernel` on cold start. |
| `pa-host-bridge` | `startTimeoutMs` | `number` | `15000` | Max wait time (ms) for kernel startup. |
| `pa-host-bridge` | `home` / `accountId` / `botId` / `dshCliBin` | `string` | Inherited from `pa-init` | Overrides for discovery and kernel launch. |
| `pa-core` | `home` / `accountId` / `botId` | `string` | `~/.ds-dot` / `default` / `main` | Storage and ownership scope for SQLite ledger and workspace. |
| `pa-gateway` | `port` | `integer (0..65535)` | `0` (`PA_PORT`, ephemeral) | Loopback TCP port bound on `127.0.0.1`. |
| `pa-foreground` | `timeoutMs` | `number >= 0` | `180000` | Max duration for a single foreground turn. |
| `pa-foreground` | `maxSteps` | `number >= 0` | `12` | Max tool-call loop iterations in fallback mode. |
| `pa-foreground` | `autoHandoffMs` | `number >= 0` | `30000` | Auto-handoff threshold to background task (`0` disables). |
| `pa-foreground` | `autoHandoffMaxSteps` | `number >= 0` | `0` | Optional step-count auto-handoff threshold (`0` disables). |
| `pa-foreground` | `quickResponseTimeoutMs` | `number >= 0` | `4000` | Delay before publishing a quick holding reply (`0` disables). |
| `pa-proactive` | `intervalMs` | `number >= 0` | `60000` | Proactive scan cadence in milliseconds. |
| `pa-timers` | Schema-validated | Cordis Schema | Built-in defaults | Timer tick interval and schedule persistence options. |

---

## Runtime Permissions & Trust Boundaries

| Capability | Scope | Details |
|---|---|---|
| **Local Network** | `127.0.0.1` only | `pa-gateway` never binds `0.0.0.0`. Every request requires a 256-bit bearer token generated per process and stored in `gateway.json` (`0600`). |
| **Outbound Network** | Host model providers + optional IM | Model calls inherit DeepSeek Harness's configured providers and auth. `pa-im` connects outbound to WeChat endpoints only when the user explicitly pairs an account; base URLs are validated against an HTTPS WeChat host allowlist. |
| **Filesystem Writes** | `${DS_DOT_HOME:-~/.ds-dot}` & `~/.dsh/profiles/pa-kernel` | Directories are created with mode `0700`, sensitive files (`gateway.json`, `pa-kernel.patch.yml`) with mode `0600`. Workspace file presentation (`present` tool) rejects symlinks and path traversal outside `workspaces/default-workspace`. |
| **IM Credentials** | Bot-scoped local storage | Paired IM tokens are persisted locally under `~/.ds-dot` and redacted from approval/error logs. |
| **Shell / Tool Execution** | `dsh-base` sandbox + `pa-approvals` | Kernel runs under `DSH_PERMISSION_MODE` (default `workspace-write`). High-risk shell commands are intercepted by `pa-approvals` for explicit user approval. |
