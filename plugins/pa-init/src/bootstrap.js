import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { discover } from '@personal-agent/client/discovery';

export function resolveDshCliPath({
  env = process.env,
  resourcesPath = process.resourcesPath,
  execPath = process.execPath,
  home = homedir(),
  platform = process.platform,
  existsFn = existsSync,
} = {}) {
  const candidates = [];
  const addFromResources = resDir => {
    if (!resDir) return;
    if (platform === 'win32') {
      candidates.push(join(resDir, 'runtime', 'cli', 'bin', 'dsh.cmd'));
      candidates.push(join(resDir, 'runtime', 'cli', 'bin', 'dsh.exe'));
      candidates.push(join(resDir, 'runtime', 'cli', 'bin', 'dsh'));
    } else {
      candidates.push(join(resDir, 'runtime', 'cli', 'bin', 'dsh'));
    }
  };

  if (env.DSH_CLI_BIN) candidates.push(env.DSH_CLI_BIN);
  addFromResources(resourcesPath);

  if (execPath) {
    const execDir = dirname(execPath);
    if (platform === 'darwin') {
      addFromResources(join(resolve(execDir, '..'), 'Resources'));
    } else {
      addFromResources(join(execDir, 'resources'));
    }
  }

  if (platform === 'darwin') {
    addFromResources('/Applications/DeepSeek Harness.app/Contents/Resources');
    addFromResources(join(home, 'Applications', 'DeepSeek Harness.app', 'Contents', 'Resources'));
  } else if (platform === 'win32') {
    if (env.DSH_APP_PATH) addFromResources(join(env.DSH_APP_PATH, 'resources'));
    if (env.LOCALAPPDATA) addFromResources(join(env.LOCALAPPDATA, 'Programs', 'DeepSeek Harness', 'resources'));
    if (env.ProgramFiles) addFromResources(join(env.ProgramFiles, 'DeepSeek Harness', 'resources'));
    if (env['ProgramFiles(x86)']) addFromResources(join(env['ProgramFiles(x86)'], 'DeepSeek Harness', 'resources'));
  } else {
    if (env.DSH_APP_PATH) {
      addFromResources(join(env.DSH_APP_PATH, 'resources'));
      addFromResources(env.DSH_APP_PATH);
    }
    addFromResources('/opt/DeepSeek Harness/resources');
    addFromResources('/opt/deepseek-harness/resources');
    addFromResources('/usr/lib/deepseek-harness/resources');
    addFromResources(join(home, '.local', 'share', 'deepseek-harness', 'resources'));
  }

  const pathVar = env.PATH ?? env.Path ?? '';
  const pathSep = platform === 'win32' ? ';' : ':';
  for (const dir of pathVar.split(pathSep).filter(Boolean)) {
    if (platform === 'win32') {
      candidates.push(join(dir, 'dsh.cmd'), join(dir, 'dsh.exe'));
    } else {
      candidates.push(join(dir, 'dsh'));
    }
  }

  for (const candidate of candidates) {
    if (candidate && existsFn(candidate)) return candidate;
  }
  return null;
}

export function resolveBundleInfo(baseDir = resolve(import.meta.dirname, '..')) {
  const candidates = [
    resolve(baseDir, '..', '..', 'package.json'),
    resolve(baseDir, '..', 'pa-bundle', 'package.json'),
  ];
  for (const pkgPath of candidates) {
    if (!existsSync(pkgPath)) continue;
    try {
      const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
      if (pkg?.name === '@personal-agent/dsh-bundle' && typeof pkg.version === 'string') {
        return { version: pkg.version, root: dirname(pkgPath) };
      }
    } catch {}
  }
  return { version: null, root: null };
}

export function ensureDataDirs({
  home = process.env.DS_DOT_HOME ?? join(homedir(), '.ds-dot'),
  dshHome = process.env.DSH_HOME ?? join(homedir(), '.dsh'),
  accountId = process.env.PA_ACCOUNT_ID ?? 'default',
  botId = process.env.PA_BOT_ID ?? 'main',
} = {}) {
  const paHome = resolve(home);
  const accountDir = join(paHome, 'accounts', accountId);
  const botDir = join(accountDir, 'bots', botId);
  const sessionDir = join(botDir, 'sessions');
  const storageDir = join(accountDir, 'storages');
  const workspaceDir = join(accountDir, 'workspaces', 'default-workspace');
  for (const dir of [paHome, accountDir, botDir, sessionDir, storageDir, workspaceDir]) {
    mkdirSync(dir, { recursive: true, mode: 0o700 });
  }
  const profileDir = join(resolve(dshHome), 'profiles', 'pa-kernel');
  mkdirSync(profileDir, { recursive: true, mode: 0o700 });
  const pkgPath = join(profileDir, 'package.json');
  if (!existsSync(pkgPath)) {
    writeFileSync(pkgPath, JSON.stringify({
      name: 'dsh-profile-pa-kernel',
      private: true,
      dependencies: {},
      dsh: { profile: { bundles: ['@deepseek-ai/dsh-base'] } },
    }, null, 2) + '\n', { mode: 0o600 });
  }
  const patchPath = join(profileDir, 'cordis.patch.yml');
  if (!existsSync(patchPath)) writeFileSync(patchPath, '[]\n', { mode: 0o600 });
  return { paHome, accountDir, botDir, sessionDir, storageDir, workspaceDir, profileDir };
}

function isPidAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error?.code === 'EPERM';
  }
}

async function waitForExit(pid, timeoutMs = 4000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (!isPidAlive(pid)) return true;
    await new Promise(r => setTimeout(r, 120));
  }
  return !isPidAlive(pid);
}

export async function reconcileKernel({
  home = process.env.DS_DOT_HOME ?? join(homedir(), '.ds-dot'),
  accountId = process.env.PA_ACCOUNT_ID ?? 'default',
  botId = process.env.PA_BOT_ID ?? 'main',
  expectedVersion = null,
  discoverFn = discover,
  killFn = (pid, sig) => process.kill(pid, sig),
  waitExitFn = waitForExit,
} = {}) {
  if (!expectedVersion) return { action: 'skipped', reason: 'no_expected_version' };
  let client;
  try {
    client = await discoverFn({ home, accountId, botId });
  } catch {
    return { action: 'none_running' };
  }
  let health;
  try {
    health = await client.health({ signal: AbortSignal.timeout(2500) });
  } catch {
    return { action: 'unhealthy' };
  }
  const runningVersion = typeof health?.bundle_version === 'string' ? health.bundle_version : null;
  if (runningVersion === expectedVersion) {
    return { action: 'up_to_date', pid: health.pid, version: runningVersion };
  }
  const pid = Number(health?.pid);
  if (!Number.isInteger(pid) || pid <= 1 || pid === process.pid) {
    return { action: 'skipped', reason: 'invalid_pid', runningVersion };
  }
  try { killFn(pid, 'SIGTERM'); } catch {}
  let exited = await waitExitFn(pid, 4000);
  if (!exited) {
    try { killFn(pid, 'SIGKILL'); } catch {}
    exited = await waitExitFn(pid, 1500);
  }
  const discoveryPath = join(resolve(home), 'accounts', accountId, 'bots', botId, 'gateway.json');
  if (exited && existsSync(discoveryPath)) {
    try {
      const info = JSON.parse(readFileSync(discoveryPath, 'utf8'));
      if (info?.pid === pid) unlinkSync(discoveryPath);
    } catch {}
  }
  return { action: 'stopped_outdated', pid, previousVersion: runningVersion, expectedVersion, exited };
}
