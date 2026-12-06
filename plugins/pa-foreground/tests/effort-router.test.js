import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { EventEmitter } from 'node:events';
import { Core } from '@personal-agent/core';
import {
  AUTO_EFFORT_ID,
  resolveForegroundAutoEffort,
  resolveBackgroundTaskEffort,
} from '../src/effort-router.js';
import { createDshForegroundRunner } from '../src/dsh-runner.js';

const DEEPSEEK_EFFORTS = [
  { id: 'off', name: 'Off' },
  { id: 'low', name: 'Low' },
  { id: 'high', name: 'High' },
  { id: 'max', name: 'Max' },
];

const FIVE_TIER_EFFORTS = [
  { id: 'off', name: 'Off' },
  { id: 'low', name: 'Low' },
  { id: 'medium', name: 'Medium' },
  { id: 'high', name: 'High' },
  { id: 'max', name: 'Max' },
];

test('resolveForegroundAutoEffort routes light chat to off, routine/system to low, complex to high', () => {
  for (const text of ['早安', '收到', '好的', '谢谢啦', '💩', 'ok', '晚上好']) {
    const r = resolveForegroundAutoEffort({
      run: { source: 'chat', payload: { content: text } },
      efforts: DEEPSEEK_EFFORTS,
    });
    assert.equal(r.effort, 'off', `expected off for "${text}", got ${r.effort} (${r.reason})`);
  }

  for (const text of ['帮我查一下明天天气', '明天早上9点提醒我开会', '现在几点了？']) {
    const r = resolveForegroundAutoEffort({
      run: { source: 'chat', payload: { content: text } },
      efforts: DEEPSEEK_EFFORTS,
    });
    assert.equal(r.effort, 'low', `expected low for "${text}", got ${r.effort} (${r.reason})`);
  }

  const sysTimer = resolveForegroundAutoEffort({
    run: { source: 'timers', payload: { type: 'timer.fired' } },
    efforts: DEEPSEEK_EFFORTS,
  });
  assert.equal(sysTimer.effort, 'low');

  const complexResearch = resolveForegroundAutoEffort({
    run: { source: 'chat', payload: { content: '帮我深度调研一下浙大猫学长最近关于MiniMax的舆情' } },
    efforts: DEEPSEEK_EFFORTS,
  });
  assert.equal(complexResearch.effort, 'high');

  const withAttachment = resolveForegroundAutoEffort({
    run: { source: 'chat', payload: { content: '看看这张图' } },
    attachmentIds: ['att-1'],
    efforts: DEEPSEEK_EFFORTS,
  });
  assert.equal(withAttachment.effort, 'high');
});

test('resolveBackgroundTaskEffort picks medium when supported and low on 4-tier models', () => {
  assert.equal(resolveBackgroundTaskEffort(FIVE_TIER_EFFORTS, {}), 'medium');
  assert.equal(resolveBackgroundTaskEffort(DEEPSEEK_EFFORTS, {}), 'low');
  assert.equal(resolveBackgroundTaskEffort(DEEPSEEK_EFFORTS, { PA_TASK_REASONING_EFFORT: 'high' }), 'high');
});

test('dsh-runner exposes Auto in modelCatalog, persists policy, and dynamically switches effort per turn', async () => {
  const home = mkdtempSync(join(tmpdir(), 'pa-auto-effort-'));
  const core = new Core({ home });
  const bus = new EventEmitter();
  const selectCalls = [];
  let currentModel = { provider: 'deepseek-official', model: 'deepseek-flash', reasoningEffort: 'high' };
  const session = { id: 'sess-auto' };

  const llm = {
    listProviders: () => [{ id: 'deepseek-official', name: 'DeepSeek' }],
    listModels: async () => [{ id: 'deepseek-flash', name: 'DeepSeek-V4.1-Flash' }],
    resolveModelInfo: async () => ({
      reasoning: { efforts: DEEPSEEK_EFFORTS, defaultEffort: 'high' },
    }),
  };
  const agents = {
    get: () => undefined,
    async create({ sessionId }) {
      const agent = {
        id: sessionId,
        session,
        ctx,
        model: {
          current: () => currentModel,
          async select(sel) {
            selectCalls.push(sel);
            currentModel = { ...sel };
          },
        },
        async followup() {
          bus.emit('session/event', session, {
            type: 'assistant/message',
            data: { message: { content: [{ type: 'text', text: '收到' }] } },
          });
        },
        async whenIdle() {},
      };
      return { agent, async dispose() {} };
    },
  };
  const ctx = {
    agents,
    llm,
    on: (evt, fn) => { bus.on(evt, fn); return () => bus.off(evt, fn); },
    get: name => (name === 'agents' ? agents : name === 'llm' ? llm : undefined),
  };

  const runner = createDshForegroundRunner(ctx, core, { quickResponseTimeoutMs: 0, autoHandoffMs: 0 });
  try {
    const catalog = await runner.modelCatalog();
    const efforts = catalog.groups[0].models[0].reasoning.efforts;
    assert.equal(efforts[0].id, AUTO_EFFORT_ID);
    assert.equal(efforts[0].name, 'Auto');

    const selected = await runner.selectModel({
      provider: 'deepseek-official',
      model: 'deepseek-flash',
      reasoningEffort: AUTO_EFFORT_ID,
    });
    assert.equal(selected.current.reasoningEffort, AUTO_EFFORT_ID);
    assert.equal((await runner.modelCatalog()).current.reasoningEffort, AUTO_EFFORT_ID);

    selectCalls.length = 0;
    core.submit({ content: '早安' });
    await runner.execute(core.claim(), new AbortController().signal);
    assert.equal(selectCalls.at(-1)?.reasoningEffort, 'off');

    core.submit({ content: '帮我查一下今天的天气' });
    await runner.execute(core.claim(), new AbortController().signal);
    assert.equal(selectCalls.at(-1)?.reasoningEffort, 'low');

    core.submit({ content: '帮我深度分析一下这个架构重构方案的利弊' });
    await runner.execute(core.claim(), new AbortController().signal);
    assert.equal(selectCalls.at(-1)?.reasoningEffort, 'high');

    // Manual override exits Auto mode
    await runner.selectModel({
      provider: 'deepseek-official',
      model: 'deepseek-flash',
      reasoningEffort: 'high',
    });
    assert.equal((await runner.modelCatalog()).current.reasoningEffort, 'high');
  } finally {
    await runner.close();
    core.close();
    rmSync(home, { recursive: true, force: true });
  }
});
