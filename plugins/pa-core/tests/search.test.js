import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Core } from '../src/core.js';
import { startGateway } from '../../pa-gateway/src/server.js';
import { HostBridge } from '../../pa-host-bridge/src/bridge.js';
import { PAClient } from '../../pa-client/src/index.js';

test('conversation search finds older messages with context and unified search aggregates providers', async () => {
  const home = mkdtempSync(join(tmpdir(), 'pa-search-'));
  const core = new Core({ home });
  const gateway = await startGateway(core);
  const bridge = new HostBridge({ home });
  const client = new PAClient(gateway.discovery);
  try {
    core.registerSearchProvider('notes', ({ query, limit }) =>
      [{ id: 'n1', text: '季度预算复盘' }].filter(n => n.text.includes(query)).slice(0, limit),
    );

    const s1 = core.submit({ content: '第一轮：帮我记住季度预算目标是 50 万', client_message_id: 's1' });
    core.claim();
    core.publish(s1.run_id, '好的，已记下季度预算目标 50 万。');

    const s2 = core.submit({ content: '第二轮：今天天气怎么样', client_message_id: 's2' });
    core.claim();
    core.publish(s2.run_id, '今天晴转多云。');

    const s3 = core.submit({ content: '第三轮：聊聊架构设计', client_message_id: 's3' });
    core.claim();
    core.publish(s3.run_id, '我们可以按模块拆分。');

    const found = core.searchMessages({ query: '季度预算 50', role: 'user', context: 1 });
    assert.equal(found.total, 1);
    assert.equal(found.matches[0].event_id, 's1');
    assert.equal(found.matches[0].context_after.length, 1);
    assert.ok(found.matches[0].context_after[0].content.includes('50 万'));

    // Unified search via PAClient and HostBridge
    const unified = await client.search('季度预算', { kinds: ['messages', 'notes'] });
    assert.equal(unified.results.messages.length, 2);
    assert.equal(unified.results.notes.length, 1);

    const bridgeRes = await bridge.forward('/api/v1/search?q=' + encodeURIComponent('季度预算'));
    assert.equal(bridgeRes.status, 200);
    const bridgeData = await bridgeRes.json();
    assert.equal(bridgeData.results.messages.length, 2);

    // Invalid query rejected
    await assert.rejects(client.search('   '), err => err.status === 400 && err.message === 'invalid_search_query');
  } finally {
    bridge.close();
    await gateway.close();
    core.close();
    rmSync(home, { recursive: true, force: true });
  }
});
