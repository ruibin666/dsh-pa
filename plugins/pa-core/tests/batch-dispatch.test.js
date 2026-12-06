import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Core } from '../src/core.js';
import { Foreground } from '../../pa-foreground/src/foreground.js';
import { attachProactive } from '../../pa-proactive/src/store.js';

test('pending chat burst coalesces into one run and both submissions resolve to the same reply', async () => {
  const home = mkdtempSync(join(tmpdir(), 'pa-batch-chat-'));
  const core = new Core({ home });
  const seenEvents = [];
  const foreground = new Foreground(core, {
    async complete(messages) {
      const lastUser = JSON.parse(messages.at(-1).content);
      seenEvents.push(lastUser.current_events);
      return { role: 'assistant', content: `收到 ${lastUser.current_events.length} 条消息` };
    },
  }, { quickResponseTimeoutMs: 0 });
  try {
    core.submit({ content: '第一句', client_message_id: 'burst-1' });
    core.submit({ content: '第二句', client_message_id: 'burst-2' });
    foreground.start();
    await new Promise(r => setTimeout(r, 80));

    assert.equal(seenEvents.length, 1);
    assert.equal(seenEvents[0].length, 2);
    assert.equal(seenEvents[0][0].text, '第一句');
    assert.equal(seenEvents[0][1].text, '第二句');

    const sub1 = core.submission('burst-1');
    const sub2 = core.submission('burst-2');
    assert.equal(sub1.status, 'completed');
    assert.equal(sub2.status, 'completed');
    assert.equal(sub1.run_id, sub2.run_id);
    assert.equal(sub2.text, '收到 2 条消息');
  } finally {
    await foreground.stop();
    core.close();
    rmSync(home, { recursive: true, force: true });
  }
});

test('buffered events wait until eligible_at and coalesce across sources sharing window_id', () => {
  const home = mkdtempSync(join(tmpdir(), 'pa-buffered-'));
  const core = new Core({ home });
  try {
    const future = '2026-12-04T12:00:00.000Z';
    core.postEvent({
      id: 'buf-1',
      source: 'proactive',
      dispatch_mode: 'buffered',
      eligible_at: future,
      window_id: 'buf:2026-12-04:12:00',
      payload: { type: 'proactive.check', title: 'A' },
    });
    core.postEvent({
      id: 'buf-2',
      source: 'timers',
      dispatch_mode: 'buffered',
      eligible_at: future,
      window_id: 'buf:2026-12-04:12:00',
      payload: { type: 'timer.fired', title: 'B' },
    });

    assert.equal(core.nextEligibleAt(), future);
    // Before eligible_at -> nothing claimed
    assert.equal(core.claim('2026-12-04T11:59:00.000Z'), null);

    // At eligible_at -> both events coalesce into 1 run
    const run = core.claim('2026-12-04T12:00:00.000Z');
    assert.ok(run);
    assert.equal(run.batched_events.length, 2);
    assert.deepEqual(run.batched_events.map(e => e.source), ['proactive', 'timers']);
    assert.equal(core.claim('2026-12-04T12:00:01.000Z'), null);
  } finally {
    core.close();
    rmSync(home, { recursive: true, force: true });
  }
});

test('quiet proactive run does not consume daily proactive notification quota', () => {
  const home = mkdtempSync(join(tmpdir(), 'pa-quota-quiet-'));
  const core = new Core({ home });
  const { store, dispose } = attachProactive(core, undefined, { pollMs: 0 });
  try {
    store.dispatchRules({ max_daily_proactive: 1 });
    store.trackItem({ title: '检查项一', next_check_at: '2026-12-05T02:00:00Z' });
    const first = store.scan(new Date('2026-12-05T02:00:00Z'));
    assert.equal(first.enqueued, 1);

    const run = core.claim('2026-12-05T02:00:01Z');
    assert.ok(run);
    // Agent finishes quietly -> zero Outbox message published -> quota refunded!
    core.completeQuietly(run.id, 'no change');

    store.trackItem({ title: '检查项二', next_check_at: '2026-12-05T02:05:00Z' });
    const second = store.scan(new Date('2026-12-05T02:05:00Z'));
    assert.equal(second.enqueued, 1);
  } finally {
    dispose();
    core.close();
    rmSync(home, { recursive: true, force: true });
  }
});
