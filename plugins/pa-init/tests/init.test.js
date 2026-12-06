import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ensureDataDirs, reconcileKernel, resolveBundleInfo, resolveDshCliPath, apply } from '../src/plugin.js';

test('ensureDataDirs creates ~/.ds-dot and pa-kernel profile idempotently', () => {
  const root = mkdtempSync(join(tmpdir(), 'pa-init-dirs-'));
  try {
    const home = join(root, 'ds-dot');
    const dshHome = join(root, 'dsh');
    const first = ensureDataDirs({ home, dshHome, accountId: 'default', botId: 'main' });
    assert.equal(existsSync(first.sessionDir), true);
    assert.equal(existsSync(first.storageDir), true);
    assert.equal(existsSync(first.workspaceDir), true);
    assert.equal(existsSync(join(first.profileDir, 'package.json')), true);
    assert.equal(existsSync(join(first.profileDir, 'cordis.patch.yml')), true);
    const pkg = JSON.parse(readFileSync(join(first.profileDir, 'package.json'), 'utf8'));
    assert.deepEqual(pkg.dsh.profile.bundles, ['@deepseek-ai/dsh-base']);

    // Idempotent second call does not overwrite existing files
    writeFileSync(join(first.profileDir, 'cordis.patch.yml'), '- id: custom\n');
    ensureDataDirs({ home, dshHome, accountId: 'default', botId: 'main' });
    assert.equal(readFileSync(join(first.profileDir, 'cordis.patch.yml'), 'utf8'), '- id: custom\n');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('resolveDshCliPath prefers env override and resourcesPath before /Applications', () => {
  const root = mkdtempSync(join(tmpdir(), 'pa-init-cli-'));
  try {
    const resCli = join(root, 'resources', 'runtime', 'cli', 'bin', 'dsh');
    mkdirSync(join(root, 'resources', 'runtime', 'cli', 'bin'), { recursive: true });
    writeFileSync(resCli, '#!/bin/sh\n');
    const envCli = join(root, 'custom-dsh');
    writeFileSync(envCli, '#!/bin/sh\n');

    assert.equal(resolveDshCliPath({ env: { DSH_CLI_BIN: envCli }, resourcesPath: join(root, 'resources'), execPath: '', home: root }), envCli);
    assert.equal(resolveDshCliPath({ env: {}, resourcesPath: join(root, 'resources'), execPath: '', home: root }), resCli);

    // Windows layout: prefers dsh.cmd under resources or LOCALAPPDATA
    const winCmd = join(root, 'LocalApp', 'Programs', 'DeepSeek Harness', 'resources', 'runtime', 'cli', 'bin', 'dsh.cmd');
    assert.equal(
      resolveDshCliPath({
        env: { LOCALAPPDATA: join(root, 'LocalApp') },
        resourcesPath: '',
        execPath: '',
        home: root,
        platform: 'win32',
        existsFn: p => p === winCmd,
      }),
      winCmd,
    );

    // Linux layout: resolves /opt/deepseek-harness and PATH fallback
    const linuxBin = join('/opt/deepseek-harness/resources', 'runtime', 'cli', 'bin', 'dsh');
    assert.equal(
      resolveDshCliPath({
        env: { PATH: '' },
        resourcesPath: '',
        execPath: '',
        home: root,
        platform: 'linux',
        existsFn: p => p === linuxBin,
      }),
      linuxBin,
    );
    const pathBin = join('/mock-linux-bin', 'dsh');
    assert.equal(
      resolveDshCliPath({
        env: { PATH: '/mock-linux-bin' },
        resourcesPath: '',
        execPath: '',
        home: root,
        platform: 'linux',
        existsFn: p => p === pathBin,
      }),
      pathBin,
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('resolveBundleInfo reads bundle version from workspace layout', () => {
  const info = resolveBundleInfo();
  assert.equal(typeof info.version, 'string');
  assert.match(info.version, /^\d+\.\d+\.\d+/);
  assert.ok(info.root);
});

test('reconcileKernel keeps up-to-date kernel and stops outdated kernel', async () => {
  const root = mkdtempSync(join(tmpdir(), 'pa-init-reconcile-'));
  try {
    const botDir = join(root, 'accounts', 'default', 'bots', 'main');
    mkdirSync(botDir, { recursive: true });
    const discoveryPath = join(botDir, 'gateway.json');

    // Case 1: up to date
    let killed = [];
    const same = await reconcileKernel({
      home: root,
      expectedVersion: '0.3.50',
      discoverFn: async () => ({ health: async () => ({ pid: 42424, bundle_version: '0.3.50' }) }),
      killFn: (pid, sig) => killed.push([pid, sig]),
      waitExitFn: async () => true,
    });
    assert.equal(same.action, 'up_to_date');
    assert.equal(killed.length, 0);

    // Case 2: outdated kernel -> SIGTERM + stale gateway.json cleanup
    writeFileSync(discoveryPath, JSON.stringify({ pid: 42425 }));
    const upgraded = await reconcileKernel({
      home: root,
      expectedVersion: '0.3.50',
      discoverFn: async () => ({ health: async () => ({ pid: 42425, bundle_version: '0.3.49' }) }),
      killFn: (pid, sig) => killed.push([pid, sig]),
      waitExitFn: async () => true,
    });
    assert.equal(upgraded.action, 'stopped_outdated');
    assert.equal(upgraded.previousVersion, '0.3.49');
    assert.deepEqual(killed, [[42425, 'SIGTERM']]);
    assert.equal(existsSync(discoveryPath), false);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('pa-init apply runs only on desktop profile and provides paInit service', async () => {
  const root = mkdtempSync(join(tmpdir(), 'pa-init-apply-'));
  try {
    let provided = null;
    apply({ profileContext: { name: 'pa-kernel' }, provide: (k, v) => { provided = [k, v]; } }, { home: root, dshHome: root });
    assert.equal(provided, null);

    apply(
      { profileContext: { name: 'desktop' }, provide: (k, v) => { provided = [k, v]; } },
      { home: join(root, 'ds-dot'), dshHome: join(root, 'dsh'), bundle: { version: '0.3.50', root } },
    );
    assert.equal(provided?.[0], 'paInit');
    assert.equal(provided?.[1].bundleVersion, '0.3.50');
    const result = await provided[1].ready;
    assert.equal(result.action, 'none_running');
    assert.throws(() => apply({ profileContext: { name: 'desktop' } }, { accountId: '' }), TypeError);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
