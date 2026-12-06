import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Core } from '@personal-agent/core';
import { startGateway } from '../../pa-gateway/src/server.js';
import { HostBridge } from '../../pa-host-bridge/src/bridge.js';
import { apply } from '../src/host/index.js';

test('Desktop config is validated and persisted only by independent Core; session route returns PA identity', async () => {
  const home = mkdtempSync(join(tmpdir(), 'pa-ui-profile-')); let core = new Core({ home });
  const session = core.sessionId; const gateway = await startGateway(core); const bridge = new HostBridge({ home });
  const routes = new Map(), cleanups = [];
  apply({ profileContext: { name: 'desktop' }, paHostBridge: bridge,
    inject(_deps, callback) { callback(this); }, effect(fn) { cleanups.push(fn()); },
    connection: { fetch: { register(route) { routes.set(route.path, route); return () => routes.delete(route.path); } } },
  });
  const config = routes.get('/api/personal-agent/desktop-ui/config');
  const patch = data => config.fetch(new Request('http://localhost/config', { method: 'PATCH', body: JSON.stringify(data) }));
  try {
    assert.equal((await patch({ botName: '小点', customInstructions: 'Remember context' })).status, 200);
    assert.equal((await patch({ avatarUrl: 'javascript:alert(1)' })).status, 400);
    for (const invalid of [null, [], { botName: ' ' }, { unexpected: 'x' }]) assert.equal((await patch(invalid)).status, 400);
    assert.equal((await (await config.fetch(new Request('http://localhost/config'))).json()).botName, '小点');
    assert.equal((await (await routes.get('/api/personal-agent/desktop-ui/session').fetch(new Request('http://localhost/session'))).json()).sessionId, session);
  } finally { for (const off of cleanups) off(); bridge.close(); await gateway.close(); core.close(); }
  try { core = new Core({ home }); assert.equal(core.desktopProfile().botName, '小点'); assert.equal(core.sessionId, session); }
  finally { core.close(); rmSync(home, { recursive: true, force: true }); }
});
