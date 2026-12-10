import { collectDreamMaterial } from './collector.js';
import { buildDreamMessages, createDreamModelFromEnv, parseDreamResponse } from './consolidator.js';
import { verifyDreamPatch } from './verifier.js';

export class DreamingEngine {
  constructor({ core, memory, proactive = null, store, model = null, config = {} }) {
    this.core = core;
    this.memory = memory;
    this.proactive = proactive;
    this.store = store;
    this.model = model;
    this.config = { ...store.config, ...config };
    this._running = false;
    this._timer = null;
    this._lastDeepDreamDate = null;
  }

  isRunning() {
    return this._running;
  }

  async _resolveModel() {
    if (this.model) return this.model;
    return await createDreamModelFromEnv({ modelOverride: this.config.model });
  }

  status(now = new Date()) {
    const watermark = this.store.getWatermark();
    const sessionState = this.store.getSessionState();
    const usage = this.store.dailyUsage(now);
    const recentRuns = this.store.listRuns(5);
    return {
      enabled: this.config.enabled,
      running: this._running,
      model: this.model?.name ?? this.config.model ?? process.env.PA_DREAM_MODEL ?? process.env.PA_MODEL ?? 'deepseek-flash',
      watermark,
      budget: usage,
      session_state: {
        rolling_context_count: sessionState.rolling_context.length,
        working_notes_count: sessionState.working_notes.length,
        open_hypotheses_count: sessionState.open_hypotheses.length,
        updated_at: sessionState.updated_at,
      },
      recent_runs: recentRuns,
    };
  }

  async run({ mode = 'light', trigger = 'manual', goal = null, dryRun = false, force = false, now = new Date() } = {}) {
    if (this._running) {
      return { ok: false, skipped: true, reason: 'already_running' };
    }
    this._running = true;

    try {
      // 0. Budget Gate (unless dryRun or force)
      const usage = this.store.dailyUsage(now);
      if (!dryRun && !force && !usage.within_budget) {
        const runId = this.store.createRun({ mode, trigger, goal, dryRun, now });
        const finished = this.store.finishRun(runId, {
          status: 'skipped_budget',
          summary: 'Skipped due to daily dreaming token or run budget.',
          stats: { budget: usage },
          now,
        });
        return { ok: true, skipped: true, reason: 'budget_exceeded', run: finished };
      }

      // 1. Collect incremental material (Outbox -> Inbox pairs + transcript + memory + wiki + clues)
      const watermark = this.store.getWatermark();
      const material = collectDreamMaterial(this.core, this.memory, watermark, {
        now,
        noReplyWindowMs: this.config.noReplyWindowMs,
        proactive: this.proactive,
        existingClues: this.store.listClues(20),
      });

      if (!force && trigger !== 'manual' && material.new_message_count < this.config.minNewMessages && material.stimulus_response_pairs.length === 0) {
        return { ok: true, skipped: true, reason: 'insufficient_new_material' };
      }

      const runId = this.store.createRun({ mode, trigger, goal, dryRun, now });
      const sessionState = this.store.getSessionState();

      try {
        // 2. Stateful LLM Reflect
        const model = await this._resolveModel();
        const messages = buildDreamMessages({
          sessionState,
          material,
          mode,
          goal,
          maxInputChars: this.config.maxInputChars,
        });
        const completion = await model.completeJson(messages, {
          maxTokens: this.config.maxOutputTokens,
        });
        const patch = parseDreamResponse(completion.text);

        // 3. Programmatic Verify & Stage
        const verified = verifyDreamPatch(patch, {
          validEvidenceIds: material.valid_evidence_ids,
          memorySnapshot: material.memory_snapshot,
          destructiveThreshold: this.config.destructiveThreshold,
        });

        let appliedCount = 0;
        let stagedCount = 0;

        for (const rej of verified.rejected) {
          this.store.recordOp(runId, {
            op_type: String(rej.op?.op_type ?? 'unknown'),
            target_plugin: 'pa-dreaming',
            target_key: rej.op?.key ?? rej.op?.pattern ?? null,
            after: rej.op ?? null,
            evidence_refs: Array.isArray(rej.op?.evidence_refs) ? rej.op.evidence_refs : [],
            status: 'rejected',
            reason: rej.reason,
            now,
          });
        }

        // 4. Apply & Audit (or Stage if dryRun / circuit-breaker triggered)
        const shouldStageAll = dryRun || verified.requires_review;
        for (const op of verified.accepted) {
          if (shouldStageAll) {
            this.store.recordOp(runId, {
              op_type: op.op_type,
              target_plugin: op.target_plugin,
              target_key: op.key ?? op.pattern ?? null,
              before: this._snapshotBefore(op, material.memory_snapshot),
              after: op,
              evidence_refs: op.evidence_refs,
              status: dryRun ? 'dry_run' : 'staged',
              reason: verified.requires_review ? 'circuit_breaker_staged' : op.reason,
              now,
            });
            stagedCount += 1;
            continue;
          }

          const before = this._snapshotBefore(op, material.memory_snapshot);
          const appliedMeta = this._applyOp(op, now);
          this.store.recordOp(runId, {
            op_type: op.op_type,
            target_plugin: op.target_plugin,
            target_key: appliedMeta?.target_key ?? op.key ?? op.slug ?? op.pattern ?? null,
            before,
            after: appliedMeta?.after ?? op,
            evidence_refs: op.evidence_refs,
            status: 'applied',
            reason: op.reason,
            now,
          });
          appliedCount += 1;
        }

        // Update Dream Session State & Watermark (only when not dryRun)
        if (!dryRun) {
          this.store.updateSessionState('default', {
            runSummary: patch.run_summary ?? '',
            workingNotes: patch.working_notes,
            openHypotheses: patch.open_hypotheses,
            now,
          });
          this.store.setWatermark('default', {
            last_message_seq: material.max_message_seq,
            last_outbox_seq: material.max_outbox_seq,
            last_run_at: now.toISOString(),
          });
        }

        const finished = this.store.finishRun(runId, {
          status: verified.requires_review && !dryRun ? 'staged_review' : 'completed',
          summary: String(patch.run_summary ?? '').trim(),
          stats: {
            pairs_analyzed: material.stimulus_response_pairs.length,
            new_messages: material.new_message_count,
            applied_ops: appliedCount,
            staged_ops: stagedCount,
            rejected_ops: verified.rejected.length,
            requires_review: verified.requires_review,
          },
          tokenUsage: completion.usage ?? {},
          now,
        });

        return { ok: true, run: finished };
      } catch (error) {
        const finished = this.store.finishRun(runId, {
          status: 'failed',
          error: error?.message ?? String(error),
          now,
        });
        return { ok: false, error: error?.message ?? String(error), run: finished };
      }
    } finally {
      this._running = false;
    }
  }

  _snapshotBefore(op, memorySnapshot) {
    if (op.target_plugin === 'pa-memory') {
      const bucket = op.scope === 'account' ? (memorySnapshot.account ?? {}) : (memorySnapshot.bot ?? {});
      return Object.prototype.hasOwnProperty.call(bucket, op.key) ? { scope: op.scope, key: op.key, entry: bucket[op.key] } : null;
    }
    if (op.target_plugin === 'pa-memory-wiki' && this.memory && typeof this.memory.readEntity === 'function') {
      const existing = this.memory.readEntity(op.slug);
      return existing ? { slug: op.slug, entity: existing } : null;
    }
    return null;
  }

  _applyOp(op, now) {
    if (op.op_type === 'upsert_memory' && this.memory && typeof this.memory.update === 'function') {
      this.memory.update({
        scope: op.scope,
        action: 'set',
        key: op.key,
        value: op.value,
        summary: op.summary,
        evidence: op.evidence_refs,
      });
      return null;
    }
    if (op.op_type === 'deprecate_memory' && this.memory && typeof this.memory.update === 'function') {
      this.memory.update({
        scope: op.scope,
        action: 'delete',
        key: op.key,
        evidence: op.evidence_refs,
      });
      return null;
    }
    if (op.op_type === 'upsert_entity' && this.memory && typeof this.memory.upsertEntity === 'function') {
      this.memory.upsertEntity({
        slug: op.slug,
        title: op.title,
        kind: op.kind,
        summary: op.summary,
        body: op.body,
        links: op.links,
        evidence: op.evidence_refs,
      });
      return { target_key: op.slug };
    }
    if (op.op_type === 'record_clue') {
      this.store.recordClue({
        pattern: op.pattern,
        signal_type: op.signal_type,
        confidence: op.confidence,
        evidence_refs: op.evidence_refs,
        now,
      });
      return null;
    }
    if (op.op_type === 'promote_proactive_rule' && this.proactive && typeof this.proactive.manageDispatchRule === 'function') {
      const res = this.proactive.manageDispatchRule({
        action: 'add',
        mode: op.mode,
        pattern: op.pattern,
        is_regex: op.is_regex,
        source: op.source ?? 'dreaming',
      });
      const ruleId = res?.added?.id ?? null;
      if (op.clue_id && ruleId) {
        this.store.markCluePromoted(op.clue_id, ruleId);
      }
      return { target_key: ruleId, after: { ...op, rule_id: ruleId } };
    }
    return null;
  }

  rollback(runId) {
    const run = this.store.getRun(runId);
    if (!run) return { ok: false, error: 'run_not_found' };
    let reverted = 0;
    // Revert in reverse order
    for (const op of [...run.ops].reverse()) {
      if (op.status !== 'applied') continue;
      if (op.target_plugin === 'pa-memory' && this.memory && typeof this.memory.update === 'function') {
        const scope = op.after?.scope ?? op.before?.scope ?? 'bot';
        const key = op.target_key;
        if (op.before?.entry !== undefined && op.before?.entry !== null) {
          const prev = op.before.entry;
          this.memory.update({
            scope,
            action: 'set',
            key,
            value: typeof prev === 'string' ? prev : (prev.value ?? JSON.stringify(prev)),
            summary: typeof prev === 'object' ? prev.summary : undefined,
          });
        } else {
          this.memory.update({ scope, action: 'delete', key });
        }
        this.store.markOpRolledBack(op.id);
        reverted += 1;
      } else if (op.target_plugin === 'pa-memory-wiki' && this.memory) {
        const slug = op.target_key ?? op.after?.slug;
        if (op.before?.entity && typeof this.memory.upsertEntity === 'function') {
          this.memory.upsertEntity(op.before.entity);
        } else if (slug && typeof this.memory.deleteEntity === 'function') {
          this.memory.deleteEntity(slug);
        }
        this.store.markOpRolledBack(op.id);
        reverted += 1;
      } else if (op.target_plugin === 'pa-proactive' && this.proactive && typeof this.proactive.manageDispatchRule === 'function') {
        const ruleId = op.after?.rule_id ?? op.target_key;
        if (ruleId) {
          try { this.proactive.manageDispatchRule({ action: 'remove', id: ruleId }); } catch {}
          if (op.after?.clue_id) this.store.markCluePromoted(op.after.clue_id, null);
          this.store.markOpRolledBack(op.id);
          reverted += 1;
        }
      }
    }
    this.store.markRunRolledBack(runId);
    return { ok: true, run_id: runId, reverted_ops: reverted };
  }

  async tick(now = new Date()) {
    if (!this.config.enabled || this._running) return { ok: true, skipped: true, reason: 'disabled_or_running' };
    if (!this.store.dailyUsage(now).within_budget) return { ok: true, skipped: true, reason: 'budget_exceeded' };
    const watermark = this.store.getWatermark();
    const material = collectDreamMaterial(this.core, this.memory, watermark, { now });

    // Check nightly deep dream window
    const dateKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    if (now.getHours() === this.config.deepDreamHour && this._lastDeepDreamDate !== dateKey && material.new_message_count > 0) {
      this._lastDeepDreamDate = dateKey;
      return await this.run({ mode: 'deep', trigger: 'nightly', now });
    }

    // Check idle window trigger
    const idleMs = material.last_activity_ms ? (now.getTime() - material.last_activity_ms) : 0;
    if (idleMs >= this.config.idleThresholdMs && material.new_message_count >= this.config.minNewMessages) {
      return await this.run({ mode: 'light', trigger: 'idle', now });
    }

    return { ok: true, skipped: true, reason: 'not_due' };
  }

  start() {
    if (this._timer || !this.config.enabled || !this.config.tickIntervalMs) return;
    this._timer = setInterval(() => {
      this.tick().catch(() => {});
    }, this.config.tickIntervalMs);
    this._timer.unref?.();
  }

  stop() {
    if (this._timer) {
      clearInterval(this._timer);
      this._timer = null;
    }
  }
}
