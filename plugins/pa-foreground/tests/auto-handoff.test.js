import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { EventEmitter } from 'node:events';
import { Core } from '@personal-agent/core';
import { createDshForegroundRunner, DEFAULT_AUTO_HANDOFF_MS, resolveAutoHandoffMs, resolveAutoHandoffMaxSteps } from '../src/dsh-runner.js';

test('auto-handoff defaults to 30s timeout and disabled step limit with config/env overrides', () => {
  assert.equal(DEFAULT_AUTO_HANDOFF_MS, 30_000);
  assert.equal(resolveAutoHandoffMs(undefined, {}), 30_000);
  assert.equal(resolveAutoHandoffMs(0, {}), 0);
  assert.equal(resolveAutoHandoffMs(undefined, { PA_FOREGROUND_AUTO_HANDOFF_MS: '45000' }), 45_000);

  assert.equal(resolveAutoHandoffMaxSteps(undefined, {}), 0);
  assert.equal(resolveAutoHandoffMaxSteps(4, {}), 4);
  assert.equal(resolveAutoHandoffMaxSteps(undefined, { PA_FOREGROUND_AUTO_HANDOFF_MAX_STEPS: '5' }), 5);
});

function createMockHarness({ onFollowup }) {
  const bus = new EventEmitter();
  let cancelledReasons = [];
  let idleResolve = null;
  const session = { id: 'sess-fg' };
  const agents = {
    get() { return undefined; },
    async create({ sessionId }) {
      const agent = {
        id: sessionId,
        session,
        ctx,
        cancel(reason) {
          cancelledReasons.push(reason);
          idleResolve?.();
        },
        async followup() {
          await onFollowup({ bus, agent, session, resolveIdle: () => idleResolve?.() });
        },
        whenIdle() {
          return new Promise(resolve => {
            idleResolve = resolve;
          });
        },
      };
      return { agent, async dispose() {} };
    },
  };
  const ctx = {
    agents,
    on(event, fn) {
      bus.on(event, fn);
      return () => bus.off(event, fn);
    },
    get(name) {
      if (name === 'agents') return agents;
      return undefined;
    },
  };
  return { ctx, bus, cancelledReasons };
}

test('foreground auto-hands off slow chat run after autoHandoffMs with completed tool context', async () => {
  const home = mkdtempSync(join(tmpdir(), 'pa-handoff-time-'));
  const core = new Core({ home });
  core.updateDesktopProfile({ botName: 'DS Dot' });
  const startedTasks = [];
  const fakeTasks = {
    start(spec) {
      const task = { id: 'task-auto-1', engine: spec.engine || 'dsh', workspace_title: 'DS Dot', ...spec };
      startedTasks.push(task);
      return task;
    },
  };

  const { ctx, cancelledReasons } = createMockHarness({
    async onFollowup({ bus, agent, session }) {
      // Simulate 1 completed tool call + reasoning before slow second step hits auto-handoff
      bus.emit('tools/execute', { agent, callId: 'c1', name: 'web_search', arguments: { queries: ['浙大猫学长'] } }, () => {});
      bus.emit('tools/result', { agent, callId: 'c1', name: 'web_search' }, {
        isError: false,
        content: [{ type: 'text', text: 'Found 3 posts discussing Sound Skill pricing.' }],
      });
      bus.emit('session/event', session, {
        type: 'assistant/message',
        data: { message: { content: [{ type: 'reasoning', text: 'Need to check foreign video plagiarism claim next.' }] } },
      });
      // Stay busy until auto-handoff timer cancels the turn
    },
  });

  const runner = createDshForegroundRunner(ctx, core, {
    tasks: fakeTasks,
    autoHandoffMs: 80,
    quickResponseTimeoutMs: 0,
  });

  try {
    core.submit({ content: '帮我调研一下浙大猫学长最近关于MiniMax M4和声音SKILL的舆情' });
    const run = core.claim();
    await runner.execute(run, new AbortController().signal);

    assert.equal(startedTasks.length, 1);
    assert.equal(startedTasks[0].engine, 'dsh');
    assert.match(startedTasks[0].instruction, /浙大猫学长/);
    assert.match(startedTasks[0].instruction, /web_search/);
    assert.match(startedTasks[0].instruction, /Sound Skill pricing/);
    assert.match(startedTasks[0].instruction, /foreign video plagiarism/);
    assert.ok(cancelledReasons.length >= 1);

    const history = core.history();
    const reply = history.find(m => m.role === 'assistant');
    assert.ok(reply, 'Foreground should publish a handoff confirmation reply');
    assert.match(reply.content, /后台任务/);
    assert.match(reply.content, /DS Dot/);
  } finally {
    await runner.close();
    core.close();
    rmSync(home, { recursive: true, force: true });
  }
});

test('reserved autoHandoffMaxSteps triggers auto-handoff when explicitly configured', async () => {
  const home = mkdtempSync(join(tmpdir(), 'pa-handoff-steps-'));
  const core = new Core({ home });
  const startedTasks = [];
  const fakeTasks = {
    start(spec) {
      const task = { id: 'task-auto-2', engine: spec.engine || 'dsh', workspace_title: 'Dot', ...spec };
      startedTasks.push(task);
      return task;
    },
  };

  const { ctx } = createMockHarness({
    async onFollowup({ bus, agent }) {
      setTimeout(() => {
        bus.emit('tools/result', { agent, callId: 'c1', name: 'web_search' }, { isError: false, content: [{ type: 'text', text: 'step 1 result' }] });
        bus.emit('tools/result', { agent, callId: 'c2', name: 'web_search' }, { isError: false, content: [{ type: 'text', text: 'step 2 result' }] });
      }, 15);
    },
  });

  const runner = createDshForegroundRunner(ctx, core, {
    tasks: fakeTasks,
    autoHandoffMs: 0,
    autoHandoffMaxSteps: 2,
    quickResponseTimeoutMs: 0,
  });

  try {
    core.submit({ content: '深度调研一个复杂问题' });
    const run = core.claim();
    await runner.execute(run, new AbortController().signal);

    assert.equal(startedTasks.length, 1);
    assert.match(startedTasks[0].instruction, /step 1 result/);
    assert.match(startedTasks[0].instruction, /step 2 result/);
  } finally {
    await runner.close();
    core.close();
    rmSync(home, { recursive: true, force: true });
  }
});

test('auto-handoff does not duplicate task if foreground already called start_background_task', async () => {
  const home = mkdtempSync(join(tmpdir(), 'pa-handoff-nodup-'));
  const core = new Core({ home });
  const startedTasks = [];
  const fakeTasks = {
    start(spec) {
      startedTasks.push(spec);
      return { id: 'task-dup', ...spec };
    },
  };

  const { ctx } = createMockHarness({
    async onFollowup({ bus, agent, session, resolveIdle }) {
      bus.emit('tools/result', { agent, callId: 'c1', name: 'start_background_task' }, {
        isError: false,
        content: [{ type: 'text', text: '{"id":"existing"}' }],
      });
      setTimeout(() => {
        bus.emit('session/event', session, {
          type: 'assistant/message',
          data: { message: { content: [{ type: 'text', text: '已经交给后台任务跑了。' }] } },
        });
        resolveIdle();
      }, 120);
    },
  });

  const runner = createDshForegroundRunner(ctx, core, {
    tasks: fakeTasks,
    autoHandoffMs: 50,
    quickResponseTimeoutMs: 0,
  });

  try {
    core.submit({ content: '起个后台任务查一下' });
    const run = core.claim();
    await runner.execute(run, new AbortController().signal);

    assert.equal(startedTasks.length, 0, 'Should not auto-start a second background task');
    const reply = core.history().find(m => m.role === 'assistant');
    assert.equal(reply?.content, '已经交给后台任务跑了。');
  } finally {
    await runner.close();
    core.close();
    rmSync(home, { recursive: true, force: true });
  }
});
