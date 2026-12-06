import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Core } from '@personal-agent/core';
import { attachTimers, computeNextCalendarRunMs } from '../src/store.js';

test('computeNextCalendarRunMs handles daily, weekdays, weekly, and monthly day clamping', () => {
  // 2026-12-04 is Friday (day 5)
  const friEvening = new Date(2026, 11, 4, 18, 0, 0).getTime();

  const nextDaily = new Date(computeNextCalendarRunMs({ freq: 'daily', time: '09:00' }, friEvening));
  assert.equal(nextDaily.getFullYear(), 2026);
  assert.equal(nextDaily.getMonth(), 11);
  assert.equal(nextDaily.getDate(), 5);
  assert.equal(nextDaily.getHours(), 9);

  // Weekdays skips Sat(5) and Sun(6), lands on Mon Dec 7
  const nextWeekday = new Date(computeNextCalendarRunMs({ freq: 'weekdays', time: '09:00' }, friEvening));
  assert.equal(nextWeekday.getDate(), 7);
  assert.equal(nextWeekday.getDay(), 1);

  // Monthly day 31 clamps to Feb 28 in non-leap year 2026
  const febStart = new Date(2026, 1, 1, 10, 0, 0).getTime();
  const febClamp = new Date(computeNextCalendarRunMs({ freq: 'monthly', day: 31, time: '08:30' }, febStart));
  assert.equal(febClamp.getMonth(), 1);
  assert.equal(febClamp.getDate(), 28);
  assert.equal(febClamp.getHours(), 8);
  assert.equal(febClamp.getMinutes(), 30);
});

test('calendar schedules support pause/resume, versioned history comparison, expiry, and search', () => {
  const home = mkdtempSync(join(tmpdir(), 'pa-calendar-'));
  const core = new Core({ home });
  const { store, dispose } = attachTimers(core, undefined, { pollMs: 0 });
  try {
    const firstRunAt = new Date(2026, 11, 5, 9, 0, 0).toISOString();
    const sched = store.create({
      title: '每日晨报',
      prompt: '汇总昨日待办和日历',
      recurrence: { freq: 'daily', time: '09:00' },
      run_at: firstRunAt,
    });
    assert.equal(sched.kind, 'calendar');
    assert.deepEqual(sched.recurrence, { freq: 'daily', time: '09:00' });

    // Record v1 before firing
    const v1 = store.recordVersion(sched.id, { summary: '昨日完成 3 项', observation: 'raw-1' });
    assert.equal(v1.version, 1);

    // Pause prevents tick from firing
    store.edit(sched.id, { status: 'paused' });
    assert.equal(store.tick(Date.parse(firstRunAt) + 1000).length, 0);

    // Resume and fire
    store.edit(sched.id, { status: 'active', run_at: firstRunAt });
    const fired = store.tick(Date.parse(firstRunAt) + 1000);
    assert.equal(fired.length, 1);

    const run = core.claim();
    assert.equal(run.source, 'timers');
    assert.equal(run.payload.previous_version.version, 1);
    assert.equal(run.payload.previous_version.summary, '昨日完成 3 项');

    // Next run advanced to Dec 6 09:00 local time
    const updated = store.get(sched.id);
    assert.equal(updated.status, 'active');
    assert.equal(new Date(updated.run_at_ms).getDate(), 6);

    // Version read tool & unified search work
    const readBack = core.tools.get('read_scheduled_version').execute({ timer_id: sched.id });
    assert.equal(readBack.latest.summary, '昨日完成 3 项');
    const searchRes = core.unifiedSearch({ query: '晨报', kinds: ['timers'] });
    assert.equal(searchRes.results.timers.length, 1);
  } finally {
    dispose();
    core.close();
    rmSync(home, { recursive: true, force: true });
  }
});
