import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Core } from '@personal-agent/core';
import { attachMemory } from '../src/store.js';

test('tiered memory index omits full values, tracks revisions, reported log, and auto-distills candidates', () => {
  const home = mkdtempSync(join(tmpdir(), 'pa-memory-evo-'));
  const core = new Core({ home });
  const { store, dispose } = attachMemory(core);
  try {
    const longBody = '详细规则正文：' + 'A'.repeat(400);
    store.update({ scope: 'bot', key: 'work_rules', value: longBody, summary: '工作流精简摘要' });
    store.update({ scope: 'bot', key: 'work_rules', value: '更新后的规则正文', summary: '工作流更新摘要' });

    const entry = store.read({ scope: 'bot', key: 'work_rules' }).bot;
    assert.equal(entry.value, '更新后的规则正文');
    assert.equal(entry.revisions.length, 1);
    assert.equal(entry.revisions[0].value, longBody);

    // Reported log
    core.tools.get('memory_record_reported').execute({ topic: 'ci_status', summary: 'CI 构建已恢复绿色' });

    // Auto-distillation on completed user turn with preference signal
    const sub = core.submit({ content: '以后回复我尽量简洁，直接给结论。', client_message_id: 'pref-1' });
    const run = core.claim();
    core.publish(run.id, '好的，以后我会直接给结论。');

    const pending = store.listCandidates({ status: 'pending' });
    assert.equal(pending.length, 1);
    assert.ok(pending[0].value.includes('以后回复我尽量简洁'));
    assert.ok(pending[0].evidence.some(e => e.includes('event:pref-1')));

    // Index includes lightweight summary and reported log — omits full longBody and pending candidates
    const ctx = store.contextSummary();
    assert.ok(ctx.includes('工作流更新摘要'));
    assert.ok(ctx.includes('ci_status'));
    assert.ok(!ctx.includes(pending[0].id));
    assert.ok(!ctx.includes('A'.repeat(100)));

    // Promote candidate via tool
    const promoted = core.tools.get('memory_candidate').execute({
      action: 'promote',
      id: pending[0].id,
      key: 'reply_style',
      summary: '偏好简洁直接给结论',
    });
    assert.equal(promoted.candidate.status, 'promoted');
    assert.equal(store.read({ scope: 'account', key: 'reply_style' }).account.summary, '偏好简洁直接给结论');

    // Background summary exposes read-only account memory index
    const bgCtx = store.accountBackgroundSummary();
    assert.ok(bgCtx.includes('User Background Context (Read-Only Reference)'));
    assert.ok(bgCtx.includes('偏好简洁直接给结论'));

    // Unified search finds memory + reported
    const search = core.unifiedSearch({ query: '结论', kinds: ['memory'] });
    assert.ok(search.results.memory.some(m => m.key === 'reply_style'));
  } finally {
    dispose();
    core.close();
    rmSync(home, { recursive: true, force: true });
  }
});

test('memory_dream deduplicates pending candidates, prunes expired reported logs, and flags stale bot notes', () => {
  const home = mkdtempSync(join(tmpdir(), 'pa-mem-dream-'));
  const core = new Core({ home });
  const { store, dispose } = attachMemory(core, null, { dreamIntervalMs: 0 });
  try {
    store.update({ scope: 'account', key: 'reply_style', value: '回复要简洁，先给一句话结论再列要点', summary: '简洁先结论后要点' });
    // Duplicate of existing account memory
    store.proposeCandidate({ scope: 'account', value: '先给一句话结论再列要点', summary: '先结论再要点' });
    // Two identical new pending candidates (punctuation difference only)
    store.proposeCandidate({ scope: 'account', value: '以后开会提醒提前10分钟发我', summary: '开会提前10分钟提醒' });
    store.proposeCandidate({ scope: 'account', value: '以后开会提醒提前10分钟发我！', summary: '开会提前10分钟提醒' });

    const oldIso = '2026-09-01T00:00:00.000Z';
    const recentIso = '2026-12-03T00:00:00.000Z';
    const rData = {
      version: 1,
      items: [
        { id: 'old-a', topic: 'old-topic-a', summary: 'old a', reported_at: oldIso },
        { id: 'old-b', topic: 'old-topic-b', summary: 'old b', reported_at: oldIso },
        ...Array.from({ length: 20 }, (_, i) => ({ id: `new-${i}`, topic: `t-${i}`, summary: 'new', reported_at: recentIso })),
      ],
    };
    writeFileSync(store.reportedFile, JSON.stringify(rData, null, 2));

    store.update({ scope: 'bot', key: 'old_draft', value: 'temp note', summary: 'old draft' });
    const botData = store.readBot();
    botData.notes.old_draft.updated_at = oldIso;
    writeFileSync(store.botFile, JSON.stringify(botData, null, 2));

    const now = new Date('2026-12-04T12:00:00.000Z');
    // Dry run previews without mutating
    const preview = store.dream({ maxAgeDays: 30, dryRun: true, now });
    assert.equal(preview.dry_run, true);
    assert.equal(preview.dismissed_duplicates.length, 2);
    assert.equal(preview.pruned_reported, 2);
    assert.equal(preview.stale_notes.length, 1);
    assert.equal(preview.stale_notes[0].key, 'old_draft');
    assert.equal(store.listCandidates({ status: 'pending' }).length, 3);

    // Actual run via memory_dream tool persists cleanup
    const result = core.tools.get('memory_dream').execute({ max_age_days: 30, dry_run: false });
    assert.equal(result.dry_run, false);
    assert.equal(result.dismissed_duplicates.length, 2);
    assert.equal(result.pruned_reported, 2);
    assert.equal(result.remaining_pending, 1);
    assert.equal(store.listCandidates({ status: 'pending' }).length, 1);
    assert.equal(store.readReported().items.length, 20);
  } finally {
    dispose();
    core.close();
    rmSync(home, { recursive: true, force: true });
  }
});

test('pa-memory emits memory.changed SSE events and reverts add, update, and delete cleanly without re-emitting memory.changed', () => {
  const home = mkdtempSync(join(tmpdir(), 'pa-mem-revert-'));
  const core = new Core({ home });
  const { store, dispose } = attachMemory(core, null, { dreamIntervalMs: 0 });
  try {
    // 1. Add account memory -> emits memory.changed -> revert deletes it
    const added = store.update({ scope: 'account', action: 'set', key: 'timezone', value: '用户常驻北京（UTC+8）', summary: '常驻北京 UTC+8' });
    assert.ok(added.change_id);
    const eventsAfterAdd = core.events(0).filter(e => e.type === 'memory.changed');
    assert.equal(eventsAfterAdd.length, 1);
    assert.equal(eventsAfterAdd[0].data.scope, 'account');
    assert.equal(eventsAfterAdd[0].data.summary, '常驻北京 UTC+8');

    const rev1 = store.revertChange(added.change_id);
    assert.equal(rev1.reverted, true);
    assert.equal(store.read({ scope: 'account', key: 'timezone' }).account, null);
    // Revert emits memory.reverted, NOT another memory.changed
    assert.equal(core.events(0).filter(e => e.type === 'memory.changed').length, 1);
    assert.equal(core.events(0).filter(e => e.type === 'memory.reverted').length, 1);

    // 2. Set then update bot note -> revert restores exact previous entry
    store.update({ scope: 'bot', action: 'set', key: 'project_focus', value: '我正在做微信 IM 插件', summary: '在做微信 IM 插件' });
    const updated = store.update({ scope: 'bot', action: 'set', key: 'project_focus', value: '我已切换到记忆前端', summary: '已切换到记忆前端' });
    store.revertChange(updated.change_id);
    assert.equal(store.read({ scope: 'bot', key: 'project_focus' }).bot.value, '我正在做微信 IM 插件');

    // 3. Delete bot note -> revert restores deleted entry
    const deleted = store.update({ scope: 'bot', action: 'delete', key: 'project_focus' });
    assert.equal(store.read({ scope: 'bot', key: 'project_focus' }).bot, null);
    store.revertChange(deleted.change_id);
    assert.equal(store.read({ scope: 'bot', key: 'project_focus' }).bot.value, '我正在做微信 IM 插件');
  } finally {
    dispose();
    core.close();
    rmSync(home, { recursive: true, force: true });
  }
});
