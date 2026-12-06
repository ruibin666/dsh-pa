# Contributing to dsh-pa

Thank you for your interest in contributing to `dsh-pa`.

## Development Setup

1. Ensure **Node.js >= 22.13.0** is installed.
2. Install workspace dependencies:
   ```bash
   npm install
   ```
3. Verify syntax and run the full test suite:
   ```bash
   npm run check
   npm test
   ```

## Engineering Guidelines

- **Module boundaries**: Keep Desktop host/UI plugins (`pa-init`, `pa-host-bridge`, `pa-desktop-ui`) strictly decoupled from independent kernel plugins (`pa-core`, `pa-gateway`, `pa-foreground`, etc.).
- **Zero hidden state**: All durable business data belongs under `${DS_DOT_HOME:-~/.ds-dot}` with restrictive file modes (`0700` directories, `0600` files).
- **Security**: Never expose bearer tokens or raw filesystem paths outside the local `pa-host-bridge` allowlist.
- **Tests**: Add or update unit tests under `plugins/<plugin>/tests/*.test.js` for every behavioral change. All 3 test stages (`test:stage1`, `test:stage2`, `test:stage3`) must pass before opening a pull request.

## Pull Request Checklist

- [ ] `npm run check` passes with zero errors
- [ ] `npm test` passes completely
- [ ] `npm run pack:suite` succeeds and produces a clean tarball without dev/test files
- [ ] Documentation updated when adding routes, plugins, or configuration options
