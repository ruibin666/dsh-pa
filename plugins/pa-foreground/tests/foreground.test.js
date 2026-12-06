import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Core } from '@personal-agent/core';
import { Foreground, publicHistory } from '../src/foreground.js';
import { DEFAULT_QUICK_RESPONSE_TIMEOUT_MS, resolveQuickResponseTimeoutMs } from '../src/quick-response.js';
import { modelFromEnvironment } from '../src/model.js';

test('direct final text and send_message publish via Outbox while reasoning and tool drafts stay private', async () => {
  const home = mkdtempSync(join(tmpdir(), 'pa-front-')); const core = new Core({ home });
  try {
    let calls = 0;
    const model = { async complete(messages) {
      if (++calls === 1) return { role: 'assistant', content: 'DIRECT PUBLIC REPLY', reasoning_content: 'PRIVATE REASONING' };
      const current = JSON.parse(messages.at(-1).content);
      assert.equal(current.current_events[0].text, 'second');
      return { role: 'assistant', content: 'PRIVATE DRAFT', tool_calls: [{ id: 't1', type: 'function', function: { name: 'send_message', arguments: JSON.stringify({ text: 'TOOL PUBLIC ANSWER' }) } }] };
    } };
    const front = new Foreground(core, model);
    core.submit({ content: 'hello', client_message_id: 'one' }); await front.drain();
    assert.deepEqual(core.history().map(m => m.content), ['hello', 'DIRECT PUBLIC REPLY']);
    assert.equal(core.submission('one').status, 'completed');
    core.submit({ content: 'second', client_message_id: 'two' }); await front.drain();
    assert.deepEqual(core.history().map(m => m.content), ['hello', 'DIRECT PUBLIC REPLY', 'second', 'TOOL PUBLIC ANSWER']);
    const priv = readFileSync(join(core.sessionDir, core.sessionId + '.private.jsonl'), 'utf8');
    const pub = readFileSync(join(core.sessionDir, core.sessionId + '.jsonl'), 'utf8');
    assert.ok(priv.includes('PRIVATE REASONING') && priv.includes('PRIVATE DRAFT'));
    assert.ok(!pub.includes('PRIVATE'));
  } finally { core.close(); rmSync(home, { recursive: true, force: true }); }
});

test('8K history bound preserves complete newest turns', () => {
  const history = Array.from({ length: 100 }, (_, i) => [{ role: 'user', content: '问题'.repeat(40) }, { role: 'assistant', content: String(i).repeat(150) }]).flat();
  const selected = publicHistory(history);
  assert.ok(selected.reduce((n, m) => n + Buffer.byteLength(m.content) + 16, 0) <= 8192);
  assert.equal(selected.length % 2, 0); assert.deepEqual(selected.at(-1), history.at(-1));
});

test('credential adapter reads managed references without modifying file', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'pa-creds-')); const file = join(dir, 'credentials.yaml');
  try {
    const text = 'version: 1\nrefs:\n  DEEPSEEK_API_KEY: synthetic-test-key\n'; writeFileSync(file, text);
    const model = await modelFromEnvironment({ PA_CREDENTIALS_FILE: file });
    assert.equal(model.name, 'deepseek-flash'); assert.equal(readFileSync(file, 'utf8'), text);
    await assert.rejects(modelFromEnvironment({ PA_CREDENTIALS_FILE: join(dir, 'missing') }), /credential_missing/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

const toolReply = (name, args = {}) => ({ role: 'assistant', content: '', tool_calls: [{ id: 'terminal', type: 'function', function: { name, arguments: JSON.stringify(args) } }] });

test('quiet completion separates turns in model context with [silent] and current_events while staying silent publicly', async () => {
  const home = mkdtempSync(join(tmpdir(), 'pa-quiet-front-')); const core = new Core({ home });
  try {
    let calls = 0;
    const front = new Foreground(core, { async complete(messages, tools) {
      assert.ok(tools.some(t => t.function.name === 'finish_quietly'));
      assert.ok(messages[0].content.includes('finish_quietly'));
      if (++calls === 1) return { role: 'assistant', content: '' };
      if (calls === 2) {
        assert.ok(messages.at(-1).content.startsWith('[System reminder]'));
        assert.ok(messages.at(-1).content.includes('finish_quietly'));
        return toolReply('finish_quietly', { reason: 'PRIVATE QUIET REASON' });
      }
      // Prior quiet turn must be closed with `[silent]` so consecutive user turns never merge,
      // and the new turn arrives inside `current_events`.
      const tail = messages.slice(1);
      assert.equal(tail.length, 3);
      assert.equal(tail[0].role, 'user');
      assert.equal(JSON.parse(tail[0].content).text, 'Stay silent');
      assert.deepEqual(tail[1], { role: 'assistant', content: '[silent]' });
      assert.equal(tail[2].role, 'user');
      assert.equal(JSON.parse(tail[2].content).current_events[0].text, 'Now answer');
      return { role: 'assistant', content: 'Hello again' };
    } });
    core.submit({ content: 'Stay silent', client_message_id: 'quiet' }); await front.drain();
    assert.equal(core.submission('quiet').status, 'completed');
    assert.equal(Object.hasOwn(core.submission('quiet'), 'text'), false);
    assert.deepEqual(core.history().map(m => m.role), ['user']);
    assert.equal(core.db.prepare('SELECT count(*) AS count FROM outbox').get().count, 0);
    const journal = readFileSync(join(core.sessionDir, core.sessionId + '.private.jsonl'), 'utf8').trim().split('\n').map(JSON.parse);
    assert.deepEqual(journal.find(e => e.kind === 'quiet').data, { reason: 'PRIVATE QUIET REASON' });
    assert.ok(!JSON.stringify(core.events()).includes('PRIVATE'));
    assert.ok(!readFileSync(join(core.sessionDir, core.sessionId + '.jsonl'), 'utf8').includes('PRIVATE'));
    assert.ok(!readFileSync(join(core.sessionDir, core.sessionId + '.jsonl'), 'utf8').includes('[silent]'));
    core.submit({ content: 'Now answer', client_message_id: 'reply' }); await front.drain();
    assert.equal(core.submission('reply').text, 'Hello again');
    assert.equal(calls, 3);
  } finally { core.close(); rmSync(home, { recursive: true, force: true }); }
});

test('terminal tools reject mixed batches before invoking any side effects; quiet arguments are validated', async () => {
  const home = mkdtempSync(join(tmpdir(), 'pa-quiet-batches-')); const core = new Core({ home });
  try {
    let executed = 0;
    core.registerTool({ name: 'other', execute() { executed++; } });
    const batches = [
      [toolReply('send_message', { text: 'no' }).tool_calls[0], toolReply('other').tool_calls[0]],
      [toolReply('other').tool_calls[0], toolReply('finish_quietly').tool_calls[0]],
      [toolReply('send_message', { text: 'no' }).tool_calls[0], toolReply('finish_quietly').tool_calls[0]],
    ];
    for (const [i, batch] of batches.entries()) {
      core.submit({ content: 'test', client_message_id: 'batch-' + i }); const run = core.claim();
      const front = new Foreground(core, { complete: async () => ({ role: 'assistant', tool_calls: batch }) });
      await assert.rejects(front.execute(run, new AbortController().signal), /mixed_publication_batch/);
      core.fail(run.id, 'mixed_publication_batch');
    }
    for (const [i, args] of [null, [], { reason: 123 }, { unexpected: 'value' }].entries()) {
      core.submit({ content: 'test', client_message_id: 'args-' + i }); const run = core.claim();
      const front = new Foreground(core, { complete: async () => toolReply('finish_quietly', args) });
      await assert.rejects(front.execute(run, new AbortController().signal), /invalid_finish_quietly/);
      core.fail(run.id, 'invalid_finish_quietly');
    }
    assert.equal(executed, 0);
    assert.equal(core.history().filter(m => m.role === 'assistant').length, 0);
    assert.equal(core.events().filter(e => e.type === 'run.completed_quietly').length, 0);
  } finally { core.close(); rmSync(home, { recursive: true, force: true }); }
});

test('sendAndWait returns on quiet SSE completion without text and supports idempotent retry', { timeout: 10000 }, async () => {
  const { startGateway } = await import('../../pa-gateway/src/server.js');
  const { PAClient } = await import('../../pa-client/src/index.js');
  const home = mkdtempSync(join(tmpdir(), 'pa-quiet-client-')); const core = new Core({ home });
  let release; const ready = new Promise(resolve => { release = resolve; });
  const front = new Foreground(core, { async complete() { await ready; return toolReply('finish_quietly'); } });
  let gateway;
  try {
    gateway = await startGateway(core); front.start();
    const client = new PAClient(gateway.discovery);
    const events = client.events.bind(client); let streamed = false;
    client.events = async function* (options) {
      streamed = true; release();
      yield* events(options);
    };
    const result = await client.sendAndWait('No reply', { id: 'quiet-sdk', timeoutMs: 3000 });
    assert.equal(streamed, true); assert.equal(result.status, 'completed');
    assert.equal(Object.hasOwn(result, 'text'), false);
    assert.equal(core.events().filter(e => e.type === 'run.completed_quietly').length, 1);
    assert.deepEqual(await client.sendAndWait('No reply', { id: 'quiet-sdk', timeoutMs: 3000 }), result);
    assert.deepEqual((await client.history()).items.map(m => m.role), ['user']);
  } finally { release(); await front.stop(); if (gateway) await gateway.close(); core.close(); rmSync(home, { recursive: true, force: true }); }
});

test('configurable quick holding reply publishes through unified Outbox when main run exceeds timeout', { timeout: 10000 }, async () => {
  assert.equal(DEFAULT_QUICK_RESPONSE_TIMEOUT_MS, 8000);
  assert.equal(resolveQuickResponseTimeoutMs(undefined, {}, undefined), 8000);
  assert.equal(resolveQuickResponseTimeoutMs(undefined, { PA_QUICK_RESPONSE_TIMEOUT_MS: '5000' }, 3000), 5000);
  assert.equal(resolveQuickResponseTimeoutMs(undefined, {}, 3000), 3000);
  assert.equal(resolveQuickResponseTimeoutMs(0, { PA_QUICK_RESPONSE_TIMEOUT_MS: '5000' }, 3000), 0);

  const { startGateway } = await import('../../pa-gateway/src/server.js');
  const { PAClient } = await import('../../pa-client/src/index.js');
  const home = mkdtempSync(join(tmpdir(), 'pa-quick-hold-')); const core = new Core({ home });
  let releaseMain, holdingPublished;
  const mainGate = new Promise(resolve => { releaseMain = resolve; });
  const holdingReady = new Promise(resolve => { holdingPublished = resolve; });
  let quickCalls = 0, mainStep = 0;
  core.registerTool({
    name: 'slow_lookup',
    description: 'Slow lookup',
    parameters: { type: 'object', properties: {} },
    async execute() { await mainGate; return { ok: true }; },
  });
  const mainModel = {
    async complete(messages) {
      if (++mainStep === 1) {
        return { role: 'assistant', content: '', tool_calls: [{ id: 'c1', type: 'function', function: { name: 'slow_lookup', arguments: '{}' } }] };
      }
      assert.ok(messages.some(m => typeof m.content === 'string' && m.content.includes('Holding reply already sent; do not repeat it: 我正在帮你查，稍等几秒。')));
      return { role: 'assistant', content: '查好了，结果是 42。' };
    },
  };
  const quickModel = {
    async complete(messages, tools, _signal, options) {
      quickCalls++;
      assert.deepEqual(tools, []);
      assert.equal(options.maxTokens, 160);
      assert.equal(options.thinking, false);
      const payload = JSON.parse(messages.at(-1).content);
      assert.equal(payload.current_request, '帮我查一下');
      assert.equal(payload.foreground_work.phase, 'running_tools');
      assert.equal(payload.foreground_work.active_tools[0].name, 'slow_lookup');
      return { role: 'assistant', content: '我正在帮你查，稍等几秒。' };
    },
  };
  const front = new Foreground(core, mainModel, { quickResponseTimeoutMs: 40, quickModel });
  let gateway;
  try {
    gateway = await startGateway(core);
    const off = core.subscribe(() => {
      if (core.events().some(e => e.type === 'message.published' && e.data.kind === 'holding')) {
        off(); holdingPublished();
      }
    });
    front.start();
    const client = new PAClient(gateway.discovery);
    const pending = client.sendAndWait('帮我查一下', { id: 'slow-1', timeoutMs: 5000 });
    await holdingReady;
    // While main run is still running, holding reply is already in unified Outbox and public history.
    const mid = await client.submission('slow-1');
    assert.equal(mid.status, 'running');
    assert.equal(mid.holding_text, '我正在帮你查，稍等几秒。');
    assert.equal(Object.hasOwn(mid, 'text'), false);
    releaseMain();
    const final = await pending;
    assert.equal(final.status, 'completed');
    assert.equal(final.holding_text, '我正在帮你查，稍等几秒。');
    assert.equal(final.text, '查好了，结果是 42。');
    assert.equal(quickCalls, 1);
    assert.deepEqual(core.history().map(m => [m.role, m.kind, m.content]), [
      ['user', 'final', '帮我查一下'],
      ['assistant', 'holding', '我正在帮你查，稍等几秒。'],
      ['assistant', 'final', '查好了，结果是 42。'],
    ]);
    assert.deepEqual(core.db.prepare('SELECT kind, text FROM outbox ORDER BY seq').all().map(r => [r.kind, r.text]), [
      ['holding', '我正在帮你查，稍等几秒。'],
      ['final', '查好了，结果是 42。'],
    ]);
  } finally { releaseMain(); await front.stop(); if (gateway) await gateway.close(); core.close(); rmSync(home, { recursive: true, force: true }); }
});

test('fast main run cancels quick holding reply before timeout', async () => {
  const home = mkdtempSync(join(tmpdir(), 'pa-quick-fast-')); const core = new Core({ home });
  let quickCalls = 0;
  try {
    const front = new Foreground(core, { async complete() { return { role: 'assistant', content: '秒回结果' }; } }, {
      quickResponseTimeoutMs: 200,
      quickModel: { async complete() { quickCalls++; return { role: 'assistant', content: '不该触发' }; } },
    });
    core.submit({ content: '快问快答', client_message_id: 'fast-1' });
    await front.drain();
    await new Promise(resolve => setTimeout(resolve, 250));
    assert.equal(quickCalls, 0);
    assert.equal(core.submission('fast-1').text, '秒回结果');
    assert.equal(Object.hasOwn(core.submission('fast-1'), 'holding_text'), false);
  } finally { core.close(); rmSync(home, { recursive: true, force: true }); }
});

test('postEvent wakes foreground with structured event payload and skips quick holding reply', async () => {
  const home = mkdtempSync(join(tmpdir(), 'pa-post-wake-')); const core = new Core({ home });
  let quickCalls = 0;
  try {
    const front = new Foreground(core, {
      async complete(messages) {
        const current = JSON.parse(messages.at(-1).content).current_events[0];
        assert.equal(current.source, 'timers');
        assert.deepEqual(current.payload, { reminder: '喝水' });
        await new Promise(r => setTimeout(r, 60));
        return { role: 'assistant', content: '到点啦，记得喝水。' };
      },
    }, {
      quickResponseTimeoutMs: 20,
      quickModel: { async complete() { quickCalls++; return { role: 'assistant', content: '不应触发' }; } },
    });
    const eventId = core.postEvent({ id: 'timer-1', source: 'timers', payload: { reminder: '喝水' } });
    await front.drain();
    assert.equal(quickCalls, 0);
    assert.equal(core.submission(eventId).status, 'completed');
    assert.equal(core.submission(eventId).text, '到点啦，记得喝水。');
  } finally { core.close(); rmSync(home, { recursive: true, force: true }); }
});
