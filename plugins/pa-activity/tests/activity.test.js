import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Core } from '@personal-agent/core';
import { discover } from '@personal-agent/client/discovery';
import { startGateway } from '@personal-agent/gateway';
import { attachApprovals } from '../../pa-approvals/src/store.js';
import { attachTasks } from '../../pa-tasks/src/store.js';
import { attachTimers } from '../../pa-timers/src/store.js';
import { attachProactive } from '../../pa-proactive/src/store.js';
import { HostBridge } from '../../pa-host-bridge/src/bridge.js';
import { attachActivity, sanitizeText } from '../src/service.js';

function makeTempHome() {
  return mkdtempSync(join(tmpdir(), 'pa-activity-test-'));
}

async function setupStack() {
  const home = makeTempHome();
  const core = new Core({ home });
  const gateway = await startGateway(core, { port: 0 });
  const approvals = attachApprovals(core, gateway);
  const tasks = attachTasks(core, gateway, {
    runner: async (_task, signal) => new Promise((_resolve, reject) => {
      signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })), { once: true });
    }),
  });
  const timers = attachTimers(core, gateway, { pollMs: 0 });
  const proactive = attachProactive(core, gateway, { pollMs: 0 });
  const activity = attachActivity(core, gateway);

  const client = await discover({ home });
  const authHeaders = { authorization: `Bearer ${client.token}`, 'content-type': 'application/json' };
  const getJson = async path => {
    const res = await fetch(`${client.url}${path}`, { headers: authHeaders });
    return { status: res.status, body: await res.json() };
  };
  const postJson = async (path, body = {}) => {
    const res = await fetch(`${client.url}${path}`, { method: 'POST', headers: authHeaders, body: JSON.stringify(body) });
    return { status: res.status, body: await res.json() };
  };

  return {
    home, core, gateway, approvals, tasks, timers, proactive, activity,
    getJson, postJson,
    async cleanup() {
      activity.dispose();
      proactive.dispose();
      timers.dispose();
      tasks.dispose();
      approvals.dispose();
      await gateway.close();
      core.close();
      rmSync(home, { recursive: true, force: true });
    },
  };
}

test('multi-source live aggregation and history normalization across all 5 sources', async () => {
  const env = await setupStack();
  try {
    // 1. Approval (attention)
    const approval = env.approvals.store.request({
      tool: 'bash',
      args: { command: 'rm -rf /tmp/demo' },
      summary: '请求执行高风险命令（递归删除）',
    });
    // 2. Task (active)
    const task = env.tasks.manager.start({
      subject: '分析季度数据报表',
      instruction: '整理 Q4 数据',
    });
    // 3. Timer (scheduled)
    const timer = env.timers.store.create({
      title: '每日晨会提醒',
      prompt: '提醒准备晨会',
      recurrence: { freq: 'daily', time: '09:30' },
    });
    // 4. Proactive tracking (scheduled)
    const tracked = env.proactive.store.trackItem({
      title: '跟进服务器扩容工单',
      context: '检查是否已审批完成',
      interval_minutes: 60,
    });
    // 5. System pause + resume
    env.core.setPaused(true);
    env.core.setPaused(false);

    const { status, body } = await env.getJson('/api/v1/activity');
    assert.equal(status, 200);
    assert.deepEqual(body.warnings, []);
    assert.equal(body.summary.attention_count, 1);
    assert.equal(body.summary.active_count, 1);
    assert.equal(body.summary.scheduled_count, 2);
    assert.ok(body.summary.history_total >= 3); // approval requested + pause + resume (+ task running)

    // Verify attention item
    assert.equal(body.attention[0].id, `approvals:${approval.id}`);
    assert.equal(body.attention[0].status, 'pending_user');
    assert.deepEqual(body.attention[0].actions.map(a => a.id), ['approve', 'deny']);

    // Verify active item
    assert.equal(body.active[0].id, `tasks:${task.id}`);
    assert.equal(body.active[0].category, 'task');
    assert.deepEqual(body.active[0].actions.map(a => a.id), ['cancel']);

    // Verify scheduled items
    const schedIds = body.scheduled.map(i => i.id);
    assert.ok(schedIds.includes(`timers:${timer.id}`));
    assert.ok(schedIds.includes(`proactive:${tracked.id}`));

    // Verify system pause & resume recorded in history
    const titles = body.history.map(h => h.title);
    assert.ok(titles.includes('Bot 已暂停'));
    assert.ok(titles.includes('Bot 已启动'));

    // Bucket filter
    const onlySched = await env.getJson('/api/v1/activity?bucket=scheduled');
    assert.equal(onlySched.body.attention.length, 0);
    assert.equal(onlySched.body.active.length, 0);
    assert.equal(onlySched.body.history.length, 0);
    assert.equal(onlySched.body.scheduled.length, 2);
    assert.equal(onlySched.body.summary.attention_count, 1);
  } finally {
    await env.cleanup();
  }
});

test('never prunes underlying history events and supports stable cursor + since pagination', async () => {
  const env = await setupStack();
  try {
    const baseMs = Date.parse('2026-12-01T00:00:00.000Z');
    const totalToInsert = 550;
    for (let i = 1; i <= totalToInsert; i++) {
      env.activity.service.recordEvent({
        dedupe_key: `bulk:${i}`,
        source: 'system',
        source_id: `ev-${i}`,
        category: 'system',
        status: 'info',
        title: `事件 #${i}`,
        occurred_at: new Date(baseMs + i * 60_000).toISOString(),
      });
    }

    // All 550 records must remain intact in SQLite
    const first = await env.getJson('/api/v1/activity?bucket=history&limit=100');
    assert.equal(first.status, 200);
    assert.equal(first.body.summary.history_total, totalToInsert);
    assert.equal(first.body.history.length, 100);
    assert.equal(first.body.has_more, true);
    assert.ok(first.body.next_cursor);

    // Walk all pages using before cursor and verify zero duplicates / zero gaps
    const seen = new Set(first.body.history.map(h => h.title));
    let cursor = first.body.next_cursor;
    while (cursor) {
      const page = await env.getJson(`/api/v1/activity?bucket=history&limit=200&before=${encodeURIComponent(cursor)}`);
      assert.equal(page.status, 200);
      for (const item of page.body.history) {
        assert.equal(seen.has(item.title), false, `duplicate item: ${item.title}`);
        seen.add(item.title);
      }
      cursor = page.body.next_cursor;
    }
    assert.equal(seen.size, totalToInsert);

    // Verify `since` display-window filter does not mutate underlying data
    const sinceIso = new Date(baseMs + 501 * 60_000).toISOString();
    const windowed = await env.getJson(`/api/v1/activity?bucket=history&limit=200&since=${encodeURIComponent(sinceIso)}`);
    assert.equal(windowed.body.history.length, 50);
    assert.equal(windowed.body.summary.history_total, totalToInsert);
  } finally {
    await env.cleanup();
  }
});

test('dedupe_key prevents duplicate history events', async () => {
  const env = await setupStack();
  try {
    const r1 = env.activity.service.recordEvent({
      dedupe_key: 'task:t1:v1:completed',
      source: 'tasks',
      source_id: 't1',
      category: 'task',
      status: 'completed',
      title: '导出日志',
    });
    const r2 = env.activity.service.recordEvent({
      dedupe_key: 'task:t1:v1:completed',
      source: 'tasks',
      source_id: 't1',
      category: 'task',
      status: 'completed',
      title: '导出日志',
    });
    assert.equal(r1.inserted, true);
    assert.equal(r2.inserted, false);
    assert.equal(env.activity.service.historyTotal(), 1);
  } finally {
    await env.cleanup();
  }
});

test('unified action dispatch across approvals, tasks, timers, and proactive', async () => {
  const env = await setupStack();
  try {
    // 1. Approve via unified action
    const approval = env.approvals.store.request({
      tool: 'bash',
      args: { command: 'rm -rf /tmp/x' },
      summary: '删除临时目录',
    });
    const approveRes = await env.postJson(`/api/v1/activity/${encodeURIComponent(`approvals:${approval.id}`)}/action`, {
      action: 'approve',
    });
    assert.equal(approveRes.status, 200);
    assert.equal(approveRes.body.ok, true);
    assert.equal(approveRes.body.summary.attention_count, 0);

    // Repeating approve on already decided approval returns 409
    const dupApprove = await env.postJson(`/api/v1/activity/${encodeURIComponent(`approvals:${approval.id}`)}/action`, {
      action: 'approve',
    });
    assert.equal(dupApprove.status, 409);

    // 2. Cancel task via unified action
    const task = env.tasks.manager.start({ subject: '长时间扫描', instruction: 'scan' });
    const cancelRes = await env.postJson(`/api/v1/activity/${encodeURIComponent(`tasks:${task.id}`)}/action`, {
      action: 'cancel',
    });
    assert.equal(cancelRes.status, 200);
    assert.equal(cancelRes.body.result.status, 'cancelled');

    // 3. Timer pause -> resume -> delete
    const timer = env.timers.store.create({ title: '喝水提醒', prompt: '喝水', delay_seconds: 3600 });
    const pauseTimer = await env.postJson(`/api/v1/activity/${encodeURIComponent(`timers:${timer.id}`)}/action`, { action: 'pause' });
    assert.equal(pauseTimer.status, 200);
    assert.equal(pauseTimer.body.result.status, 'paused');

    const resumeTimer = await env.postJson(`/api/v1/activity/${encodeURIComponent(`timers:${timer.id}`)}/action`, { action: 'resume' });
    assert.equal(resumeTimer.status, 200);
    assert.equal(resumeTimer.body.result.status, 'active');

    const delTimer = await env.postJson(`/api/v1/activity/${encodeURIComponent(`timers:${timer.id}`)}/action`, { action: 'delete' });
    assert.equal(delTimer.status, 200);
    assert.equal(delTimer.body.result.status, 'cancelled');

    // 4. Proactive pause -> resume -> scan_now -> resolve
    const item = env.proactive.store.trackItem({ title: '盯紧发布状态', interval_minutes: 30, priority: 'high' });
    const pauseItem = await env.postJson(`/api/v1/activity/${encodeURIComponent(`proactive:${item.id}`)}/action`, { action: 'pause' });
    assert.equal(pauseItem.status, 200);
    assert.equal(pauseItem.body.result.status, 'paused');

    const scanNow = await env.postJson(`/api/v1/activity/${encodeURIComponent(`proactive:${item.id}`)}/action`, { action: 'scan_now' });
    assert.equal(scanNow.status, 200);
    assert.equal(scanNow.body.result.enqueued, 1);

    const resolveItem = await env.postJson(`/api/v1/activity/${encodeURIComponent(`proactive:${item.id}`)}/action`, { action: 'resolve' });
    assert.equal(resolveItem.status, 200);
    assert.equal(resolveItem.body.result.status, 'resolved');

    // Unsupported source returns 404
    const unknownSource = await env.postJson('/api/v1/activity/unknown:123/action', { action: 'noop' });
    assert.equal(unknownSource.status, 404);
  } finally {
    await env.cleanup();
  }
});

test('overdue timers skipped during Bot pause are recorded in activity history', async () => {
  const env = await setupStack();
  try {
    const pastIso = new Date(Date.now() - 60_000).toISOString();
    env.timers.store.create({ title: '午间提醒', prompt: '吃饭', run_at: pastIso });
    env.core.setPaused(true);
    const fired = env.timers.store.tick(Date.now());
    assert.equal(fired.length, 0);

    const { body } = await env.getJson('/api/v1/activity?bucket=history&source=timers');
    assert.equal(body.history.length, 1);
    assert.equal(body.history[0].status, 'skipped');
    assert.equal(body.history[0].title, '午间提醒');
  } finally {
    await env.cleanup();
  }
});

test('provider fault isolation and sanitizeText object handling', async () => {
  const env = await setupStack();
  try {
    assert.equal(sanitizeText({ message: 'Insufficient Balance', code: 'QUOTA' }), 'Insufficient Balance');
    assert.equal(sanitizeText(new Error('network_down')), 'network_down');

    const off = env.core.registerActivityProvider('broken_plugin', () => {
      throw new Error('db_locked');
    });
    try {
      env.timers.store.create({ title: '正常定时', prompt: 'ok', delay_seconds: 600 });
      const { status, body } = await env.getJson('/api/v1/activity');
      assert.equal(status, 200);
      assert.equal(body.scheduled.length, 1);
      assert.equal(body.warnings.length, 1);
      assert.equal(body.warnings[0].source, 'broken_plugin');
      assert.match(body.warnings[0].error, /db_locked/);
    } finally {
      off();
    }
  } finally {
    await env.cleanup();
  }
});

test('HostBridge allows /api/v1/activity and /api/v1/activity/:id/action and blocks invalid routes', async () => {
  const env = await setupStack();
  const bridge = new HostBridge({ home: env.home });
  try {
    const timer = env.timers.store.create({ title: '桥接测试提醒', prompt: 'test', delay_seconds: 1200 });

    const listRes = await bridge.forward('/api/v1/activity?bucket=scheduled');
    assert.equal(listRes.status, 200);
    const listBody = await listRes.json();
    assert.equal(listBody.scheduled.length, 1);

    const actionRes = await bridge.forward(`/api/v1/activity/${encodeURIComponent(`timers:${timer.id}`)}/action`, {
      method: 'POST',
      body: { action: 'pause' },
    });
    assert.equal(actionRes.status, 200);
    const actionBody = await actionRes.json();
    assert.equal(actionBody.result.status, 'paused');

    const blocked = await bridge.forward('/api/v1/activity/delete-all', { method: 'DELETE' });
    assert.equal(blocked.status, 403);
  } finally {
    bridge.close();
    await env.cleanup();
  }
});
