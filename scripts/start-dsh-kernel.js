#!/usr/bin/env node
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const DEFAULT_DSH_CLI = '/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh';

export function resolveDshCli(
  env = process.env,
  { platform = process.platform, resourcesPath = process.resourcesPath, execPath = process.execPath, home = homedir(), existsFn = existsSync } = {},
) {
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
    addFromResources(platform === 'darwin' ? join(resolve(execDir, '..'), 'Resources') : join(execDir, 'resources'));
  }
  if (platform === 'darwin') {
    candidates.push(DEFAULT_DSH_CLI);
    candidates.push(join(home, 'Applications', 'DeepSeek Harness.app', 'Contents', 'Resources', 'runtime', 'cli', 'bin', 'dsh'));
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
    if (platform === 'win32') candidates.push(join(dir, 'dsh.cmd'), join(dir, 'dsh.exe'));
    else candidates.push(join(dir, 'dsh'));
  }
  for (const candidate of candidates) {
    if (candidate && existsFn(candidate)) return candidate;
  }
  throw new Error(`dsh_cli_not_found: ${env.DSH_CLI_BIN ?? DEFAULT_DSH_CLI}`);
}

export function resolveBundleMetadata(baseDir = resolve(import.meta.dirname, '..')) {
  for (const pkgPath of [join(baseDir, 'package.json'), join(baseDir, 'plugins', 'pa-bundle', 'package.json')]) {
    if (!existsSync(pkgPath)) continue;
    try {
      const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
      if (pkg?.name === '@personal-agent/dsh-bundle' && typeof pkg.version === 'string') {
        return { version: pkg.version, root: baseDir };
      }
    } catch {}
  }
  return { version: null, root: baseDir };
}

export function resolvePluginEntry(pkgName, baseDir = resolve(import.meta.dirname, '..')) {
  const short = pkgName.replace(/^@personal-agent\//, '');
  const bundled = join(baseDir, 'node_modules', pkgName, 'src', 'plugin.js');
  if (existsSync(bundled)) return pathToFileURL(bundled).href;
  const workspace = join(baseDir, 'plugins', `pa-${short}`, 'src', 'plugin.js');
  if (existsSync(workspace)) return pathToFileURL(workspace).href;
  throw new Error(`pa_plugin_not_found: ${pkgName}`);
}

export function buildKernelPatch({ home, accountId = 'default', botId = 'main', baseDir } = {}) {
  const paHome = resolve(home ?? process.env.DS_DOT_HOME ?? join(homedir(), '.ds-dot'));
  const accountDir = join(paHome, 'accounts', accountId);
  const botDir = join(accountDir, 'bots', botId);
  const sessionDir = join(botDir, 'sessions');
  const storageDir = join(accountDir, 'storages');
  const workspaceDir = join(accountDir, 'workspaces', 'default-workspace');
  for (const dir of [sessionDir, storageDir, workspaceDir]) mkdirSync(dir, { recursive: true, mode: 0o700 });

  const coreUrl = resolvePluginEntry('@personal-agent/core', baseDir);
  const gatewayUrl = resolvePluginEntry('@personal-agent/gateway', baseDir);
  const memoryUrl = resolvePluginEntry('@personal-agent/memory', baseDir);
  const timersUrl = resolvePluginEntry('@personal-agent/timers', baseDir);
  const approvalsUrl = resolvePluginEntry('@personal-agent/approvals', baseDir);
  const tasksUrl = resolvePluginEntry('@personal-agent/tasks', baseDir);
  const proactiveUrl = resolvePluginEntry('@personal-agent/proactive', baseDir);
  const dreamingUrl = resolvePluginEntry('@personal-agent/dreaming', baseDir);
  const imUrl = resolvePluginEntry('@personal-agent/im', baseDir);
  const foregroundUrl = resolvePluginEntry('@personal-agent/foreground', baseDir);
  const stateUrl = resolvePluginEntry('@personal-agent/state', baseDir);
  const activityUrl = resolvePluginEntry('@personal-agent/activity', baseDir);

  const yaml = [
    '# Auto-generated PA independent DSH Base kernel overlay.',
    '# Redirects all session/attachment/storage persistence into ~/.ds-dot while inheriting DSH models/tools/auth.',
    '- id: hmr',
    '  disabled: true',
    '- id: session-title-llm',
    '  disabled: true',
    '- id: session-query-sqlite',
    '  disabled: true',
    '# Disable coding-agent plugins/tools unrelated to PA foreground (eliminates skill-catalog, goal, workflow, subagent bloat).',
    '- id: skill-filesystem',
    '  disabled: true',
    '- id: tool-skill',
    '  disabled: true',
    '- id: skill',
    '  disabled: true',
    '- id: command-goal',
    '  disabled: true',
    '- id: goal-round-driver',
    '  disabled: true',
    '- id: tool-goal',
    '  disabled: true',
    '- id: goal',
    '  disabled: true',
    '- id: plan-mode',
    '  disabled: true',
    '- id: tool-todo',
    '  disabled: true',
    '- id: tool-workflow',
    '  disabled: true',
    '- id: workflow-ptc',
    '  disabled: true',
    '- id: ptc-runtime',
    '  disabled: true',
    '- id: tool-subagent-fork',
    '  disabled: true',
    '- id: tool-subagent',
    '  disabled: true',
    '- id: tool-subagent-control',
    '  disabled: true',
    '- id: tool-agent-team',
    '  disabled: true',
    '- id: agent-team',
    '  disabled: true',
    '- id: subagent-fork-in-process',
    '  disabled: true',
    '- id: subagent-spawn-in-process',
    '  disabled: true',
    '- id: subagent',
    '  disabled: true',
    '- id: session-persistence-jsonl',
    '  config:',
    `    root: ${JSON.stringify(sessionDir)}`,
    '- id: attachment-local',
    '  config:',
    `    dshHome: ${JSON.stringify(accountDir)}`,
    '- id: storage-json',
    '  config:',
    `    root: ${JSON.stringify(storageDir)}`,
    '- id: sandbox-policy',
    '  config:',
    `    mode: ${JSON.stringify(process.env.DSH_PERMISSION_MODE ?? 'workspace-write')}`,
    `    workspaceRoot: ${JSON.stringify(workspaceDir)}`,
    '- insert:',
    '    - id: pa-core',
    `      name: ${JSON.stringify(coreUrl)}`,
    '    - id: pa-gateway',
    `      name: ${JSON.stringify(gatewayUrl)}`,
    '    - id: pa-memory',
    `      name: ${JSON.stringify(memoryUrl)}`,
    '    - id: pa-timers',
    `      name: ${JSON.stringify(timersUrl)}`,
    '    - id: pa-approvals',
    `      name: ${JSON.stringify(approvalsUrl)}`,
    '    - id: pa-tasks',
    `      name: ${JSON.stringify(tasksUrl)}`,
    '    - id: pa-proactive',
    `      name: ${JSON.stringify(proactiveUrl)}`,
    '    - id: pa-dreaming',
    `      name: ${JSON.stringify(dreamingUrl)}`,
    '    - id: pa-im',
    `      name: ${JSON.stringify(imUrl)}`,
    '    - id: pa-foreground',
    `      name: ${JSON.stringify(foregroundUrl)}`,
    '    - id: pa-state',
    `      name: ${JSON.stringify(stateUrl)}`,
    '    - id: pa-activity',
    `      name: ${JSON.stringify(activityUrl)}`,
    '',
  ].join('\n');

  const patchPath = join(botDir, 'pa-kernel.patch.yml');
  writeFileSync(patchPath, yaml, { mode: 0o600 });
  return { paHome, accountDir, botDir, sessionDir, workspaceDir, patchPath, yaml };
}

export function ensureKernelProfile(dshHome = process.env.DSH_HOME ?? join(homedir(), '.dsh')) {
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
  return profileDir;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  try {
    const cli = resolveDshCli();
    ensureKernelProfile();
    const { workspaceDir, patchPath } = buildKernelPatch({
      home: process.env.DS_DOT_HOME,
      accountId: process.env.PA_ACCOUNT_ID ?? 'default',
      botId: process.env.PA_BOT_ID ?? 'main',
    });
    const bundleMeta = resolveBundleMetadata();
    const childEnv = {
      ...process.env,
      ...(!process.env.PA_BUNDLE_VERSION && bundleMeta.version ? { PA_BUNDLE_VERSION: bundleMeta.version } : {}),
      ...(!process.env.PA_BUNDLE_ROOT && bundleMeta.root ? { PA_BUNDLE_ROOT: bundleMeta.root } : {}),
    };
    const child = spawn(cli, ['--profile', 'pa-kernel', '--patch', patchPath], {
      cwd: workspaceDir,
      stdio: 'inherit',
      windowsHide: true,
      shell: process.platform === 'win32' && /\.(?:cmd|bat)$/i.test(cli),
      env: childEnv,
    });
    const forward = sig => { if (!child.killed) child.kill(sig); };
    process.once('SIGINT', () => forward('SIGINT'));
    process.once('SIGTERM', () => forward('SIGTERM'));
    child.once('exit', (code, signal) => {
      process.exitCode = signal ? 128 : (code ?? 0);
    });
  } catch (error) {
    console.error(JSON.stringify({ event: 'kernel.failed', code: error.code ?? error.message }));
    process.exitCode = 1;
  }
}
