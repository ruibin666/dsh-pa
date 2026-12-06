import { homedir } from 'node:os';
import { join } from 'node:path';
import { ensureDataDirs, reconcileKernel, resolveBundleInfo, resolveDshCliPath } from './bootstrap.js';

export { ensureDataDirs, reconcileKernel, resolveBundleInfo, resolveDshCliPath } from './bootstrap.js';

export const name = 'pa-init';
export const inject = ['profileContext'];

export function apply(ctx, config = {}) {
  if (config !== undefined && (typeof config !== 'object' || config === null || Array.isArray(config))) {
    throw new TypeError('[pa-init] config must be an object');
  }
  for (const key of ['home', 'dshHome', 'accountId', 'botId', 'dshCliBin']) {
    if (config[key] !== undefined && (typeof config[key] !== 'string' || !config[key].trim())) {
      throw new TypeError(`[pa-init] config.${key} must be a non-empty string`);
    }
  }
  if (ctx.profileContext?.name !== 'desktop') return;
  const home = config.home ?? process.env.DS_DOT_HOME ?? join(homedir(), '.ds-dot');
  const dshHome = config.dshHome ?? process.env.DSH_HOME ?? join(homedir(), '.dsh');
  const accountId = config.accountId ?? process.env.PA_ACCOUNT_ID ?? 'default';
  const botId = config.botId ?? process.env.PA_BOT_ID ?? 'main';

  const dirs = ensureDataDirs({ home, dshHome, accountId, botId });
  const dshCliBin = config.dshCliBin ?? resolveDshCliPath();
  const bundle = config.bundle ?? resolveBundleInfo();

  if (dshCliBin && !process.env.DSH_CLI_BIN) process.env.DSH_CLI_BIN = dshCliBin;
  if (bundle.version && !process.env.PA_BUNDLE_VERSION) process.env.PA_BUNDLE_VERSION = bundle.version;
  if (bundle.root && !process.env.PA_BUNDLE_ROOT) process.env.PA_BUNDLE_ROOT = bundle.root;

  const ready = reconcileKernel({
    home,
    accountId,
    botId,
    expectedVersion: bundle.version,
  }).then(result => {
    if (result.action === 'stopped_outdated') {
      console.log(JSON.stringify({ event: 'pa-init.kernel_upgraded', ...result }));
    }
    return result;
  }).catch(error => ({ action: 'error', message: error?.message ?? 'reconcile_failed' }));

  ctx.provide('paInit', {
    home,
    dshHome,
    accountId,
    botId,
    dirs,
    dshCliBin,
    bundleVersion: bundle.version,
    bundleRoot: bundle.root,
    ready,
  });
}
