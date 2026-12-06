import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Core } from '../src/core.js';

test('ledger preserves idempotency, atomic publication, interrupted runs and exclusive ownership', () => {
  const home = mkdtempSync(join(tmpdir(), 'pa-core-')); let core;
  try {
    core = new Core({ home });
    assert.throws(() => new Core({ home }), /writer_already_active/);
    const accepted = core.submit({ content: 'hello', client_message_id: 'one' });
    assert.equal(core.submit({ content: 'hello', client_message_id: 'one' }).run_id, accepted.run_id);
    assert.throws(() => core.submit({ content: 'different', client_message_id: 'one' }), /conflict/);
    const run = core.claim(); core.publish(run.id, 'reply'); core.publish(run.id, 'reply');
    assert.equal(core.history().length, 2);
    assert.throws(() => core.publish(run.id, 'different'), /conflict/);
    core.submit({ content: 'interrupted', client_message_id: 'two' }); core.claim();
    const sid = core.sessionId; core.close(); core = new Core({ home });
    assert.equal(core.sessionId, sid); assert.equal(core.submission('two').status, 'unconfirmed');
    assert.equal(core.claim(), null); assert.equal(core.history().length, 3);
    assert.equal(readFileSync(join(core.sessionDir, sid + '.jsonl'), 'utf8').trim().split('\n').length, 3);
    const meta = core.storeAttachment('x.txt', 'text/plain', Buffer.from('sample'));
    assert.equal(core.attachmentBytes(meta.id).bytes.toString(), 'sample');
    assert.throws(() => core.attachment('../secret'), /invalid_attachment/);
    let calls = 0; const off = core.subscribe(() => calls++);
    core.postEvent({ id: 'event-one', source: 'timers', payload: { wake: true } }); off();
    assert.equal(calls, 1);
    const evtRun = core.claim();
    assert.equal(evtRun.source, 'timers');
    assert.deepEqual(evtRun.payload, { wake: true });
    core.completeQuietly(evtRun.id);
    core.postEvent({ id: 'event-passive', source: 'timers', payload: { wake: false }, wake: false });
    assert.equal(core.claim(), null);
    const remove = core.registerContext('memory', () => 'memory'); remove(); assert.equal(core.contexts.size, 0);
  } finally { core?.close(); rmSync(home, { recursive: true, force: true }); }
});

test('failed output projection recovers from ledger without another model execution', () => {
  const home = mkdtempSync(join(tmpdir(), 'pa-projection-')); let core;
  try {
    core = new Core({ home }); core.submit({ content: 'hello', client_message_id: 'one' }); const run = core.claim();
    core.projectHistory = () => { throw new Error('disk_error'); };
    assert.throws(() => core.publish(run.id, 'durable'), /disk_error/);
    assert.equal(core.submission('one').error_code, 'outbox_pending');
    core.close(); core = new Core({ home });
    assert.equal(core.submission('one').text, 'durable'); assert.equal(core.submission('one').error_code, null);
    assert.equal(core.claim(), null);
  } finally { core?.close(); rmSync(home, { recursive: true, force: true }); }
});

test('quiet completion is private, durable, idempotent and exclusive with publication', () => {
  const home = mkdtempSync(join(tmpdir(), 'pa-quiet-core-')); let core;
  try {
    core = new Core({ home });
    for (const name of ['send_message', 'finish_quietly']) assert.throws(() => core.registerTool({ name }), /invalid_or_duplicate_tool/);
    const accepted = core.submit({ content: 'No reply', client_message_id: 'quiet' });
    const notRunning = error => error.code === 'run_not_running' && error.status === 409;
    const conflict = error => error.code === 'publication_conflict' && error.status === 409;
    assert.throws(() => core.completeQuietly(accepted.run_id), notRunning);
    assert.throws(() => core.completeQuietly('missing'), notRunning);
    const run = core.claim(); let notifications = 0;
    const off = core.subscribe(() => notifications++);
    core.completeQuietly(run.id, 'PRIVATE REASON');
    assert.equal(notifications, 1); off();
    const finished = core.db.prepare('SELECT finished_at FROM runs WHERE id=?').get(run.id).finished_at;
    assert.ok(finished);
    core.completeQuietly(run.id);
    assert.equal(core.db.prepare('SELECT finished_at FROM runs WHERE id=?').get(run.id).finished_at, finished);
    assert.equal(core.submission('quiet').status, 'completed');
    assert.equal(Object.hasOwn(core.submission('quiet'), 'text'), false);
    assert.equal(core.db.prepare('SELECT count(*) AS count FROM outbox').get().count, 0);
    assert.deepEqual(core.history().map(m => m.role), ['user']);
    const events = core.events().filter(e => e.type === 'run.completed_quietly');
    assert.equal(events.length, 1);
    assert.deepEqual(events[0].data, { event_id: 'quiet', run_id: run.id });
    assert.ok(!JSON.stringify(core.events()).includes('PRIVATE REASON'));
    assert.throws(() => core.publish(run.id, 'late reply'), conflict);
    core.close(); core = new Core({ home });
    assert.equal(core.submission('quiet').status, 'completed');
    assert.deepEqual(core.completedHistory(), core.history());
    assert.ok(!readFileSync(join(core.sessionDir, core.sessionId + '.jsonl'), 'utf8').includes('PRIVATE REASON'));
    core.submit({ content: 'Now reply', client_message_id: 'reply' });
    const next = core.claim(); core.publish(next.id, 'Hello');
    assert.throws(() => core.completeQuietly(next.id), conflict);
    const pending = core.submit({ content: 'Pending', client_message_id: 'pending' });
    assert.equal(core.completedHistory().length, 3);
    core.claim(); core.fail(pending.run_id, 'test_failure');
    assert.throws(() => core.completeQuietly(pending.run_id), notRunning);
  } finally { core?.close(); rmSync(home, { recursive: true, force: true }); }
});
