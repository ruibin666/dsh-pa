import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Core } from '@personal-agent/core';
import { startGateway } from '@personal-agent/gateway';
import { attachTasks } from '../../pa-tasks/src/store.js';
import { attachApprovals } from '../../pa-approvals/src/store.js';
import { attachTimers } from '../../pa-timers/src/store.js';
import { attachProactive } from '../../pa-proactive/src/store.js';
import { attachState, deriveBotState } from '../src/aggregator.js';

function baseFacts(overrides = {}) {
  return {
    coreFacts: {
      running: null,
      eligible_pending_count: 0,
      next_eligible_at: null,
      unconfirmed: [],
      recent_outcomes: [],
      ...(overrides.coreFacts ?? {}),
    },
    foregroundPhase: overrides.foregroundPhase ?? null,
    tasksFact: {
      active: [],
      recent_outcomes: [],
      status_by_id: {},
      ...(overrides.tasksFact ?? {}),
    },
    approvalsFact: {
      pending: [],
      ...(overrides.approvalsFact ?? {}),
    },
    instanceId: 'inst-1',
  };
}

test('BOT_STATE_LAYER1 §7: all 14 parallel aggregation baseline scenarios', () => {
  const mkTask = (id, status, extra = {}) => ({
    id, subject: `Task ${id}`, engine: 'dsh', status, version: 1,
    phase: 'unknown', execution_mode: 'desktop_native', workspace_title: 'Dot',
    external_session_id: '', next_step: '', created_at: '2026-12-06T00:00:00Z', updated_at: '2026-12-06T00:00:00Z',
    ...extra,
  });
  const mkRun = (id = 'r1') => ({ run_id: id, event_id: `ev-${id}`, source: 'chat', created_at: '2026-12-06T00:00:00Z' });
  const mkApproval = (id, { run_id = null, task_id = null } = {}) => ({
    id, run_id, task_id, tool: 'bash', summary: 'rm -rf', created_at: '2026-12-06T00:00:00Z',
  });

  // 1. No fg, no bg, no blockers -> idle
  let s = deriveBotState(baseFacts());
  assert.equal(s.work, 'idle');
  assert.equal(s.attention.blocker_count, 0);

  // 2. Eligible pending fg -> queued
  s = deriveBotState(baseFacts({ coreFacts: { eligible_pending_count: 1 } }));
  assert.equal(s.work, 'queued');
  assert.equal(s.foreground.status, 'queued');

  // 3. Running fg -> working
  s = deriveBotState(baseFacts({
    coreFacts: { running: mkRun('r1') },
    foregroundPhase: { run_id: 'r1', phase: 'running_tools', active_tool_count: 2 },
  }));
  assert.equal(s.work, 'working');
  assert.equal(s.foreground.active.phase, 'running_tools');
  assert.equal(s.foreground.active.active_tool_count, 2);

  // 4. Two running bg tasks -> working
  s = deriveBotState(baseFacts({
    tasksFact: { active: [mkTask('t1', 'running'), mkTask('t2', 'running')], status_by_id: { t1: 'running', t2: 'running' } },
  }));
  assert.equal(s.work, 'working');
  assert.equal(s.background.running_count, 2);

  // 5. Running fg + waiting_user bg -> working, preserves blocker
  s = deriveBotState(baseFacts({
    coreFacts: { running: mkRun('r1') },
    tasksFact: { active: [mkTask('t1', 'waiting_user', { next_step: 'Need choice' })], status_by_id: { t1: 'waiting_user' } },
  }));
  assert.equal(s.work, 'working');
  assert.equal(s.attention.blocker_count, 1);
  assert.equal(s.attention.blockers[0].kind, 'task_input');

  // 6. One running bg + one waiting_user bg -> working, preserves blocker
  s = deriveBotState(baseFacts({
    tasksFact: {
      active: [mkTask('t1', 'running'), mkTask('t2', 'waiting_user')],
      status_by_id: { t1: 'running', t2: 'waiting_user' },
    },
  }));
  assert.equal(s.work, 'working');
  assert.equal(s.attention.blocker_count, 1);

  // 7. Only waiting_user bg -> waiting_user
  s = deriveBotState(baseFacts({
    tasksFact: { active: [mkTask('t1', 'waiting_user')], status_by_id: { t1: 'waiting_user' } },
  }));
  assert.equal(s.work, 'waiting_user');

  // 8. Completed fg approval prompt + pending fg approval -> waiting_user
  s = deriveBotState(baseFacts({
    approvalsFact: { pending: [mkApproval('a1', { run_id: 'r-done' })] },
  }));
  assert.equal(s.work, 'waiting_user');
  assert.equal(s.attention.blockers[0].kind, 'approval');

  // 9. Eligible pending fg + waiting_user bg -> queued, preserves blocker
  s = deriveBotState(baseFacts({
    coreFacts: { eligible_pending_count: 1 },
    tasksFact: { active: [mkTask('t1', 'waiting_user')], status_by_id: { t1: 'waiting_user' } },
  }));
  assert.equal(s.work, 'queued');
  assert.equal(s.attention.blocker_count, 1);

  // 10. Bg completed + callback created pending fg -> queued
  s = deriveBotState(baseFacts({
    coreFacts: { eligible_pending_count: 1 },
    tasksFact: {
      active: [],
      recent_outcomes: [{ id: 't1', subject: 'T1', engine: 'dsh', status: 'completed', version: 2, finished_at: '2026-12-06T00:01:00Z' }],
      status_by_id: { t1: 'completed' },
    },
  }));
  assert.equal(s.work, 'queued');
  assert.equal(s.outcomes[0].kind, 'task');

  // 11. Fg summarizing completed bg -> working
  s = deriveBotState(baseFacts({
    coreFacts: { running: mkRun('r-sum') },
    tasksFact: { active: [], status_by_id: { t1: 'completed' } },
  }));
  assert.equal(s.work, 'working');

  // 12. Bg failed + callback finished + nothing else -> idle, preserves failure outcome
  s = deriveBotState(baseFacts({
    tasksFact: {
      active: [],
      recent_outcomes: [{ id: 't1', subject: 'T1', engine: 'dsh', status: 'failed', version: 2, reason: 'QUOTA', finished_at: '2026-12-06T00:02:00Z' }],
      status_by_id: { t1: 'failed' },
    },
  }));
  assert.equal(s.work, 'idle');
  assert.equal(s.outcomes[0].status, 'failed');

  // 13. Only future scheduled (next_eligible_at set, eligible_pending_count = 0) -> idle
  s = deriveBotState(baseFacts({
    coreFacts: { eligible_pending_count: 0, next_eligible_at: '2026-12-06T01:00:00Z' },
  }));
  assert.equal(s.work, 'idle');
  assert.equal(s.foreground.next_eligible_at, '2026-12-06T01:00:00Z');

  // 14. Historical unconfirmed run only -> idle, preserves unconfirmed attention item
  s = deriveBotState(baseFacts({
    coreFacts: {
      unconfirmed: [{ run_id: 'r-old', event_id: 'ev-old', source: 'chat', error_code: 'model_timeout', finished_at: '2026-12-06T00:00:00Z' }],
    },
  }));
  assert.equal(s.work, 'idle');
  assert.equal(s.attention.blocker_count, 0);
  assert.equal(s.attention.unconfirmed_count, 1);
});

test('BOT_STATE_LAYER1 §6: approval deduplication with waiting_user task and filtering cancelled task approvals', () => {
  // Same task has waiting_user + pending approval -> counted ONCE as approval blocker
  const dedup = deriveBotState(baseFacts({
    tasksFact: {
      active: [{ id: 't1', subject: 'Deploy', engine: 'dsh', status: 'waiting_user', version: 2, next_step: 'approve', created_at: '2026-12-06T00:00:00Z', updated_at: '2026-12-06T00:00:00Z' }],
      status_by_id: { t1: 'waiting_user' },
    },
    approvalsFact: {
      pending: [{ id: 'a1', run_id: null, task_id: 't1', tool: 'bash', summary: 'rm', created_at: '2026-12-06T00:00:00Z' }],
    },
  }));
  assert.equal(dedup.work, 'waiting_user');
  assert.equal(dedup.attention.blocker_count, 1);
  assert.equal(dedup.attention.blockers[0].kind, 'approval');

  // Pending approval whose task was cancelled -> filtered out, Bot becomes idle
  const stale = deriveBotState(baseFacts({
    tasksFact: { active: [], status_by_id: { t1: 'cancelled' } },
    approvalsFact: {
      pending: [{ id: 'a1', run_id: null, task_id: 't1', tool: 'bash', summary: 'rm', created_at: '2026-12-06T00:00:00Z' }],
    },
  }));
  assert.equal(stale.work, 'idle');
  assert.equal(stale.attention.blocker_count, 0);
});

test('pa-state integrates with Core, Tasks, Approvals, Gateway /api/v1/state and eligible_at timer', async () => {
  const home = mkdtempSync(join(tmpdir(), 'pa-state-int-'));
  const core = new Core({ home });
  const gateway = await startGateway(core, { port: 0 });
  const approvals = attachApprovals(core, gateway);
  let releaseTask;
  const taskGate = new Promise(resolve => { releaseTask = resolve; });
  const tasks = attachTasks(core, gateway, {
    async runner() {
      await taskGate;
      return { status: 'completed', summary: 'done' };
    },
  });
  const state = attachState(core, gateway);

  try {
    // Initially idle
    const res1 = await fetch(`${gateway.discovery.url}/api/v1/state`, {
      headers: { authorization: `Bearer ${gateway.discovery.token}` },
    });
    assert.equal(res1.status, 200);
    const snap1 = await res1.json();
    assert.equal(snap1.work, 'idle');
    assert.equal(snap1.runtime.status, 'running');
    assert.equal(snap1.instance_id, core.instanceId);
    const rev1 = snap1.revision;

    // Start background task -> working, revision increments
    const t = tasks.manager.start({ subject: 'Long job', instruction: 'Run' });
    const snap2 = state.service.snapshot();
    assert.equal(snap2.work, 'working');
    assert.equal(snap2.background.running_count, 1);
    assert.equal(snap2.background.active[0].phase, 'unknown');
    assert.ok(snap2.revision > rev1);

    // Cancel task -> idle
    tasks.manager.cancel(t.id);
    releaseTask();
    const snap3 = state.service.snapshot();
    assert.equal(snap3.work, 'idle');
    assert.equal(snap3.outcomes[0].kind, 'task');
    assert.equal(snap3.outcomes[0].status, 'cancelled');

    // Request foreground approval -> waiting_user
    const appr = approvals.store.request({ run_id: 'r-fg', tool: 'bash', args: { command: 'rm -rf tmp' }, summary: 'delete tmp' });
    assert.equal(state.service.snapshot().work, 'waiting_user');
    approvals.store.decide(appr.id, { decision: 'denied', wake: false });
    assert.equal(state.service.snapshot().work, 'idle');

    // Future eligible_at buffered event -> idle now, automatically flips to queued once eligible_at arrives
    const futureIso = new Date(Date.now() + 90).toISOString();
    core.postEvent({ id: 'buf-1', source: 'proactive', payload: { type: 'proactive.check' }, dispatch_mode: 'buffered', eligible_at: futureIso });
    assert.equal(state.service.snapshot().work, 'idle');
    await new Promise(r => setTimeout(r, 150));
    assert.equal(state.service.snapshot().work, 'queued');
  } finally {
    state.dispose();
    tasks.dispose();
    approvals.dispose();
    await gateway.close();
    core.close();
    rmSync(home, { recursive: true, force: true });
  }
});

test('bot pause/resume persists across restart, gates proactive & timers, and skips overdue timers without backlog storm', async () => {
  const home = mkdtempSync(join(tmpdir(), 'pa-pause-int-'));
  let core = new Core({ home });
  const gateway = await startGateway(core, { port: 0 });
  const timers = attachTimers(core, gateway, { pollMs: 0 });
  const proactive = attachProactive(core, gateway, { pollMs: 0 });
  const state = attachState(core, gateway);

  try {
    // Pause via HTTP API
    const pRes = await fetch(`${gateway.discovery.url}/api/v1/bot/pause`, {
      method: 'POST',
      headers: { authorization: `Bearer ${gateway.discovery.token}`, 'content-type': 'application/json' },
      body: '{}',
    });
    assert.equal(pRes.status, 200);
    assert.equal((await pRes.json()).paused, true);
    assert.equal(core.isPaused(), true);
    assert.equal(state.service.snapshot().runtime.paused, true);

    // Schedule an interval timer + one-shot timer that become overdue while paused
    const baseMs = Date.now();
    const tOnce = timers.store.create({ title: 'Once', prompt: 'Ping', run_at: new Date(baseMs + 100).toISOString() });
    const tInt = timers.store.create({ title: 'Every 1m', prompt: 'Check', interval_seconds: 60, run_at: new Date(baseMs + 100).toISOString() });
    assert.deepEqual(timers.store.tick(baseMs + 5000), [], 'Tick while paused must not fire');
    assert.equal(timers.store.get(tOnce.id).status, 'fired', 'Missed one-shot should expire without firing');
    assert.equal(timers.store.get(tOnce.id).fire_count, 0);
    assert.ok(timers.store.get(tInt.id).run_at_ms > baseMs + 5000, 'Overdue interval timer should advance past now');
    assert.equal(timers.store.get(tInt.id).fire_count, 0);

    // Proactive scan skips while paused
    assert.equal(proactive.store.scan().paused, true);

    // Resume via HTTP API
    const rRes = await fetch(`${gateway.discovery.url}/api/v1/bot/resume`, {
      method: 'POST',
      headers: { authorization: `Bearer ${gateway.discovery.token}`, 'content-type': 'application/json' },
      body: '{}',
    });
    assert.equal(rRes.status, 200);
    assert.equal((await rRes.json()).paused, false);
    assert.equal(state.service.snapshot().runtime.paused, false);

    // Pause again and verify persistence across Core restart
    core.setPaused(true);
    state.dispose();
    proactive.dispose();
    timers.dispose();
    await gateway.close();
    core.close();

    core = new Core({ home });
    assert.equal(core.isPaused(), true);
    assert.equal(core.desktopProfile().paused, true);
  } finally {
    try { state.dispose(); } catch {}
    try { proactive.dispose(); } catch {}
    try { timers.dispose(); } catch {}
    try { await gateway.close(); } catch {}
    try { core.close(); } catch {}
    rmSync(home, { recursive: true, force: true });
  }
});
