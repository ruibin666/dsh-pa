import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Core } from '@personal-agent/core';
import {
  attachProactive,
  isInQuietHours,
  evaluateProactiveGate,
  matchDispatchRules,
  resolveBufferedWindow,
} from '../src/store.js';

test('pa-proactive tracks items, updates dispatch rules, and injects context', () => {
  const home = mkdtempSync(join(tmpdir(), 'pa-proactive-'));
  const core = new Core({ home });
  const { store, dispose } = attachProactive(core, undefined, { pollMs: 0 });
  try {
    const item = core.tools.get('track_item').execute({ title: '跟进 Stage 3 验收', status: 'waiting', note: '等用户实测' });
    core.tools.get('pa_dispatch_rules').execute({ quiet_hours: '23:00-08:00', max_daily_proactive: 4 });
    const ctxText = core.contexts.get('proactive')();
    assert.ok(ctxText.includes('跟进 Stage 3 验收'));
    assert.ok(ctxText.includes('23:00-08:00'));

    const updated = core.tools.get('update_tracked_item').execute({ id: item.id, status: 'done', note: '已验收通过' });
    assert.equal(updated.status, 'done');
    assert.ok(!core.contexts.get('proactive')().includes('跟进 Stage 3 验收'));
    assert.equal(store.read().dispatch_rules.max_daily_proactive, 4);
  } finally {
    dispose();
    core.close();
    rmSync(home, { recursive: true, force: true });
  }
});

test('pa-proactive enforces quiet hours, daily cap, high-priority bypass, dispatch rules, and buffered windows', () => {
  const qh = { enabled: true, start: '23:00', end: '07:00', timeZone: 'Asia/Shanghai' };
  // 23:30 Asia/Shanghai = 15:30 UTC
  assert.equal(isInQuietHours(qh, new Date('2026-12-04T15:30:00Z')), true);
  // 10:00 Asia/Shanghai = 02:00 UTC
  assert.equal(isInQuietHours(qh, new Date('2026-12-04T02:00:00Z')), false);

  const cfg = { enabled: true, maxDailyProactive: 1, sweepIntervalMinutes: 120, quietHours: qh, dispatchRules: [] };
  assert.deepEqual(evaluateProactiveGate(cfg, 0, 'normal', new Date('2026-12-04T15:30:00Z')), { allowed: false, reason: 'quiet_hours', deferMinutes: 30 });
  assert.deepEqual(evaluateProactiveGate(cfg, 0, 'high', new Date('2026-12-04T15:30:00Z')), { allowed: true });
  assert.deepEqual(evaluateProactiveGate(cfg, 1, 'normal', new Date('2026-12-04T02:00:00Z')), { allowed: false, reason: 'daily_limit_reached', deferMinutes: 60 });

  // Exclude takes precedence over include.
  const rules = [
    { id: 'r1', mode: 'include', pattern: 'deploy' },
    { id: 'r2', mode: 'exclude', pattern: 'staging', isRegex: true },
  ];
  assert.equal(matchDispatchRules({ sourceId: 'ci', payload: { title: 'Prod deploy ok' } }, rules), 'immediate');
  assert.equal(matchDispatchRules({ sourceId: 'ci', payload: { title: 'Staging deploy ok' } }, rules), 'buffered');

  // Buffered window landing in quiet hours (23:30 CST -> next slot 00:00 CST -> pushed to 07:00 CST = 23:00 UTC)
  const buffered = resolveBufferedWindow('2026-12-04T15:30:00Z', { intervalMinutes: 120, quietHours: qh });
  assert.equal(buffered, '2026-12-04T23:00:00.000Z');
});

test('pa-proactive scan defers in quiet hours, wakes Inbox when due, and manages dispatch rules', () => {
  const home = mkdtempSync(join(tmpdir(), 'pa-proactive-scan-'));
  const core = new Core({ home });
  const { store, dispose } = attachProactive(core, undefined, { pollMs: 0 });
  try {
    store.dispatchRules({ quiet_hours: '23:00-07:00', max_daily_proactive: 1 });
    const normalItem = store.trackItem({
      title: '检查构建状态',
      context: '看 CI 是否通过',
      priority: 'normal',
      next_check_at: '2026-12-04T15:00:00Z',
      interval_minutes: 30,
    });
    // At 23:30 CST (15:30 UTC), normal item is deferred by 30m.
    const quietScan = store.scan(new Date('2026-12-04T15:30:00Z'));
    assert.deepEqual(quietScan, { checked: 1, enqueued: 0, deferred: 1 });
    assert.equal(store.getItem(normalItem.id).next_check_at, '2026-12-04T16:00:00.000Z');
    assert.equal(core.claim(), null);

    // At 10:00 CST next morning (2026-12-05T02:00:00Z), item is due and allowed.
    const morningScan = store.scan(new Date('2026-12-05T02:00:00Z'));
    assert.deepEqual(morningScan, { checked: 1, enqueued: 1, deferred: 0 });
    const run = core.claim();
    assert.equal(run.source, 'proactive');
    assert.equal(run.payload.type, 'proactive.check');
    assert.equal(run.payload.tracking_id, normalItem.id);
    assert.equal(store.getItem(normalItem.id).next_check_at, '2026-12-05T02:30:00.000Z');

    // Second item on same day hits max_daily_proactive = 1 and gets deferred by 60m.
    const secondItem = store.trackItem({ title: '检查邮件', next_check_at: '2026-12-05T02:00:00Z' });
    const cappedScan = store.scan(new Date('2026-12-05T02:05:00Z'));
    assert.deepEqual(cappedScan, { checked: 1, enqueued: 0, deferred: 1 });
    assert.equal(store.getItem(secondItem.id).next_check_at, '2026-12-05T03:05:00.000Z');

    // manage_dispatch_rules add/list/remove
    const added = core.tools.get('manage_dispatch_rules').execute({ action: 'add', mode: 'exclude', pattern: 'newsletter' });
    assert.equal(added.rules.length, 1);
    const removed = core.tools.get('manage_dispatch_rules').execute({ action: 'remove', id: added.added.id });
    assert.equal(removed.rules.length, 0);
  } finally {
    dispose();
    core.close();
    rmSync(home, { recursive: true, force: true });
  }
});
