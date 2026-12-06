import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { PAClient } from '../../pa-client/src/index.js';
import { discover } from '../../pa-client/src/discovery.js';
import { HostBridge } from '../../pa-host-bridge/src/bridge.js';
const entry = fileURLToPath(new URL('../../../scripts/start-kernel.js', import.meta.url));

async function launch(home, base) {
  const child = spawn(process.execPath, [entry], { env: { ...process.env, DS_DOT_HOME: home, PA_MODEL_BASE_URL: base, PA_MODEL: 'fixture', PA_MODEL_API_KEY: 'synthetic-key', PA_CREDENTIALS_FILE: join(home, 'credentials.yaml') }, stdio: ['ignore', 'pipe', 'pipe'] });
  let errors = ''; child.stderr.on('data', b => errors += b);
  const closed = once(child, 'exit');
  const lines = createInterface({ input: child.stdout });
  const ready = await Promise.race([
    (async () => { for await (const line of lines) { const data = JSON.parse(line); if (data.event === 'kernel.ready') return data; } throw new Error('not_ready: ' + errors); })(),
    closed.then(() => { throw new Error('early_exit: ' + errors); }),
  ]);
  return { child, ready, closed, async stop(signal = 'SIGTERM') { child.kill(signal); await closed; } };
}

test('independent process: HTTP, SSE replay, auth, attachments, restart history and interrupted recovery', { timeout: 30000 }, async () => {
  const home = mkdtempSync(join(tmpdir(), 'pa-kernel-'));
  let calls = 0, hanging;
  const provider = createServer(async (req, res) => {
    let raw = ''; for await (const b of req) raw += b;
    const request = JSON.parse(raw); calls++;
    if (JSON.parse(request.messages.at(-1).content).current_events?.[0]?.text === 'hang') { hanging = res; return; }
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: 'PRIVATE', tool_calls: [{ id: 'tool', type: 'function', function: { name: 'send_message', arguments: JSON.stringify({ text: 'fixture reply' }) } }] } }] }));
  });
  provider.listen(0, '127.0.0.1'); await once(provider, 'listening');
  let kernel;
  try {
    const base = `http://127.0.0.1:${provider.address().port}`;
    kernel = await launch(home, base);
    let client = await discover({ home });
    const bad = new PAClient({ url: kernel.ready.url, token: 'invalid' }); await assert.rejects(bad.health(), /unauthenticated/);
    const bridge = new HostBridge({ home });
    const accepted = await bridge.forward('/api/v1/chat/messages', { method: 'POST', body: { content: 'hello', client_message_id: 'one' } });
    assert.equal(accepted.status, 202); await accepted.json();
    const reply = await client.sendAndWait('hello', { id: 'one', timeoutMs: 5000 }); assert.equal(reply.text, 'fixture reply');
    assert.equal((await client.sendAndWait('hello', { id: 'one' })).text, reply.text); assert.equal(calls, 1);
    await assert.rejects(client.send('conflicting', { id: 'one' }), /conflict/);
    const meta = await client.upload({ name: 'x.txt', mediaType: 'text/plain', base64: Buffer.from('hello').toString('base64') });
    assert.equal(Buffer.from(await client.download(meta.id)).toString(), 'hello');
    const events = client.events({ after: 1, signal: AbortSignal.timeout(5000) });
    const replay = await events.next(); assert.equal(replay.value.type, 'message.published'); await events.return();
    const stream = await bridge.forward('/api/v1/events/stream');
    const reader = stream.body.getReader(); let frames = '';
    while (!frames.includes('message.published')) { const { value, done } = await reader.read(); assert.equal(done, false); frames += new TextDecoder().decode(value); }
    assert.ok(!frames.includes('PRIVATE')); await reader.cancel(); bridge.close();
    const first = await client.history(); assert.equal(first.items.length, 2); assert.ok(!JSON.stringify(first).includes('PRIVATE'));
    const discoveryPath = kernel.ready.discovery;
    await kernel.stop(); kernel = null;
    if (process.platform !== 'win32') assert.ok(!existsSync(discoveryPath));
    kernel = await launch(home, base); client = await discover({ home });
    assert.deepEqual(await client.history(), first); assert.equal(calls, 1);
    await client.sendAndWait('second', { id: 'two', timeoutMs: 5000 }); assert.equal(calls, 2);
    await client.send('hang', { id: 'three' });
    while (!hanging) await new Promise(resolve => setTimeout(resolve, 10));
    await kernel.stop('SIGKILL'); kernel = null; hanging.destroy();
    kernel = await launch(home, base); client = await discover({ home });
    assert.equal((await client.submission('three')).status, 'unconfirmed'); assert.equal(calls, 3);
    const history = await client.history(); assert.equal(history.items.length, 5);
    const sid = history.session_id;
    assert.equal(readFileSync(join(home, 'accounts/default/bots/main/sessions', sid + '.jsonl'), 'utf8').trim().split('\n').length, 5);
  } finally {
    if (kernel) await kernel.stop();
    provider.closeAllConnections(); await new Promise(resolve => provider.close(resolve));
    rmSync(home, { recursive: true, force: true });
  }
});
