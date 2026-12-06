import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Core } from '@personal-agent/core';
import { attachApprovals } from '@personal-agent/approvals';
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

test('present tool delivers workspace file as Outbox attachment and rejects symlink / traversal', async () => {
  const home = mkdtempSync(join(tmpdir(), 'pa-present-'));
  const core = new Core({ home });
  const workspaceDir = join(core.accountDir, 'workspaces', 'default-workspace');
  mkdirSync(workspaceDir, { recursive: true, mode: 0o700 });
  writeFileSync(join(workspaceDir, 'report.md'), '# Weekly Report\nAll green.\n');
  writeFileSync(join(home, 'outside.txt'), 'secret');
  symlinkSync(join(home, 'outside.txt'), join(workspaceDir, 'link.txt'));

  assert.throws(() => core.publishWorkspaceFile(workspaceDir, '../outside.txt'), /invalid_delivery_path/);
  assert.throws(() => core.publishWorkspaceFile(workspaceDir, 'link.txt'), /delivery_symlink_rejected/);

  let step = 0;
  const model = {
    async complete() {
      step += 1;
      if (step === 1) {
        return {
          role: 'assistant',
          content: '',
          tool_calls: [{ id: 'c1', type: 'function', function: { name: 'present', arguments: JSON.stringify({ files: [{ path: 'report.md' }] }) } }],
        };
      }
      return { role: 'assistant', content: '报告已生成，请查收附件。' };
    },
  };
  const fg = new Foreground(core, model, { quickResponseTimeoutMs: 0 });
  fg.start();
  try {
    const sub = core.submit({ content: '给我生成并交付 report.md' });
    await waitFor(() => core.submission(sub.event_id).status === 'completed');
    const finalSub = core.submission(sub.event_id);
    assert.equal(finalSub.text, '报告已生成，请查收附件。');
    assert.equal(finalSub.attachments.length, 1);
    assert.equal(finalSub.attachments[0].name, 'report.md');
    assert.equal(finalSub.attachments[0].media_type, 'text/markdown');
    const { bytes } = core.attachmentBytes(finalSub.attachments[0].id);
    assert.equal(bytes.toString('utf8'), '# Weekly Report\nAll green.\n');
  } finally {
    await fg.stop();
    core.close();
    rmSync(home, { recursive: true, force: true });
  }
});

test('multimodal image attachment passes image_url block in Foreground and image ref block in DSH runner', async () => {
  const home = mkdtempSync(join(tmpdir(), 'pa-image-'));
  const core = new Core({ home });
  const pngBytes = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
  const uploaded = core.storeAttachment('shot.png', 'image/png', pngBytes);

  let seenMessages = null;
  const fg = new Foreground(core, {
    async complete(messages) {
      seenMessages = structuredClone(messages);
      return { role: 'assistant', content: '看到了图片内容。' };
    },
  }, { quickResponseTimeoutMs: 0 });
  fg.start();
  try {
    const sub = core.submit({ content: '这张图里是什么？', attachment_ids: [uploaded.id] });
    await waitFor(() => core.submission(sub.event_id).status === 'completed');
    const lastUser = seenMessages.at(-1);
    assert.ok(Array.isArray(lastUser.content));
    assert.equal(lastUser.content[0].type, 'text');
    assert.equal(lastUser.content[1].type, 'image_url');
    assert.ok(lastUser.content[1].image_url.url.startsWith('data:image/png;base64,'));
  } finally {
    await fg.stop();
    core.close();
    rmSync(home, { recursive: true, force: true });
  }

  // Verify DSH runner saves image via ctx.attachments and sends { type: 'image', attachment } block.
  const home2 = mkdtempSync(join(tmpdir(), 'pa-dsh-image-'));
  const core2 = new Core({ home: home2 });
  const uploaded2 = core2.storeAttachment('photo.png', 'image/png', pngBytes);
  const listeners = new Map();
  let followupMessage = null;
  let savedImageArg = null;
  const mockSession = { id: core2.sessionId, surface: { nodes: [] }, append() {}, eventAt() { return null; } };
  const mockAgent = {
    session: mockSession,
    ctx: {
      on(event, fn) {
        if (!listeners.has(event)) listeners.set(event, new Set());
        listeners.get(event).add(fn);
        return () => listeners.get(event).delete(fn);
      },
      tools: { register() { return () => {}; } },
    },
    async followup(msg) {
      followupMessage = msg;
      for (const fn of listeners.get('session/event') ?? []) {
        fn(mockSession, { type: 'assistant/message', data: { message: { content: [{ type: 'text', text: 'DSH 看到了图片。' }] } } });
        fn(mockSession, { type: 'turn/end', data: { reason: { kind: 'completed' } } });
      }
    },
    async whenIdle() {},
  };
  const mockCtx = {
    get(name) {
      if (name === 'attachments') {
        return {
          async saveImage(input) {
            savedImageArg = input;
            return { attachmentId: 'sha256:abc', name: input.name, mediaType: input.mediaType, width: 10, height: 10 };
          },
        };
      }
      return undefined;
    },
    agents: {
      async create({ setup }) {
        await setup(mockAgent.ctx, mockAgent);
        return { agent: mockAgent, dispose() {} };
      },
    },
  };
  const runner = createDshForegroundRunner(mockCtx, core2, { quickResponseTimeoutMs: 0 });
  const fg2 = new Foreground(core2, runner, { quickResponseTimeoutMs: 0 });
  fg2.start();
  try {
    const sub = core2.submit({ content: '帮我看图', attachment_ids: [uploaded2.id] });
    await waitFor(() => core2.submission(sub.event_id).status === 'completed');
    assert.equal(savedImageArg.name, 'photo.png');
    assert.equal(savedImageArg.mediaType, 'image/png');
    assert.equal(followupMessage.content[1].type, 'image');
    assert.equal(followupMessage.content[1].attachment.attachmentId, 'sha256:abc');
  } finally {
    await fg2.stop();
    await runner.close();
    core2.close();
    rmSync(home2, { recursive: true, force: true });
  }
});

test('dsh-runner intercepts high-risk bash, publishes natural-dialogue Outbox prompt, resolves via request_user_input, and replays once', async () => {
  const home = mkdtempSync(join(tmpdir(), 'pa-dsh-approval-'));
  const core = new Core({ home });
  const { store: approvals, dispose: disposeApprovals } = attachApprovals(core);

  const listeners = new Map();
  const registeredTools = new Map();
  const replayedCalls = [];
  let turnIndex = 0;
  let lastFollowupText = '';

  const emitPreExecute = async (exec) => {
    const fns = [...(listeners.get('tools/pre-execute') ?? [])];
    let i = 0;
    const next = async () => {
      if (i >= fns.length) return { kind: 'allow' };
      return fns[i++](exec, next);
    };
    return next();
  };

  const mockSession = { id: core.sessionId, surface: { nodes: [] }, append() {}, eventAt() { return null; } };
  const mockAgent = {
    session: mockSession,
    cancelled: false,
    cancel() { this.cancelled = true; },
    async runMaintenance(fn) { return fn(); },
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
      lastFollowupText = msg.content[0].text;
      if (turnIndex === 1) {
        // Turn 1: model attempts high-risk bash -> intercepted by tools/pre-execute -> parked!
        const decision = await emitPreExecute({ agent: mockAgent, callId: 'call-rm-1', name: 'bash', arguments: { command: 'rm -rf temp' } });
        assert.equal(decision.kind, 'deny');
        assert.equal(decision.reason, 'Suspended for approval');
        return;
      }
      if (turnIndex === 2) {
        // Turn 2: user confirms in natural language -> model calls request_user_input(resolve, approved)
        const pending = approvals.list({ status: 'pending' });
        assert.equal(pending.length, 1);
        const resolveTool = registeredTools.get('request_user_input');
        assert.ok(resolveTool);
        await resolveTool.execute({ operation: 'resolve', request_id: pending[0].id, decision: 'approved', note: '用户确认删除' });
        for (const fn of listeners.get('session/event') ?? []) {
          fn(mockSession, { type: 'assistant/message', data: { message: { content: [{ type: 'text', text: '好的，马上为你执行。' }] } } });
          fn(mockSession, { type: 'turn/end', data: { reason: { kind: 'completed' } } });
        }
        return;
      }
      if (turnIndex === 3) {
        // Turn 3: approval.decided woke continuation run; bash was already replayed and receipt is in prompt!
        assert.ok(lastFollowupText.includes('## Approved Action Result'));
        assert.ok(lastFollowupText.includes('removed temp ok'));
        for (const fn of listeners.get('session/event') ?? []) {
          fn(mockSession, { type: 'assistant/message', data: { message: { content: [{ type: 'text', text: '已执行 rm -rf temp，目录已删除。' }] } } });
          fn(mockSession, { type: 'turn/end', data: { reason: { kind: 'completed' } } });
        }
      }
    },
    async whenIdle() {},
  };

  const mockCtx = {
    get(name) {
      if (name === 'paApprovals') return approvals;
      if (name === 'tools') {
        return {
          async resolve() { return { dispose() {} }; },
          async execute({ agent, calls }) {
            for (const call of calls) {
              const args = JSON.parse(call.arguments);
              const decision = await emitPreExecute({ agent, callId: call.id, name: call.name, arguments: args });
              assert.equal(decision.kind, 'allow');
              replayedCalls.push({ name: call.name, args });
              for (const fn of listeners.get('tools/result') ?? []) {
                fn({ agent, callId: call.id, name: call.name, arguments: args }, { isError: false, content: [{ type: 'text', text: 'removed temp ok' }] });
              }
            }
          },
        };
      }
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
    const sub1 = core.submit({ content: '帮我用 rm -rf temp 删掉临时目录' });
    await waitFor(() => core.submission(sub1.event_id).status === 'completed');
    const promptMsg = core.submission(sub1.event_id).text;
    assert.ok(promptMsg.includes('递归或强制删除文件'));
    assert.ok(promptMsg.includes('rm -rf temp'));
    assert.equal(approvals.list({ status: 'pending' }).length, 1);

    const sub2 = core.submit({ content: '确认，删吧' });
    await waitFor(() => core.history().some(m => m.role === 'assistant' && m.content.includes('目录已删除')));
    assert.equal(replayedCalls.length, 1);
    assert.equal(replayedCalls[0].name, 'bash');
    assert.deepEqual(replayedCalls[0].args, { command: 'rm -rf temp' });
    assert.equal(approvals.list({ status: 'consumed' }).length, 1);
    assert.equal(core.submission(sub2.event_id).status, 'completed');
  } finally {
    await fg.stop();
    await runner.close();
    disposeApprovals();
    core.close();
    rmSync(home, { recursive: true, force: true });
  }
});
