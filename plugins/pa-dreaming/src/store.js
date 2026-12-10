import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { randomUUID } from 'node:crypto';

export const DEFAULT_DREAMING_CONFIG = {
  enabled: true,
  idleThresholdMs: 30 * 60 * 1000,   // 30 minutes idle before auto-dream
  minNewMessages: 6,                 // minimum new messages since watermark
  rollingContextLimit: 6,            // keep last K dream summaries in session
  maxWorkingNotes: 20,               // cap dream's own working notes
  maxHypotheses: 12,                 // cap open hypotheses
  maxInputChars: 24_000,             // prompt char budget
  maxOutputTokens: 2000,             // LLM output token cap
  dailyTokenBudget: 100_000,         // hard daily token budget
  maxRunsPerDay: 6,                  // hard daily run cap
  destructiveThreshold: 0.2,         // >20% core memory deletions => staged
  noReplyWindowMs: 30 * 60 * 1000,   // 30 min without reply => no_reply
  tickIntervalMs: 5 * 60 * 1000,     // scheduler check interval
  deepDreamHour: 3,                  // 03:00 local time deep dream
  model: null,                       // optional override, e.g. 'deepseek-flash'
};

function safeJsonParse(text, fallback) {
  if (typeof text !== 'string' || !text.trim()) return fallback;
  try { return JSON.parse(text); } catch { return fallback; }
}

function localDateKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export class DreamingStore {
  constructor(core, config = {}) {
    this.core = core;
    this.config = { ...DEFAULT_DREAMING_CONFIG, ...config };
    const dbDir = core?.paths?.botDir ?? join(core?.home ?? process.cwd(), 'dreaming');
    mkdirSync(dbDir, { recursive: true });
    this.dbPath = join(dbDir, 'dreaming.db');
    this.db = new DatabaseSync(this.dbPath);
    this.db.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;');
    this._initSchema();
  }

  _initSchema() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS dream_watermarks (
        scope TEXT PRIMARY KEY,
        last_message_seq INTEGER NOT NULL DEFAULT 0,
        last_outbox_seq INTEGER NOT NULL DEFAULT 0,
        last_run_at TEXT
      );

      CREATE TABLE IF NOT EXISTS dream_session_state (
        scope TEXT PRIMARY KEY,
        rolling_context_json TEXT NOT NULL DEFAULT '[]',
        working_notes_json TEXT NOT NULL DEFAULT '[]',
        open_hypotheses_json TEXT NOT NULL DEFAULT '[]',
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS dream_runs (
        id TEXT PRIMARY KEY,
        mode TEXT NOT NULL,
        trigger TEXT NOT NULL,
        goal TEXT,
        dry_run INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL,
        summary TEXT,
        stats_json TEXT NOT NULL DEFAULT '{}',
        token_usage_json TEXT NOT NULL DEFAULT '{}',
        date_key TEXT NOT NULL,
        started_at TEXT NOT NULL,
        finished_at TEXT,
        error TEXT
      );

      CREATE TABLE IF NOT EXISTS dream_ops (
        id TEXT PRIMARY KEY,
        run_id TEXT NOT NULL,
        op_type TEXT NOT NULL,
        target_plugin TEXT NOT NULL,
        target_key TEXT,
        before_json TEXT,
        after_json TEXT,
        evidence_refs_json TEXT NOT NULL DEFAULT '[]',
        status TEXT NOT NULL,
        reason TEXT,
        applied_at TEXT
      );

      CREATE INDEX IF NOT EXISTS idx_dream_ops_run ON dream_ops(run_id);
      CREATE INDEX IF NOT EXISTS idx_dream_runs_date ON dream_runs(date_key);

      CREATE TABLE IF NOT EXISTS proactive_clues (
        id TEXT PRIMARY KEY,
        pattern TEXT NOT NULL,
        signal_type TEXT NOT NULL,
        confidence REAL NOT NULL DEFAULT 0.5,
        evidence_count INTEGER NOT NULL DEFAULT 1,
        evidence_refs_json TEXT NOT NULL DEFAULT '[]',
        promoted_rule_id TEXT,
        updated_at TEXT NOT NULL
      );
    `);
  }

  close() {
    try { this.db.close(); } catch {}
  }

  getWatermark(scope = 'default') {
    const row = this.db.prepare('SELECT * FROM dream_watermarks WHERE scope = ?').get(scope);
    return row ?? { scope, last_message_seq: 0, last_outbox_seq: 0, last_run_at: null };
  }

  setWatermark(scope = 'default', { last_message_seq, last_outbox_seq, last_run_at } = {}) {
    const cur = this.getWatermark(scope);
    const nextMsg = Number.isFinite(last_message_seq) ? Math.max(cur.last_message_seq, last_message_seq) : cur.last_message_seq;
    const nextOut = Number.isFinite(last_outbox_seq) ? Math.max(cur.last_outbox_seq, last_outbox_seq) : cur.last_outbox_seq;
    const nextAt = last_run_at ?? cur.last_run_at ?? new Date().toISOString();
    this.db.prepare(`
      INSERT INTO dream_watermarks(scope, last_message_seq, last_outbox_seq, last_run_at)
      VALUES(?, ?, ?, ?)
      ON CONFLICT(scope) DO UPDATE SET
        last_message_seq = excluded.last_message_seq,
        last_outbox_seq = excluded.last_outbox_seq,
        last_run_at = excluded.last_run_at
    `).run(scope, nextMsg, nextOut, nextAt);
    return this.getWatermark(scope);
  }

  getSessionState(scope = 'default') {
    const row = this.db.prepare('SELECT * FROM dream_session_state WHERE scope = ?').get(scope);
    if (!row) {
      return {
        scope,
        rolling_context: [],
        working_notes: [],
        open_hypotheses: [],
        updated_at: null,
      };
    }
    return {
      scope: row.scope,
      rolling_context: safeJsonParse(row.rolling_context_json, []),
      working_notes: safeJsonParse(row.working_notes_json, []),
      open_hypotheses: safeJsonParse(row.open_hypotheses_json, []),
      updated_at: row.updated_at,
    };
  }

  updateSessionState(scope = 'default', { runSummary, workingNotes, openHypotheses, now = new Date() } = {}) {
    const cur = this.getSessionState(scope);
    const rolling = [...cur.rolling_context];
    if (runSummary && typeof runSummary === 'string' && runSummary.trim()) {
      rolling.push({
        at: now.toISOString(),
        summary: runSummary.trim().slice(0, 600),
      });
    }
    const trimmedRolling = rolling.slice(-this.config.rollingContextLimit);
    const nextNotes = Array.isArray(workingNotes)
      ? workingNotes.filter(n => typeof n === 'string' && n.trim()).map(n => n.trim().slice(0, 300)).slice(-this.config.maxWorkingNotes)
      : cur.working_notes;
    const nextHyp = Array.isArray(openHypotheses)
      ? openHypotheses.filter(h => h && typeof h.statement === 'string' && h.statement.trim()).slice(-this.config.maxHypotheses)
      : cur.open_hypotheses;
    const updatedAt = now.toISOString();

    this.db.prepare(`
      INSERT INTO dream_session_state(scope, rolling_context_json, working_notes_json, open_hypotheses_json, updated_at)
      VALUES(?, ?, ?, ?, ?)
      ON CONFLICT(scope) DO UPDATE SET
        rolling_context_json = excluded.rolling_context_json,
        working_notes_json = excluded.working_notes_json,
        open_hypotheses_json = excluded.open_hypotheses_json,
        updated_at = excluded.updated_at
    `).run(scope, JSON.stringify(trimmedRolling), JSON.stringify(nextNotes), JSON.stringify(nextHyp), updatedAt);

    return this.getSessionState(scope);
  }

  dailyUsage(now = new Date()) {
    const key = localDateKey(now);
    const rows = this.db.prepare(
      `SELECT token_usage_json, status FROM dream_runs WHERE date_key = ? AND dry_run = 0`
    ).all(key);
    let runs = 0;
    let totalTokens = 0;
    for (const r of rows) {
      if (r.status !== 'skipped_budget') runs += 1;
      const u = safeJsonParse(r.token_usage_json, {});
      totalTokens += Number(u.total_tokens ?? (Number(u.prompt_tokens ?? 0) + Number(u.completion_tokens ?? 0))) || 0;
    }
    return {
      date_key: key,
      runs,
      max_runs_per_day: this.config.maxRunsPerDay,
      total_tokens: totalTokens,
      daily_token_budget: this.config.dailyTokenBudget,
      within_budget: runs < this.config.maxRunsPerDay && totalTokens < this.config.dailyTokenBudget,
    };
  }

  createRun({ mode = 'light', trigger = 'manual', goal = null, dryRun = false, now = new Date() } = {}) {
    const id = `dream_${randomUUID().slice(0, 12)}`;
    const startedAt = now.toISOString();
    const dateKey = localDateKey(now);
    this.db.prepare(`
      INSERT INTO dream_runs(id, mode, trigger, goal, dry_run, status, date_key, started_at)
      VALUES(?, ?, ?, ?, ?, 'running', ?, ?)
    `).run(id, mode, trigger, goal, dryRun ? 1 : 0, dateKey, startedAt);
    return id;
  }

  finishRun(id, { status = 'completed', summary = '', stats = {}, tokenUsage = {}, error = null, now = new Date() } = {}) {
    this.db.prepare(`
      UPDATE dream_runs
      SET status = ?, summary = ?, stats_json = ?, token_usage_json = ?, finished_at = ?, error = ?
      WHERE id = ?
    `).run(status, summary, JSON.stringify(stats), JSON.stringify(tokenUsage), now.toISOString(), error, id);
    return this.getRun(id);
  }

  recordOp(runId, { op_type, target_plugin, target_key = null, before = null, after = null, evidence_refs = [], status = 'applied', reason = null, now = new Date() }) {
    const id = `op_${randomUUID().slice(0, 12)}`;
    this.db.prepare(`
      INSERT INTO dream_ops(id, run_id, op_type, target_plugin, target_key, before_json, after_json, evidence_refs_json, status, reason, applied_at)
      VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      runId,
      op_type,
      target_plugin,
      target_key,
      before !== null && before !== undefined ? JSON.stringify(before) : null,
      after !== null && after !== undefined ? JSON.stringify(after) : null,
      JSON.stringify(evidence_refs),
      status,
      reason,
      status === 'applied' ? now.toISOString() : null
    );
    return id;
  }

  recordClue({ pattern, signal_type, confidence = 0.5, evidence_refs = [], now = new Date() }) {
    const existing = this.db.prepare('SELECT * FROM proactive_clues WHERE pattern = ? AND signal_type = ?').get(pattern, signal_type);
    const updatedAt = now.toISOString();
    if (existing) {
      const prevRefs = safeJsonParse(existing.evidence_refs_json, []);
      const mergedRefs = [...new Set([...prevRefs, ...evidence_refs])].slice(-20);
      const nextCount = existing.evidence_count + 1;
      const nextConf = Math.min(1, Math.max(existing.confidence, Number(confidence) || 0.5));
      this.db.prepare(`
        UPDATE proactive_clues
        SET confidence = ?, evidence_count = ?, evidence_refs_json = ?, updated_at = ?
        WHERE id = ?
      `).run(nextConf, nextCount, JSON.stringify(mergedRefs), updatedAt, existing.id);
      return existing.id;
    }
    const id = `clue_${randomUUID().slice(0, 12)}`;
    this.db.prepare(`
      INSERT INTO proactive_clues(id, pattern, signal_type, confidence, evidence_count, evidence_refs_json, updated_at)
      VALUES(?, ?, ?, ?, 1, ?, ?)
    `).run(id, pattern, signal_type, Number(confidence) || 0.5, JSON.stringify(evidence_refs), updatedAt);
    return id;
  }

  listClues(limit = 30) {
    return this.db.prepare('SELECT * FROM proactive_clues ORDER BY updated_at DESC LIMIT ?').all(limit).map(r => ({
      ...r,
      evidence_refs: safeJsonParse(r.evidence_refs_json, []),
    }));
  }

  markCluePromoted(clueId, ruleId) {
    if (!clueId) return;
    this.db.prepare('UPDATE proactive_clues SET promoted_rule_id = ?, updated_at = ? WHERE id = ?')
      .run(ruleId ?? null, new Date().toISOString(), clueId);
  }

  getRun(id) {
    const row = this.db.prepare('SELECT * FROM dream_runs WHERE id = ?').get(id);
    if (!row) return null;
    const ops = this.db.prepare('SELECT * FROM dream_ops WHERE run_id = ? ORDER BY rowid ASC').all(id).map(o => ({
      id: o.id,
      run_id: o.run_id,
      op_type: o.op_type,
      target_plugin: o.target_plugin,
      target_key: o.target_key,
      before: safeJsonParse(o.before_json, null),
      after: safeJsonParse(o.after_json, null),
      evidence_refs: safeJsonParse(o.evidence_refs_json, []),
      status: o.status,
      reason: o.reason,
      applied_at: o.applied_at,
    }));
    return {
      id: row.id,
      mode: row.mode,
      trigger: row.trigger,
      goal: row.goal,
      dry_run: Boolean(row.dry_run),
      status: row.status,
      summary: row.summary,
      stats: safeJsonParse(row.stats_json, {}),
      token_usage: safeJsonParse(row.token_usage_json, {}),
      date_key: row.date_key,
      started_at: row.started_at,
      finished_at: row.finished_at,
      error: row.error,
      ops,
    };
  }

  listRuns(limit = 20) {
    return this.db.prepare('SELECT * FROM dream_runs ORDER BY started_at DESC LIMIT ?').all(limit).map(row => ({
      id: row.id,
      mode: row.mode,
      trigger: row.trigger,
      goal: row.goal,
      dry_run: Boolean(row.dry_run),
      status: row.status,
      summary: row.summary,
      stats: safeJsonParse(row.stats_json, {}),
      token_usage: safeJsonParse(row.token_usage_json, {}),
      started_at: row.started_at,
      finished_at: row.finished_at,
      error: row.error,
    }));
  }

  markOpRolledBack(opId) {
    this.db.prepare("UPDATE dream_ops SET status = 'rolled_back' WHERE id = ?").run(opId);
  }

  markRunRolledBack(runId) {
    this.db.prepare("UPDATE dream_runs SET status = 'rolled_back' WHERE id = ?").run(runId);
  }
}
