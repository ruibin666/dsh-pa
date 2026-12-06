import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Core } from '@personal-agent/core';
import { attachProactive } from '@personal-agent/proactive';
import { Foreground } from '../src/foreground.js';
import { createDshForegroundRunner } from '../src/dsh-runner.js';

const waitFor = async (fn, ms = 2000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const val = fn();
    if (val) return val;
    await new Promise(r => setTimeout(r, 15));
  }
  throw new Error('timeout');
};

test('dsh-runner handles proactive.check with continue_followup (silent) and finish_followup (notify)', async () => {
  const home = mkdtempSync(join(tmpdir(), 'pa-proactive-fg-'));
  const core = new Core({ home });
  const { store: proactive, dispose: disposeProactive } = attachProactive(core, undefined, { pollMs: 0 });
  proactive.dispatchRules({ quiet_hours: '', max_daily_proactive: 5 });

  const item = proactive.trackItem({
    title: '跟进部署状态',
    context: '检查是否完成',
    next_check_at: '2026-12-04T02:00:00Z',
  });

  const listeners = new Map();
  const registeredTools = new Map();
  let turnIndex = 0;

  const mockSession = { id: core.sessionId, surface: { nodes: [] }, append() {}, eventAt() { return null; } };
  const mockAgent = {
    session: mockSession,
    ctx: {
      on(event, fn) {
        if (!listeners.has(event)) listeners.set(event, new Set());
        listeners.get(event).add(fn);
        return () => listeners.get(event).delete(fn);
      },
      tools: {
        register(def) {
          registeredTools.set(def.name, def);
          return () => registeredTools.delete(def.name);
        },
      },
    },
    async followup(msg) {
      turnIndex += 1;
      const text = msg.content[0].text;
      assert.ok(text.includes('## Proactive Check Guidance'));
      if (turnIndex === 1) {
        await registeredTools.get('continue_followup').execute({
          delivery: 'silent',
          reason: '仍在构建中，5分钟后再看',
          after_seconds: 300,
        });
      } else if (turnIndex === 2) {
        await registeredTools.get('finish_followup').execute({
          delivery: 'notify',
          text: '部署已全部完成！',
        });
      }
      for (const fn of listeners.get('session/event') ?? []) {
        fn(mockSession, { type: 'turn/end', data: { reason: { kind: 'completed' } } });
      }
    },
    async whenIdle() {},
  };

  const mockCtx = {
    get(name) {
      if (name === 'paProactive') return proactive;
      return undefined;
    },
    agents: {
      async create({ setup }) {
        await setup(mockAgent.ctx, mockAgent);
        return { agent: mockAgent, dispose() {} };
      },
    },
  };

  const runner = createDshForegroundRunner(mockCtx, core, { quickResponseTimeoutMs: 0 });
  const fg = new Foreground(core, runner, { quickResponseTimeoutMs: 0 });
  fg.start();
  try {
    // First scan triggers proactive.check -> continue_followup(silent)
    const s1 = proactive.scan(new Date('2026-12-04T02:01:00Z'));
    assert.equal(s1.enqueued, 1);
    await waitFor(() => turnIndex === 1 && core.events().some(e => e.type === 'run.completed_quietly'));
    assert.equal(core.history().length, 0);
    assert.ok(proactive.getItem(item.id).next_check_at);

    // Second scan after scheduled check time -> finish_followup(notify)
    const dueTime = new Date(Date.parse(proactive.getItem(item.id).next_check_at) + 1000);
    const s2 = proactive.scan(dueTime);
    assert.equal(s2.enqueued, 1);
    await waitFor(() => core.history().some(m => m.role === 'assistant' && m.content === '部署已全部完成！'));
    const updated = proactive.getItem(item.id);
    assert.equal(updated.status, 'resolved');
    assert.equal(updated.next_check_at, null);
    assert.equal(updated.last_reported_summary, '部署已全部完成！');
  } finally {
    await fg.stop();
    await runner.close();
    disposeProactive();
    core.close();
    rmSync(home, { recursive: true, force: true });
  }
});
