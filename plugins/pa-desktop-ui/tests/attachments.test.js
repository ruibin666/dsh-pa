import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Core } from '@personal-agent/core';
import { startGateway } from '../../pa-gateway/src/server.js';
import { HostBridge } from '../../pa-host-bridge/src/bridge.js';
test('UI attachments pass through bridge to account store and public history', async () => {
  const home = mkdtempSync(join(tmpdir(), 'pa-ui-attachment-')); const core = new Core({ home });
  const gateway = await startGateway(core); const bridge = new HostBridge({ home });
  try {
    const file = await (await bridge.forward('/api/v1/attachments', { method: 'POST', body: { name: 'proof.txt', media_type: 'text/plain', base64: Buffer.from('proof').toString('base64') } })).json();
    await (await bridge.forward('/api/v1/chat/messages', { method: 'POST', body: { content: 'Read this', client_message_id: 'attachment', attachment_ids: [file.id] } })).json();
    const history = await (await bridge.forward('/api/v1/chat/messages')).json();
    assert.equal(history.items[0].attachments[0].id, file.id);
    assert.equal(await (await bridge.forward('/api/v1/attachments/' + file.id)).text(), 'proof');
  } finally { bridge.close(); await gateway.close(); core.close(); rmSync(home, { recursive: true, force: true }); }
});
