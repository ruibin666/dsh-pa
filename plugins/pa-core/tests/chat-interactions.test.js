import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Core } from '../src/core.js';
import { startGateway } from '../../pa-gateway/src/server.js';
import { HostBridge } from '../../pa-host-bridge/src/bridge.js';
import { PAClient } from '../../pa-client/src/index.js';
import { Foreground } from '../../pa-foreground/src/foreground.js';

test('quote persists in ledger, appears in history, and reaches foreground model context', async () => {
  const home = mkdtempSync(join(tmpdir(), 'pa-quote-'));
  const core = new Core({ home });
  const observed = [];
  const foreground = new Foreground(core, {
    async complete(messages) {
      observed.push(messages.map(m => ({ ...m })));
      return { role: 'assistant', content: '收到引用' };
    },
  }, { quickResponseTimeoutMs: 0 });
  const gateway = await startGateway(core);
  const client = new PAClient(gateway.discovery);
  try {
    foreground.start();
    await client.sendAndWait('第一条消息', { id: 'msg-1' });
    const firstHistory = await client.history();
    const assistantMsg = firstHistory.items.find(m => m.role === 'assistant');
    assert.ok(assistantMsg);

    const quote = { message_id: String(assistantMsg.seq), role: 'assistant', text: '  收到引用  ' };
    const accepted = await client.sendAndWait('针对上面那句补充一下', { id: 'msg-2', quote });
    assert.equal(accepted.receipt_state, 'delivered');
    assert.ok(Number.isInteger(accepted.user_message_seq));
    assert.ok(Number.isInteger(accepted.assistant_message_seq));

    const history = await client.history();
    const quotedUser = history.items.find(m => m.event_id === 'msg-2' && m.role === 'user');
    assert.deepEqual(quotedUser.quote, { message_id: String(assistantMsg.seq), role: 'assistant', text: '收到引用' });
    assert.equal(quotedUser.receipt_state, 'delivered');

    // Verify model received quoted_message in current_events
    const secondCallUser = JSON.parse(observed[1].at(-1).content);
    assert.deepEqual(secondCallUser.current_events[0].quoted_message, {
      message_id: String(assistantMsg.seq),
      role: 'assistant',
      text: '收到引用',
    });

    // Reject invalid quote
    await assert.rejects(
      client.send('bad', { id: 'msg-bad', quote: { message_id: '', role: 'assistant', text: 'x' } }),
      err => err.status === 400 && err.message === 'invalid_quote',
    );
  } finally {
    await foreground.stop?.();
    await gateway.close();
    core.close();
    rmSync(home, { recursive: true, force: true });
  }
});

test('reactions toggle and persist across restart, emit SSE, and forward via HostBridge', async () => {
  const home = mkdtempSync(join(tmpdir(), 'pa-react-'));
  let core = new Core({ home });
  let gateway = await startGateway(core);
  let bridge = new HostBridge({ home });
  let client = new PAClient(gateway.discovery);
  try {
    const sub = await client.send('hello reaction', { id: 'react-msg-1' });
    const msgId = String(sub.user_message_seq);

    // Toggle ON via HostBridge
    const addRes = await bridge.forward('/api/v1/chat/reactions', {
      method: 'POST',
      body: { message_id: msgId, emoji: '👍' },
    });
    assert.equal(addRes.status, 200);
    const added = await addRes.json();
    assert.equal(added.active, true);
    assert.equal(added.reactions.length, 1);
    assert.equal(added.reactions[0].emoji, '👍');
    assert.equal(added.reactions[0].sender, 'user');

    // History includes reactions
    const history = await client.history();
    assert.equal(history.items[0].reactions.length, 1);
    assert.equal(history.items[0].reactions[0].emoji, '👍');

    // Event log recorded message.reaction
    const reactionEvent = core.events(0).find(e => e.type === 'message.reaction');
    assert.ok(reactionEvent);
    assert.equal(reactionEvent.data.message_id, msgId);
    assert.equal(reactionEvent.data.active, true);

    // Restart Core and verify SQLite persistence
    bridge.close();
    await gateway.close();
    core.close();

    core = new Core({ home });
    gateway = await startGateway(core);
    bridge = new HostBridge({ home });
    client = new PAClient(gateway.discovery);

    const afterRestart = await client.history();
    assert.equal(afterRestart.items[0].reactions.length, 1);
    assert.equal(afterRestart.items[0].reactions[0].emoji, '👍');

    // Toggle OFF via PAClient
    const removed = await client.toggleReaction(msgId, '👍');
    assert.equal(removed.active, false);
    assert.deepEqual(removed.reactions, []);
    const emptyHistory = await client.history();
    assert.equal(emptyHistory.items[0].reactions, undefined);
  } finally {
    bridge.close();
    await gateway.close();
    core.close();
    rmSync(home, { recursive: true, force: true });
  }
});

test('typing state and receipt lifecycle transition queued -> processing -> delivered/failed with SSE', async () => {
  const home = mkdtempSync(join(tmpdir(), 'pa-typing-'));
  const core = new Core({ home });
  const gateway = await startGateway(core);
  const bridge = new HostBridge({ home });
  const client = new PAClient(gateway.discovery);
  try {
    // Initially idle via both PAClient and HostBridge
    const idle = await client.typing();
    assert.deepEqual(idle, { active: false, run_id: null, event_id: null, source: null });
    const bridgeTyping = await bridge.forward('/api/v1/chat/typing');
    assert.equal(bridgeTyping.status, 200);
    assert.equal((await bridgeTyping.json()).active, false);

    // Submit -> queued
    const queued = await client.send('ping typing', { id: 'typing-1' });
    assert.equal(queued.status, 'pending');
    assert.equal(queued.receipt_state, 'queued');
    assert.ok(queued.created_at);
    assert.equal(queued.finished_at, null);

    // Claim -> processing + typing active
    const run = core.claim();
    assert.ok(run);
    const active = await client.typing();
    assert.deepEqual(active, { active: true, run_id: run.id, event_id: 'typing-1', source: 'chat' });
    const processing = await client.submission('typing-1');
    assert.equal(processing.receipt_state, 'processing');

    // Fresh SSE connection immediately receives current typing=true snapshot, then live typing=false on publish
    const streamRes = await bridge.forward('/api/v1/events/stream');
    const reader = streamRes.body.getReader();
    const firstChunk = new TextDecoder().decode((await reader.read()).value);
    assert.ok(firstChunk.includes('event: typing'));
    assert.ok(firstChunk.includes('"active":true'));

    // Publish -> delivered + live typing=false SSE frame
    core.publish(run.id, 'pong');
    const secondChunk = new TextDecoder().decode((await reader.read()).value);
    assert.ok(secondChunk.includes('event: typing'));
    assert.ok(secondChunk.includes('"active":false'));
    assert.ok(secondChunk.includes('event: message.published'));
    await reader.cancel();
    const doneTyping = await client.typing();
    assert.equal(doneTyping.active, false);
    assert.equal(doneTyping.run_id, null);
    const delivered = await client.submission('typing-1');
    assert.equal(delivered.receipt_state, 'delivered');
    assert.ok(delivered.finished_at);
    assert.ok(Number.isInteger(delivered.assistant_message_seq));

    // Failed run -> receipt_state failed + typing false
    await client.send('will fail', { id: 'typing-2' });
    const run2 = core.claim();
    core.fail(run2.id, 'model_timeout', false);
    const failed = await client.submission('typing-2');
    assert.equal(failed.receipt_state, 'failed');
    assert.equal((await client.typing()).active, false);
  } finally {
    bridge.close();
    await gateway.close();
    core.close();
    rmSync(home, { recursive: true, force: true });
  }
});
