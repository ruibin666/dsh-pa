import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, chmodSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Core } from '@personal-agent/core';
import { startGateway } from '../../pa-gateway/src/server.js';
import { HostBridge } from '../src/bridge.js';

test('bridge forwards public messages and SSE, keeps token private, rejects unsafe discovery and arbitrary destinations', async () => {
  const home = mkdtempSync(join(tmpdir(), 'pa-bridge-'));
  const core = new Core({ home }); const gateway = await startGateway(core); const bridge = new HostBridge({ home });
  try {
    assert.equal((await bridge.forward('https://example.com')).status, 403);
    assert.equal((await bridge.forward('/api/v1/chat/messages/../events/stream')).status, 403);
    const response = await bridge.forward('/api/v1/chat/messages', { method: 'POST', body: { content: 'hello', client_message_id: 'bridge-first' } });
    assert.equal(response.status, 202); await response.json();
    const history = await (await bridge.forward('/api/v1/chat/messages')).text();
    assert.ok(history.includes('hello')); assert.ok(!history.includes(gateway.discovery.token));
    const stream = await bridge.forward('/api/v1/events/stream');
    assert.equal(stream.headers.get('content-type'), 'text/event-stream');
    const reader = stream.body.getReader(); const chunk = await reader.read();
    assert.ok(new TextDecoder().decode(chunk.value).includes('message.accepted')); await reader.cancel();
    if (process.platform !== 'win32') {
      chmodSync(gateway.discoveryPath, 0o644);
      assert.equal((await bridge.forward('/health')).status, 503);
      chmodSync(gateway.discoveryPath, 0o600);
    }
    const info = JSON.parse(readFileSync(gateway.discoveryPath));
    writeFileSync(gateway.discoveryPath, JSON.stringify({ ...info, url: 'http://127.0.0.1:80/redirect' }));
    assert.equal((await bridge.forward('/health')).status, 503);
    writeFileSync(gateway.discoveryPath, JSON.stringify(info));
  } finally { bridge.close(); await gateway.close(); core.close(); rmSync(home, { recursive: true, force: true }); }
});

test('host entry is Desktop-only, registers bounded routes and disposes them', async () => {
  const { apply } = await import('../src/plugin.js');
  apply({ profileContext: { name: 'cli' }, provide() { assert.fail('CLI must remain inactive'); } });
  const routes = new Map(), cleanups = [];
  const ctx = { profileContext: { name: 'desktop' }, provide(name, value) { this[name] = value; },
    inject(_dependencies, callback) { callback(this); }, effect(fn) { cleanups.push(fn()); },
    connection: { fetch: { register(route) { routes.set(route.path, route); return () => routes.delete(route.path); } } },
  };
  apply(ctx);
  const route = routes.get('/api/personal-agent/request');
  const invalid = await route.fetch(new Request('http://localhost/api/personal-agent/request', { method: 'POST', body: '{bad' }));
  assert.equal(invalid.status, 400);
  const forbidden = await route.fetch(new Request('http://localhost/api/personal-agent/request', { method: 'POST', body: JSON.stringify({ path: 'http://localhost:80', method: 'POST' }) }));
  assert.equal(forbidden.status, 403);
  for (const off of cleanups.reverse()) off();
  assert.equal(routes.size, 0);
});

test('bridge auto-starts kernel on cold start, deduplicates concurrent callers, and refuses unsafe discovery', async () => {
  const home = mkdtempSync(join(tmpdir(), 'pa-bridge-autostart-'));
  let core, gateway, spawns = 0;
  const bridge = new HostBridge({
    home,
    autoStart: true,
    startTimeoutMs: 5000,
    async spawnKernel() {
      spawns++;
      await new Promise(r => setTimeout(r, 40));
      core = new Core({ home });
      gateway = await startGateway(core);
    },
  });
  try {
    const [r1, r2] = await Promise.all([bridge.forward('/health'), bridge.forward('/health')]);
    assert.equal(r1.status, 200);
    assert.equal(r2.status, 200);
    assert.equal(spawns, 1);
    // Unsafe/invalid discovery must still fail closed without respawning.
    if (process.platform !== 'win32') {
      chmodSync(gateway.discoveryPath, 0o644);
    } else {
      const info = JSON.parse(readFileSync(gateway.discoveryPath, 'utf8'));
      writeFileSync(gateway.discoveryPath, JSON.stringify({ ...info, url: 'http://127.0.0.1:80/redirect' }));
    }
    assert.equal((await bridge.forward('/health')).status, 503);
    assert.equal(spawns, 1);
  } finally {
    bridge.close();
    if (gateway) await gateway.close();
    core?.close();
    rmSync(home, { recursive: true, force: true });
  }
});

test('host bridge allowlists dreaming routes and rejects unknown dreaming paths', async () => {
  const home = mkdtempSync(join(tmpdir(), 'pa-bridge-dreaming-'));
  const bridge = new HostBridge({ home, accountId: 'acc', botId: 'bot', autoStart: false });
  try {
    for (const [method, path] of [
      ['GET', '/api/v1/dreaming/status'],
      ['GET', '/api/v1/dreaming/runs?limit=10'],
      ['GET', '/api/v1/dreaming/runs/run_123'],
      ['POST', '/api/v1/dreaming/run'],
      ['POST', '/api/v1/dreaming/runs/run_123/rollback'],
    ]) {
      const res = await bridge.forward(path, { method, ...(method === 'POST' ? { body: {} } : {}) });
      assert.equal(res.status, 503, `${method} ${path} should pass allowlist and fail with 503 when kernel is offline`);
    }
    const denied = await bridge.forward('/api/v1/dreaming/unknown', { method: 'GET' });
    assert.equal(denied.status, 403);
  } finally {
    bridge.close();
    rmSync(home, { recursive: true, force: true });
  }
});
