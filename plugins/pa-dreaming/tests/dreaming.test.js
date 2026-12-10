import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Core } from '../../pa-core/src/core.js';
import { attachMemory } from '../../pa-memory/src/store.js';
import { attachProactive } from '../../pa-proactive/src/store.js';
import { attachDreaming } from '../src/plugin.js';

function createFixture() {
  const home = mkdtempSync(join(tmpdir(), 'pa-dreaming-test-'));
  const core = new Core({ home });
  const mem = attachMemory(core, null);
  return {
    home,
    core,
    memory: mem.store,
    cleanup() {
      mem.dispose();
      core.close();
      rmSync(home, { recursive: true, force: true });
    },
  };
}

function seedTurn(core, userText, assistantText, { emoji = null } = {}) {
  core.submit({ content: userText });
  const run = core.claim();
  assert.ok(run, 'expected claimed run');
  const pub = core.publish(run.id, assistantText);
  const lastMsg = core.history().at(-1);
  if (emoji && lastMsg?.seq != null) {
    core.toggleReaction({ message_id: String(lastMsg.seq), emoji, sender: 'user' });
  }
  return { run, pub, message: lastMsg };
}

test('pa-dreaming collects Outbox->Inbox pairs, maintains stateful session, verifies provenance, and rolls back', async () => {
  const fx = createFixture();
  try {
    seedTurn(fx.core, '帮我看看明天的安排', '明天上午10点有产品评审，下午3点有周会。', { emoji: '👍' });
    seedTurn(fx.core, '太长了，以后直接给我要点', '明白，以后直接给精简要点。');

    const capturedPrompts = [];
    let callIdx = 0;
    const mockModel = {
      name: 'mock-flash',
      async completeJson(messages) {
        callIdx += 1;
        const userPayload = JSON.parse(messages[1].content);
        capturedPrompts.push(userPayload);
        const firstRef = userPayload.stimulus_response_pairs[0]?.ref_id ?? userPayload.incremental_transcript[0]?.ref_id;

        if (callIdx === 1) {
          return {
            text: JSON.stringify({
              run_summary: 'Observed user prefers concise bullet points and reacted positively with 👍.',
              working_notes: ['User gave 👍 on schedule summary', 'User asked for concise bullets'],
              open_hypotheses: [{ statement: 'Prefers concise bulleted replies over long prose', confidence: 0.8 }],
              ops: [
                {
                  op_type: 'upsert_memory',
                  scope: 'account',
                  key: 'reply_style_pref',
                  value: 'Prefers concise bullet points rather than long explanations.',
                  summary: 'Prefers concise bullets',
                  evidence_refs: [firstRef],
                  reason: 'Explicit user feedback',
                },
                {
                  op_type: 'upsert_memory',
                  scope: 'account',
                  key: 'hallucinated_fact',
                  value: 'Should be rejected due to fake ref',
                  summary: 'Fake',
                  evidence_refs: ['non_existent_ref_999'],
                  reason: 'Fake',
                },
                {
                  op_type: 'record_clue',
                  pattern: 'User reacts with 👍 to structured schedule summaries',
                  signal_type: 'emoji',
                  confidence: 0.75,
                  evidence_refs: [firstRef],
                  reason: 'Observed emoji reaction',
                },
              ],
            }),
            usage: { prompt_tokens: 400, completion_tokens: 150, total_tokens: 550 },
          };
        }

        // Second run: verify rolling context + working notes + hypotheses were carried forward
        return {
          text: JSON.stringify({
            run_summary: 'Second pass confirmed continuity.',
            working_notes: ['Confirmed concise preference across sessions'],
            open_hypotheses: [],
            ops: [],
          }),
          usage: { prompt_tokens: 300, completion_tokens: 80, total_tokens: 380 },
        };
      },
    };

    const dreaming = attachDreaming(fx.core, null, {
      memory: fx.memory,
      model: mockModel,
      config: { tickIntervalMs: 0 },
    });

    try {
      // Run 1
      const res1 = await dreaming.engine.run({ mode: 'light', trigger: 'manual' });
      assert.equal(res1.ok, true);
      assert.equal(res1.run.status, 'completed');
      assert.equal(res1.run.stats.applied_ops, 2); // 1 memory + 1 clue
      assert.equal(res1.run.stats.rejected_ops, 1); // hallucinated_fact rejected

      // Verify Outbox->Inbox pairs were captured including emoji reaction
      const pairs = capturedPrompts[0].stimulus_response_pairs;
      assert.ok(pairs.length >= 2);
      assert.ok(pairs[0].inbox_reaction.emoji_reactions.includes('👍'));
      assert.equal(pairs[0].inbox_reaction.type, 'replied');

      // Verify memory was written and hallucination was blocked
      const memAll = fx.memory.read({ scope: 'account' });
      assert.ok(memAll.account.reply_style_pref);
      assert.equal(memAll.account.hallucinated_fact, undefined);

      // Verify clue was recorded
      const clues = dreaming.store.listClues();
      assert.equal(clues.length, 1);
      assert.equal(clues[0].signal_type, 'emoji');

      // Run 2: verify persistent short context & working notes are injected
      const res2 = await dreaming.engine.run({ mode: 'light', trigger: 'manual', force: true });
      assert.equal(res2.ok, true);
      const stateInRun2 = capturedPrompts[1].dream_session_state;
      assert.equal(stateInRun2.rolling_context.length, 1);
      assert.match(stateInRun2.rolling_context[0].summary, /concise bullet points/);
      assert.equal(stateInRun2.working_notes.length, 2);
      assert.equal(stateInRun2.open_hypotheses.length, 1);

      // Rollback Run 1 and verify memory is reverted
      const rb = dreaming.engine.rollback(res1.run.id);
      assert.equal(rb.ok, true);
      assert.equal(rb.reverted_ops, 1);
      const memAfterRollback = fx.memory.read({ scope: 'account' });
      assert.equal(memAfterRollback.account.reply_style_pref, undefined);
    } finally {
      dreaming.dispose();
    }
  } finally {
    fx.cleanup();
  }
});

test('pa-dreaming enforces daily token budget and destructive circuit-breaker', async () => {
  const fx = createFixture();
  try {
    fx.memory.update({ scope: 'account', action: 'set', key: 'k1', value: 'v1', summary: 's1' });
    fx.memory.update({ scope: 'account', action: 'set', key: 'k2', value: 'v2', summary: 's2' });
    seedTurn(fx.core, '换新项目了', '好的，记住了。');

    const mockModel = {
      name: 'mock-flash',
      async completeJson(messages) {
        const payload = JSON.parse(messages[1].content);
        const ref = payload.stimulus_response_pairs[0]?.ref_id ?? payload.incremental_transcript[0]?.ref_id;
        return {
          text: JSON.stringify({
            run_summary: 'Attempting large deletion.',
            ops: [
              { op_type: 'deprecate_memory', scope: 'account', key: 'k1', evidence_refs: [ref], reason: 'old' },
            ],
          }),
          usage: { prompt_tokens: 800, completion_tokens: 300, total_tokens: 1100 },
        };
      },
    };

    const dreaming = attachDreaming(fx.core, null, {
      memory: fx.memory,
      model: mockModel,
      config: {
        tickIntervalMs: 0,
        dailyTokenBudget: 1000, // 1st run uses 1100 -> 2nd run must be skipped
        destructiveThreshold: 0.2, // deleting 1 of 2 keys = 50% > 20% -> staged_review
      },
    });

    try {
      // Run 1: triggers circuit-breaker (50% > 20%) -> staged_review, k1 NOT deleted
      const res1 = await dreaming.engine.run({ trigger: 'manual' });
      assert.equal(res1.ok, true);
      assert.equal(res1.run.status, 'staged_review');
      assert.equal(res1.run.stats.staged_ops, 1);
      assert.equal(res1.run.stats.applied_ops, 0);
      assert.ok(fx.memory.read({ scope: 'account' }).account.k1, 'k1 must remain protected when staged');

      // Run 2: dailyTokenBudget exceeded -> skipped_budget
      const res2 = await dreaming.engine.run({ trigger: 'manual' });
      assert.equal(res2.ok, true);
      assert.equal(res2.skipped, true);
      assert.equal(res2.reason, 'budget_exceeded');
    } finally {
      dreaming.dispose();
    }
  } finally {
    fx.cleanup();
  }
});

test('pa-dreaming Phase 2: builds Wiki entities, repairs broken links, promotes Clue->Proactive Rule, and rolls back cleanly', async () => {
  const fx = createFixture();
  const pro = attachProactive(fx.core, null, { intervalMs: 0 });
  try {
    seedTurn(fx.core, '我们在做项目 Alpha，和架构设计文档有关', '明白，已记录项目 Alpha。');
    seedTurn(fx.core, '以后别再给我推营销类新闻了', '好的，不再推送营销类消息。');

    // Seed an existing wiki entity with a broken link
    fx.memory.upsertEntity({
      slug: 'project-alpha',
      title: 'Project Alpha',
      kind: 'project',
      summary: 'Core PA initiative',
      body: 'Main project details.',
      links: ['arch-doc'],
    });
    assert.equal(fx.memory.findBrokenLinks().length, 1);

    let capturedPayload = null;
    const mockModel = {
      name: 'mock-flash',
      async completeJson(messages) {
        capturedPayload = JSON.parse(messages[1].content);
        const ref = capturedPayload.stimulus_response_pairs[0]?.ref_id ?? capturedPayload.incremental_transcript[0]?.ref_id;
        return {
          text: JSON.stringify({
            run_summary: 'Repaired missing arch-doc wiki page and promoted marketing exclusion rule.',
            ops: [
              {
                op_type: 'upsert_entity',
                slug: 'arch-doc',
                title: 'Architecture Doc',
                kind: 'topic',
                summary: 'System architecture reference for Project Alpha',
                body: '# Architecture\nLinked from Project Alpha.',
                links: ['project-alpha'],
                evidence_refs: [ref],
                reason: 'Repair broken link from project-alpha',
              },
              {
                op_type: 'promote_proactive_rule',
                mode: 'exclude',
                pattern: '营销',
                is_regex: false,
                evidence_refs: [ref],
                reason: 'User explicitly excluded marketing alerts',
              },
            ],
          }),
          usage: { prompt_tokens: 350, completion_tokens: 140, total_tokens: 490 },
        };
      },
    };

    const dreaming = attachDreaming(fx.core, null, {
      memory: fx.memory,
      proactive: pro.store,
      model: mockModel,
      config: { tickIntervalMs: 0 },
    });

    try {
      const res = await dreaming.engine.run({ mode: 'deep', trigger: 'manual' });
      assert.equal(res.ok, true);
      assert.equal(res.run.status, 'completed');
      assert.equal(res.run.stats.applied_ops, 2);

      // Broken link was surfaced to LLM and is now repaired
      assert.equal(capturedPayload.wiki_broken_links.length, 1);
      assert.equal(fx.memory.findBrokenLinks().length, 0);
      assert.ok(fx.memory.readEntity('arch-doc'));
      assert.match(fx.memory.contextSummary(), /\[arch-doc\]/);

      // Proactive exclude rule was promoted
      const rulesAfter = pro.store.manageDispatchRule({ action: 'list' }).rules;
      assert.equal(rulesAfter.length, 1);
      assert.equal(rulesAfter[0].mode, 'exclude');
      assert.equal(rulesAfter[0].pattern, '营销');

      // Rollback removes both the new Wiki entity and the promoted Proactive rule
      const rb = dreaming.engine.rollback(res.run.id);
      assert.equal(rb.ok, true);
      assert.equal(rb.reverted_ops, 2);
      assert.equal(fx.memory.readEntity('arch-doc'), null);
      assert.equal(pro.store.manageDispatchRule({ action: 'list' }).rules.length, 0);
    } finally {
      dreaming.dispose();
    }
  } finally {
    pro.dispose();
    fx.cleanup();
  }
});
