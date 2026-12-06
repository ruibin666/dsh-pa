import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Core, apply as applyCore } from '../src/plugin.js';

function createMockCtx() {
  let provided = null;
  const cleanups = [];
  return {
    provide(_name, value) { provided = value; },
    effect(fn) { cleanups.push(fn()); },
    get core() { return provided; },
    dispose() { for (const fn of cleanups) fn?.(); },
  };
}

test('work_observations persist across restart, inject into next turn context, and skip idle chat bloat', () => {
  const home = mkdtempSync(join(tmpdir(), 'pa-work-rec-'));
  const ctx1 = createMockCtx();
  applyCore(ctx1, { home });
  const core1 = ctx1.core;
  try {
    // Pure chat with no tool calls: work-continuity returns empty string
    const workCtxFn = core1.contexts.get('work-continuity');
    assert.equal(workCtxFn(), '');

    core1.submit({ content: '查一下 demo-report.md', client_message_id: 'w1' });
    const r1 = core1.claim();
    assert.equal(core1.recordWorkObservation(r1.id, { callId: 'c-send', tool: 'send_message', excerpt: 'ignored' }), false);
    assert.equal(core1.recordWorkObservation(r1.id, {
      callId: 'c1',
      tool: 'read',
      argsSummary: '{"path":"demo-report.md"}',
      excerpt: 'Line 1: Revenue up 20%. Line 2: Retention steady.',
      isError: false,
    }), true);
    core1.publish(r1.id, '看过了，结论已整理。');
  } finally {
    ctx1.dispose();
  }

  // Reopen after restart and verify continuity persists
  const ctx2 = createMockCtx();
  applyCore(ctx2, { home });
  const core2 = ctx2.core;
  try {
    core2.submit({ content: '接着刚才的第 2 条详细说说', client_message_id: 'w2' });
    const r2 = core2.claim();
    const recent = core2.recentWorkObservations({ excludeRunId: r2.id });
    assert.equal(recent.length, 1);
    assert.equal(recent[0].steps[0].tool, 'read');
    assert.ok(recent[0].steps[0].excerpt.includes('Retention steady'));

    const fullObs = core2.readWorkObservation(recent[0].steps[0].seq, 0);
    assert.ok(fullObs.text.includes('Revenue up 20%'));

    const summary = core2.contexts.get('work-continuity')({ run: r2 });
    assert.ok(summary.includes('## Recent Work & Tool Receipts'));
    assert.ok(summary.includes('查一下 demo-report.md'));
    assert.ok(summary.includes('read'));
    assert.ok(summary.includes('Retention steady'));
  } finally {
    ctx2.dispose();
    rmSync(home, { recursive: true, force: true });
  }
});

test('completedHistory enforces excludeRunId and maxInboxSeq boundary so future pending messages never leak', () => {
  const home = mkdtempSync(join(tmpdir(), 'pa-hist-bound-'));
  const core = new Core({ home });
  try {
    core.submit({ content: '第一轮', client_message_id: 'h1' });
    const r1 = core.claim();
    core.publish(r1.id, '第一轮回复');

    core.submit({ content: '第二轮', client_message_id: 'h2' });
    const r2 = core.claim();
    // While r2 is running, user submits a third message
    core.submit({ content: '第三轮排队中', client_message_id: 'h3' });

    const bounded = core.completedHistory({ excludeRunId: r2.id, maxInboxSeq: r2.max_inbox_seq });
    assert.deepEqual(bounded.map(m => m.content), ['第一轮', '第一轮回复']);
  } finally {
    core.close();
    rmSync(home, { recursive: true, force: true });
  }
});

test('get_self_profile and update_self_profile persist bot identity and reflect in desktop-profile context', () => {
  const home = mkdtempSync(join(tmpdir(), 'pa-self-prof-'));
  const ctx = createMockCtx();
  applyCore(ctx, { home });
  const core = ctx.core;
  try {
    const getTool = core.tools.get('get_self_profile');
    const updateTool = core.tools.get('update_self_profile');
    assert.ok(getTool && updateTool);

    assert.equal(getTool.execute().name, 'Dot');
    const res = updateTool.execute({ name: '小点', description: '专注日程与记忆管理的个人助理' });
    assert.deepEqual(res, { name: '小点', description: '专注日程与记忆管理的个人助理' });
    assert.equal(core.desktopProfile().botName, '小点');

    const profileCtx = core.contexts.get('desktop-profile')();
    assert.ok(profileCtx.includes('Assistant name: 小点'));
    assert.ok(profileCtx.includes('Role description: 专注日程与记忆管理的个人助理'));

    assert.throws(() => updateTool.execute({}), /invalid_profile/);
    assert.throws(() => updateTool.execute({ name: '   ' }), /invalid_profile/);
  } finally {
    ctx.dispose();
    rmSync(home, { recursive: true, force: true });
  }
});
