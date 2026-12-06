import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Core } from '@personal-agent/core';
import { attachTasks } from '../src/store.js';

test('pa-tasks executes background task, posts callback to Inbox, and blocks stale callbacks after cancel', async () => {
  const home = mkdtempSync(join(tmpdir(), 'pa-tasks-'));
  const core = new Core({ home });
  let releaseSecond;
  const secondGate = new Promise(resolve => { releaseSecond = resolve; });
  const { manager, dispose } = attachTasks(core, null, {
    async runner(task, signal) {
      if (task.subject === 'Quick research') {
        return { status: 'completed', summary: 'Found 3 key papers.' };
      }
      await secondGate;
      signal.throwIfAborted();
      return { status: 'completed', summary: 'Should never deliver' };
    },
  });
  try {
    const t1 = core.tools.get('start_background_task').execute({ subject: 'Quick research', instruction: 'Find papers' });
    await new Promise(r => setTimeout(r, 30));
    assert.equal(manager.get(t1.id).status, 'completed');
    const claimed = core.claim();
    assert.equal(claimed.source, 'tasks');
    assert.equal(claimed.payload.task_id, t1.id);
    assert.equal(claimed.payload.summary, 'Found 3 key papers.');
    core.completeQuietly(claimed.id);

    const t2 = manager.start({ subject: 'Cancelable job', instruction: 'Long work' });
    assert.ok(core.contexts.get('tasks')().includes('Cancelable job'));
    const cancelled = manager.cancel(t2.id);
    assert.equal(cancelled.status, 'cancelled');
    releaseSecond();
    await new Promise(r => setTimeout(r, 30));
    assert.equal(core.claim(), null);
  } finally {
    releaseSecond();
    dispose();
    core.close();
    rmSync(home, { recursive: true, force: true });
  }
});

test('pa-tasks supports waiting_user resume via update_background_task and compensates missed callbacks', async () => {
  const home = mkdtempSync(join(tmpdir(), 'pa-tasks-resume-'));
  const core = new Core({ home });
  let step = 0;
  const { manager, dispose } = attachTasks(core, null, {
    async runner(task) {
      step += 1;
      if (step === 1) {
        return { status: 'waiting_user', summary: '需要确认是否覆盖旧文件', next_step: '等用户确认覆盖' };
      }
      return { status: 'completed', summary: `已按指示完成：${task.followup_input}` };
    },
  });
  try {
    const t = core.tools.get('start_background_task').execute({ subject: '整理报告', instruction: '生成周报' });
    await new Promise(r => setTimeout(r, 30));
    assert.equal(manager.get(t.id).status, 'waiting_user');
    assert.ok(core.contexts.get('tasks')().includes('[waiting: 等用户确认覆盖]'));

    // Consume waiting_user callback
    const cb1 = core.claim();
    assert.equal(cb1.payload.status, 'waiting_user');
    core.completeQuietly(cb1.id);

    // Resume via update_background_task
    core.tools.get('update_background_task').execute({ id: t.id, instruction: '确认覆盖，保留摘要' });
    await new Promise(r => setTimeout(r, 30));
    const finished = manager.get(t.id);
    assert.equal(finished.status, 'completed');
    assert.equal(finished.notified_version, finished.version);
    const cb2 = core.claim();
    assert.equal(cb2.payload.status, 'completed');
    assert.ok(cb2.payload.summary.includes('确认覆盖，保留摘要'));
    core.completeQuietly(cb2.id);

    // Simulate missed callback (notified_version < version) and verify flushPendingCallbacks recovers once
    manager.db.prepare('UPDATE tasks SET version=version+1 WHERE id=?').run(t.id);
    const recovered = manager.flushPendingCallbacks();
    assert.equal(recovered, 1);
    const cb3 = core.claim();
    assert.equal(cb3.payload.task_id, t.id);
    core.completeQuietly(cb3.id);
    assert.equal(manager.flushPendingCallbacks(), 0);
  } finally {
    dispose();
    core.close();
    rmSync(home, { recursive: true, force: true });
  }
});

test('pa-tasks resumes waiting_user tasks from approved and denied approval records', async () => {
  const home = mkdtempSync(join(tmpdir(), 'pa-tasks-approval-'));
  const core = new Core({ home });
  let step = 0;
  const seen = [];
  const { manager, dispose } = attachTasks(core, null, {
    async runner(task) {
      step += 1;
      seen.push({ step, followup: task.followup_input, pendingApproval: task.pending_approval_json });
      if (step === 1) {
        return { status: 'waiting_user', summary: '需要批准清理旧构建目录', next_step: 'Waiting for user approval (appr-1)' };
      }
      if (step === 2) {
        return { status: 'waiting_user', summary: '需要批准推送远程分支', next_step: 'Waiting for user approval (appr-2)' };
      }
      return { status: 'completed', summary: '已按用户拒绝结果跳过推送并完成整理' };
    },
  });
  try {
    const t = manager.start({ subject: '清理并发布', instruction: '清理构建目录并推送' });
    await new Promise(r => setTimeout(r, 30));
    assert.equal(manager.get(t.id).status, 'waiting_user');
    core.completeQuietly(core.claim().id);

    // Approve first action -> task resumes with pending_approval_json populated
    const res1 = manager.resumeFromApproval({
      id: 'appr-1',
      task_id: t.id,
      tool: 'bash',
      args: { command: 'rm -rf dist' },
      args_hash: 'hash-1',
      summary: 'Delete dist',
      snapshot: { tool: 'bash', args: { command: 'rm -rf dist' } },
    }, { decision: 'approved', note: '只删 dist' });
    assert.equal(res1.resumed, true);
    await new Promise(r => setTimeout(r, 30));
    assert.equal(manager.get(t.id).status, 'waiting_user');
    assert.ok(seen[1].followup.includes('User APPROVED'));
    assert.ok(seen[1].followup.includes('只删 dist'));
    assert.ok(seen[1].pendingApproval.includes('appr-1'));
    core.completeQuietly(core.claim().id);

    // Deny second action -> task resumes without pending_approval_json and completes
    const res2 = manager.resumeFromApproval({
      id: 'appr-2',
      task_id: t.id,
      tool: 'bash',
      args: { command: 'git push --force' },
      args_hash: 'hash-2',
      summary: 'Force push',
      snapshot: { tool: 'bash', args: { command: 'git push --force' } },
    }, { decision: 'denied', note: '不要强制推送' });
    assert.equal(res2.resumed, true);
    await new Promise(r => setTimeout(r, 30));
    assert.equal(manager.get(t.id).status, 'completed');
    assert.ok(seen[2].followup.includes('User DENIED'));
    assert.equal(seen[2].pendingApproval, '');
    const cb = core.claim();
    assert.equal(cb.payload.status, 'completed');
    core.completeQuietly(cb.id);
  } finally {
    dispose();
    core.close();
    rmSync(home, { recursive: true, force: true });
  }
});
