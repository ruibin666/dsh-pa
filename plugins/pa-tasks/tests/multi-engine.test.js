import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { EventEmitter } from 'node:events';
import { Core } from '@personal-agent/core';
import { startGateway } from '@personal-agent/gateway';
import { attachTasks } from '../src/store.js';
import { DesktopTaskExecutor } from '../../pa-host-bridge/src/desktop-task-executor.js';

function waitFor(predicate, { timeoutMs = 4000, intervalMs = 20 } = {}) {
  const deadline = Date.now() + timeoutMs;
  return new Promise((resolve, reject) => {
    const tick = () => {
      try {
        const value = predicate();
        if (value) return resolve(value);
      } catch (err) {
        return reject(err);
      }
      if (Date.now() > deadline) return reject(new Error('waitFor_timeout'));
      setTimeout(tick, intervalMs);
    };
    tick();
  });
}

test('pa-tasks multi-engine registry validates engines and supports plugging in custom drivers', async () => {
  const home = mkdtempSync(join(tmpdir(), 'pa-tasks-engines-'));
  const core = new Core({ home, accountId: 'acc', botId: 'bot' });
  const { manager, dispose } = attachTasks(core, null, {});
  try {
    const engines = manager.listEngines();
    assert.equal(engines.find(e => e.id === 'dsh')?.available, true);
    assert.equal(engines.find(e => e.id === 'codex')?.available, false);
    assert.equal(engines.find(e => e.id === 'claude')?.available, false);
    assert.equal(engines.find(e => e.id === 'antigravity')?.available, false);

    assert.throws(() => manager.start({ subject: 'Test', instruction: 'Do it', engine: 'codex' }), /task_engine_not_available:codex/);
    assert.throws(() => manager.start({ subject: 'Test', instruction: 'Do it', engine: 'unknown_ai' }), /invalid_task_engine/);

    manager.registerDriver({
      id: 'codex',
      label: 'Codex',
      async run(task, { updateMeta }) {
        updateMeta({ external_session_id: 'codex-thread-42', execution_mode: 'cli_exec' });
        return { status: 'completed', summary: `codex finished: ${task.subject}` };
      },
    });
    assert.equal(manager.listEngines().find(e => e.id === 'codex')?.available, true);

    const started = manager.start({ subject: 'Fix CSS', instruction: 'Refactor grid', engine: 'codex' });
    assert.equal(started.engine, 'codex');

    const settled = await waitFor(() => {
      const t = manager.get(started.id);
      return t.status === 'completed' ? t : null;
    });
    assert.equal(settled.external_session_id, 'codex-thread-42');
    assert.equal(settled.execution_mode, 'cli_exec');
    assert.match(settled.progress_text, /codex finished: Fix CSS/);
  } finally {
    dispose();
    core.close();
    rmSync(home, { recursive: true, force: true });
  }
});

test('dsh driver dispatches standard Session into Desktop {BotName} workspace and falls back locally when Desktop disconnects', async () => {
  const home = mkdtempSync(join(tmpdir(), 'pa-tasks-desktop-'));
  const core = new Core({ home, accountId: 'acc', botId: 'bot-dot' });
  core.updateDesktopProfile({ botName: 'DS Dot' });

  // Mock local kernel DSH agent for offline fallback verification
  const localBus = new EventEmitter();
  let localCalls = 0;
  const localCtx = {
    on: (evt, fn) => { localBus.on(evt, fn); return () => localBus.off(evt, fn); },
    get(name) {
      if (name === 'agents') {
        return {
          async create({ sessionId }) {
            localCalls += 1;
            const session = { id: sessionId };
            const agent = {
              id: sessionId,
              session,
              ctx: localCtx,
              async followup() {
                localBus.emit('session/event', session, {
                  type: 'assistant/message',
                  data: { message: { content: [{ type: 'text', text: 'local fallback ok' }] } },
                });
              },
              async whenIdle() {},
            };
            return { agent, async dispose() {} };
          },
        };
      }
      return undefined;
    },
  };

  const gateway = await startGateway(core, { port: 0 });
  const { manager, dispose } = attachTasks(core, gateway, { ctx: localCtx });

  // Mock Desktop Host services (workspaceRegistry, sessionController, agents, sessionTitle)
  const desktopBus = new EventEmitter();
  const workspacesByPath = new Map();
  const desktopAgents = new Map();
  const renamedSessions = new Map();
  let wsSeq = 0;

  const workspaceRegistry = {
    async create(path, title) {
      const canonical = realpathSync(path);
      if (workspacesByPath.has(canonical)) return workspacesByPath.get(canonical);
      const ws = {
        id: `ws-${++wsSeq}`,
        path: canonical,
        title: title || 'default',
        sessionIds: [],
        async setTitle(nextTitle) { this.title = nextTitle; },
        async attachSession(sessionId) {
          if (!this.sessionIds.includes(sessionId)) this.sessionIds.unshift(sessionId);
        },
      };
      workspacesByPath.set(canonical, ws);
      return ws;
    },
    async resolveByPath(path) {
      return workspacesByPath.get(realpathSync(path));
    },
  };

  const desktopCtx = {
    on: (evt, fn) => { desktopBus.on(evt, fn); return () => desktopBus.off(evt, fn); },
    get(name) {
      if (name === 'workspaceRegistry') return workspaceRegistry;
      if (name === 'sessionTitle') {
        return {
          get: session => renamedSessions.get(session.id),
          rename: (session, title) => { renamedSessions.set(session.id, title); },
        };
      }
      if (name === 'agents') {
        return {
          get: id => desktopAgents.get(id),
        };
      }
      if (name === 'sessionController') {
        return {
          async create({ sessionId, workspaceId }) {
            const session = { id: sessionId };
            const agent = {
              id: sessionId,
              session,
              ctx: desktopCtx,
              async followup(msg) {
                const text = msg.content?.[0]?.text ?? '';
                desktopBus.emit('session/event', session, {
                  type: 'assistant/message',
                  data: { message: { content: [{ type: 'text', text: `Desktop native done for: ${text.slice(0, 40)}` }] } },
                });
              },
              async whenIdle() {},
            };
            desktopAgents.set(sessionId, agent);
            for (const ws of workspacesByPath.values()) {
              if (ws.id === workspaceId) await ws.attachSession(sessionId);
            }
            return { sessionId };
          },
        };
      }
      return undefined;
    },
  };

  const fakeBridge = {
    async ensureClient() {
      return { url: gateway.discovery.url, token: gateway.discovery.token };
    },
  };
  const executor = new DesktopTaskExecutor(desktopCtx, fakeBridge, { reconnectDelayMs: 50 });

  try {
    executor.start();
    await waitFor(() => manager.executorHub.hasExecutor('dsh'));

    const enginesRes = await fetch(`${gateway.discovery.url}/api/v1/tasks/engines`, {
      headers: { authorization: `Bearer ${gateway.discovery.token}` },
    });
    assert.equal(enginesRes.status, 200);
    const enginesJson = await enginesRes.json();
    const dshInfo = enginesJson.items.find(i => i.id === 'dsh');
    assert.equal(dshInfo.native_connected, true);
    assert.equal(dshInfo.mode, 'desktop_native');

    const task1 = manager.start({ subject: '巡检日志', instruction: '检查最近错误' });
    const done1 = await waitFor(() => {
      const t = manager.get(task1.id);
      return t.status === 'completed' ? t : null;
    });

    assert.equal(done1.engine, 'dsh');
    assert.equal(done1.execution_mode, 'desktop_native');
    assert.equal(done1.workspace_title, 'DS Dot');
    assert.equal(done1.workspace_id, 'ws-1');
    assert.equal(done1.external_session_id, task1.session_id);
    assert.match(done1.progress_text, /Desktop native done/);
    assert.equal(renamedSessions.get(task1.session_id), '巡检日志');

    const canonicalWsPath = realpathSync(join(core.botDir, 'workspace'));
    const ws = workspacesByPath.get(canonicalWsPath);
    assert.ok(ws, 'Bot workspace should be registered in Desktop workspaceRegistry');
    assert.equal(ws.title, 'DS Dot');
    assert.deepEqual(ws.sessionIds, [task1.session_id]);
    assert.equal(localCalls, 0, 'Local kernel agent should not run when Desktop executor is online');

    // Sync workspace title when Bot is renamed
    core.updateDesktopProfile({ botName: 'Dot Pro' });
    manager.syncWorkspaceTitle();
    await waitFor(() => ws.title === 'Dot Pro');
    assert.equal(ws.title, 'Dot Pro');

    // Disconnect Desktop executor and verify graceful local fallback
    executor.close();
    await waitFor(() => !manager.executorHub.hasExecutor('dsh'));

    const task2 = manager.start({ subject: '离线任务', instruction: '深夜巡检' });
    const done2 = await waitFor(() => {
      const t = manager.get(task2.id);
      return t.status === 'completed' ? t : null;
    });
    assert.equal(done2.execution_mode, 'local_fallback');
    assert.equal(done2.progress_text, 'local fallback ok');
    assert.equal(localCalls, 1);
  } finally {
    executor.close();
    dispose();
    await gateway.close();
    core.close();
    rmSync(home, { recursive: true, force: true });
  }
});
