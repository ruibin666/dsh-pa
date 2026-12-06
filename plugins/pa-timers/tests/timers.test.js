import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Core } from '@personal-agent/core';
import { Foreground } from '../../pa-foreground/src/foreground.js';
import { attachTimers } from '../src/store.js';

test('pa-timers fires due one-shot and recurring timers into Inbox and wakes foreground', async () => {
  const home = mkdtempSync(join(tmpdir(), 'pa-timers-'));
  const core = new Core({ home });
  const { store, dispose } = attachTimers(core, null, { pollMs: 0 });
  try {
    const onceTimer = core.tools.get('schedule_create').execute({ title: '喝水提醒', prompt: '提醒用户喝水', delay_seconds: 0 });
    const recTimer = store.create({ title: '巡检', prompt: '检查进度', delay_seconds: 0, interval_seconds: 60 });
    assert.equal(store.list().length, 2);

    const fired = store.tick(Date.now() + 1000);
    assert.equal(fired.length, 2);
    assert.equal(store.get(onceTimer.id).status, 'fired');
    assert.equal(store.get(recTimer.id).status, 'active');
    assert.equal(store.get(recTimer.id).fire_count, 1);

    const front = new Foreground(core, {
      async complete(messages) {
        const evt = JSON.parse(messages.at(-1).content).current_events[0];
        return { role: 'assistant', content: `提醒：${evt.payload.title}` };
      },
    }, { quickResponseTimeoutMs: 0 });
    await front.drain();
    assert.equal(core.submission(fired[0].event_id).text, '提醒：喝水提醒');
    assert.equal(core.submission(fired[1].event_id).text, '提醒：巡检');

    store.cancel(recTimer.id);
    assert.equal(store.get(recTimer.id).status, 'cancelled');
  } finally {
    dispose();
    core.close();
    rmSync(home, { recursive: true, force: true });
  }
});
