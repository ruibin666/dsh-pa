# Security Policy

## Security Model

`dsh-pa` is designed for single-user local desktop execution with strict process and filesystem boundaries:

- **Localhost-only Gateway**: `pa-gateway` binds exclusively to `127.0.0.1` on an ephemeral port and requires a 256-bit per-process bearer token (`timingSafeEqual`).
- **Discovery File Protection**: `gateway.json` is written atomically with mode `0600`; `pa-client` validates ownership (`uid`), permissions (`mode & 0o077 === 0`), `O_NOFOLLOW` symlink rejection, and live PID/session health before trusting any endpoint.
- **Renderer Isolation**: The Desktop webview never receives kernel bearer tokens. All UI calls pass through `pa-host-bridge`, which enforces an explicit HTTP method/path allowlist.
- **Filesystem Sandboxing**: Attachment delivery and workspace operations reject symlinks and path traversal outside the configured workspace root.
- **Command Approvals**: High-risk shell commands in foreground runs are intercepted by `pa-approvals` before execution.

## Reporting a Vulnerability

If you discover a security vulnerability, please report it privately to the maintainers via GitHub Security Advisories rather than opening a public issue. Include reproduction steps, affected plugin(s), and impact assessment.
