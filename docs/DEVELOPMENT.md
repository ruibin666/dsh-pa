# Development Guide

## Requirements

- **Node.js**: `>= 22.13.0` (uses built-in `node:sqlite`, `node:test`, native ESM)
- **DeepSeek Harness Desktop**: Required only for end-to-end Desktop UI verification; unit and integration tests run standalone with Node.js.

## Workspace Commands

| Command | Description |
|---|---|
| `npm run check` | Syntax-checks all scripts and workspace plugin entrypoints (`node --check`). |
| `npm test` | Runs all three test stages sequentially. |
| `npm run test:stage1` | Core kernel tests (`pa-core`, `pa-foreground`, `pa-gateway`). |
| `npm run test:stage2` | Desktop layer tests (`pa-init`, `pa-host-bridge`, `pa-desktop-ui`). |
| `npm run test:stage3` | Domain capability tests (`pa-memory`, `pa-timers`, `pa-approvals`, `pa-tasks`, `pa-proactive`, `pa-im`, `pa-state`, `pa-activity`). |
| `npm run pack:suite` | Builds the distributable `.tgz` and copies `install.sh` / `uninstall.sh` into `./dist/`. |
| `npm run start:dsh` | Starts the independent `pa-kernel` directly against the local `dsh` CLI. |

## Environment Variables

| Variable | Default | Purpose |
|---|---|---|
| `DS_DOT_HOME` | `~/.ds-dot` | Root directory for PA accounts, sessions, workspaces, and databases. |
| `DSH_HOME` | `~/.dsh` | DeepSeek Harness home directory containing profiles (`desktop`, `pa-kernel`). |
| `DSH_CLI_BIN` | Auto-detected | Explicit path to the `dsh` CLI binary. |
| `PA_ACCOUNT_ID` | `default` | Active account namespace. |
| `PA_BOT_ID` | `main` | Active bot namespace. |
| `DSH_PERMISSION_MODE` | `workspace-write` | Default sandbox policy for `pa-kernel`. |

## Rebuilding Vendored DSH Composer Controls

`plugins/pa-desktop-ui/src/client/index.js` embeds the pre-built DSH composer controls (`BEGIN VENDORED DSH COMPOSER` .. `END VENDORED DSH COMPOSER`) sourced from `plugins/pa-desktop-ui/vendor/dsh-composer/`. Keep upstream MIT license headers intact in `plugins/pa-desktop-ui/licenses/` whenever updating vendored controls.
