import { DatabaseSync } from 'node:sqlite';
import { closeSync, mkdirSync, openSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { CoreError } from '@personal-agent/core';
import { TaskDriverRegistry } from './drivers/index.js';
import { TaskExecutorHub } from './drivers/executor-hub.js';
import { createDshDriver, defaultBotWorkspaceDir, resolveBotWorkspaceTitle } from './drivers/dsh.js';

export { TaskDriverRegistry, PLANNED_ENGINES } from './drivers/index.js';
export { TaskExecutorHub } from './drivers/executor-hub.js';
export { createDshDriver, defaultBotWorkspaceDir, resolveBotWorkspaceTitle } from './drivers/dsh.js';

export class TaskManager {
  constructor(core, { ctx, runner, executorHub, drivers } = {}) {
    this.core = core;
    this.ctx = ctx;
    this.customRunner = runner;
    this.executorHub = executorHub ?? new TaskExecutorHub();
    this.drivers = new TaskDriverRegistry();
    this.drivers.register(createDshDriver({ executorHub: this.executorHub }));
    if (Array.isArray(drivers)) {
      for (const driver of drivers) this.drivers.register(driver);
    }
    this.activeControllers = new Map();
    const path = join(core.botDir, 'tasks.sqlite3');
    closeSync(openSync(path, 'a', 0o600));
    this.db = new DatabaseSync(path);
    this.db.exec(`PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL;
      CREATE TABLE IF NOT EXISTS tasks(
        id TEXT PRIMARY KEY,
        subject TEXT NOT NULL,
        instruction TEXT NOT NULL,
        session_id TEXT NOT NULL,
        engine TEXT NOT NULL DEFAULT 'dsh',
        external_session_id TEXT NOT NULL DEFAULT '',
        cwd TEXT NOT NULL DEFAULT '',
        workspace_id TEXT NOT NULL DEFAULT '',
        workspace_title TEXT NOT NULL DEFAULT '',
        execution_mode TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL CHECK(status IN ('queued','running','waiting_user','completed','failed','cancelled')),
        version INTEGER NOT NULL DEFAULT 1,
        progress_text TEXT NOT NULL DEFAULT '',
        next_step TEXT NOT NULL DEFAULT '',
        notified_version INTEGER NOT NULL DEFAULT 0,
        followup_input TEXT NOT NULL DEFAULT '',
        pending_approval_json TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );`);
    const cols = this.db.prepare('PRAGMA table_info(tasks)').all().map(c => c.name);
    if (!cols.includes('notified_version')) {
      this.db.exec('ALTER TABLE tasks ADD COLUMN notified_version INTEGER NOT NULL DEFAULT 0;');
      this.db.exec("UPDATE tasks SET notified_version=version WHERE status IN ('completed','failed','waiting_user');");
    }
    if (!cols.includes('followup_input')) {
      this.db.exec("ALTER TABLE tasks ADD COLUMN followup_input TEXT NOT NULL DEFAULT '';");
    }
    if (!cols.includes('pending_approval_json')) {
      this.db.exec("ALTER TABLE tasks ADD COLUMN pending_approval_json TEXT NOT NULL DEFAULT '';");
    }
    if (!cols.includes('engine')) {
      this.db.exec("ALTER TABLE tasks ADD COLUMN engine TEXT NOT NULL DEFAULT 'dsh';");
    }
    if (!cols.includes('external_session_id')) {
      this.db.exec("ALTER TABLE tasks ADD COLUMN external_session_id TEXT NOT NULL DEFAULT '';");
    }
    if (!cols.includes('cwd')) {
      this.db.exec("ALTER TABLE tasks ADD COLUMN cwd TEXT NOT NULL DEFAULT '';");
    }
    if (!cols.includes('workspace_id')) {
      this.db.exec("ALTER TABLE tasks ADD COLUMN workspace_id TEXT NOT NULL DEFAULT '';");
    }
    if (!cols.includes('workspace_title')) {
      this.db.exec("ALTER TABLE tasks ADD COLUMN workspace_title TEXT NOT NULL DEFAULT '';");
    }
    if (!cols.includes('execution_mode')) {
      this.db.exec("ALTER TABLE tasks ADD COLUMN execution_mode TEXT NOT NULL DEFAULT '';");
    }
    // Mark interrupted running tasks from previous process as failed so they do not silently replay,
    // and bump version so startup compensation delivers the failure notice once.
    const now = new Date().toISOString();
    this.db.prepare("UPDATE tasks SET status='failed',version=version+1,progress_text='process_interrupted',updated_at=? WHERE status='running'").run(now);
    this.flushPendingCallbacks();
  }
  registerDriver(driver) {
    return this.drivers.register(driver);
  }
  listEngines() {
    return this.drivers.list();
  }
  syncWorkspaceTitle() {
    const cwd = defaultBotWorkspaceDir(this.core);
    mkdirSync(cwd, { recursive: true, mode: 0o700 });
    return this.executorHub.notifyWorkspaceSync({
      cwd,
      workspace_title: resolveBotWorkspaceTitle(this.core),
    });
  }
  start({ subject, instruction, engine = 'dsh', cwd = '', workspace_title = '' } = {}) {
    if (typeof subject !== 'string' || !subject.trim() || subject.length > 200) throw new CoreError('invalid_task_subject');
    if (typeof instruction !== 'string' || !instruction.trim() || instruction.length > 16000) throw new CoreError('invalid_task_instruction');
    const cleanEngine = typeof engine === 'string' && engine.trim() ? engine.trim().toLowerCase() : 'dsh';
    this.drivers.get(cleanEngine);
    const resolvedCwd = typeof cwd === 'string' && cwd.trim() ? cwd.trim() : defaultBotWorkspaceDir(this.core);
    mkdirSync(resolvedCwd, { recursive: true, mode: 0o700 });
    const resolvedTitle = typeof workspace_title === 'string' && workspace_title.trim()
      ? workspace_title.trim().slice(0, 120)
      : resolveBotWorkspaceTitle(this.core);
    const id = randomUUID();
    const sessionId = `session-${id}`;
    const now = new Date().toISOString();
    this.db.prepare(
      "INSERT INTO tasks(id,subject,instruction,session_id,engine,external_session_id,cwd,workspace_id,workspace_title,execution_mode,status,version,progress_text,next_step,notified_version,followup_input,pending_approval_json,created_at,updated_at) VALUES(?,?,?,?,?,'',?,'',?,'','queued',1,'','',0,'','',?,?)",
    ).run(id, subject.trim(), instruction.trim(), sessionId, cleanEngine, resolvedCwd, resolvedTitle, now, now);
    const task = this.get(id);
    this._emitTaskState(task);
    this.launch(task);
    return this.get(id);
  }
  _emitTaskState(task) {
    if (!task) return;
    this.core.emitStateFact?.('task.state_changed', {
      task_id: task.id,
      version: Number(task.version ?? 1),
      status: task.status,
      engine: task.engine || 'dsh',
      execution_mode: task.execution_mode || '',
    });
    if (task.status === 'queued') {
      this.core.notifyActivityChanged?.({ source: 'tasks', bucket: 'active' });
      return;
    }
    const statusMap = {
      running: 'running',
      waiting_user: 'pending_user',
      completed: 'completed',
      failed: 'failed',
      cancelled: 'cancelled',
    };
    const mappedStatus = statusMap[task.status];
    if (!mappedStatus) return;
    const summary = task.status === 'running'
      ? '后台任务开始执行'
      : task.status === 'cancelled'
        ? '任务已取消'
        : task.status === 'waiting_user'
          ? String(task.next_step || task.progress_text || '等待用户补充信息').slice(0, 300)
          : String(task.progress_text || '').slice(0, 300);
    this.core.emitActivityEvent?.({
      dedupe_key: `task:${task.id}:v${Number(task.version ?? 1)}:${task.status}`,
      source: 'tasks',
      source_id: task.id,
      category: 'task',
      status: mappedStatus,
      title: task.subject,
      summary,
      occurred_at: task.updated_at || new Date().toISOString(),
      meta: {
        engine: task.engine || 'dsh',
        execution_mode: task.execution_mode || '',
        external_session_id: task.external_session_id || '',
        workspace_title: task.workspace_title || '',
        version: Number(task.version ?? 1),
      },
    });
  }
  activityItems() {
    return this.list({ status: 'active' }).map(t => ({
      id: `tasks:${t.id}`,
      source: 'tasks',
      source_id: t.id,
      category: t.status === 'waiting_user' ? 'attention' : 'task',
      bucket: t.status === 'waiting_user' ? 'attention' : 'active',
      status: t.status === 'waiting_user' ? 'pending_user' : t.status,
      title: t.subject,
      summary: t.status === 'waiting_user'
        ? String(t.next_step || t.progress_text || '等待你补充信息').slice(0, 300)
        : String(t.progress_text || '').slice(0, 300),
      created_at: t.created_at,
      updated_at: t.updated_at,
      occurred_at: t.updated_at,
      meta: {
        engine: t.engine || 'dsh',
        execution_mode: t.execution_mode || '',
        external_session_id: t.external_session_id || '',
        workspace_title: t.workspace_title || '',
        version: Number(t.version ?? 1),
      },
      actions: [{ id: 'cancel', label: '取消', danger: true }],
    }));
  }
  stateSnapshot() {
    const active = this.db.prepare(
      "SELECT id, subject, engine, status, version, execution_mode, workspace_title, external_session_id, next_step, created_at, updated_at FROM tasks WHERE status IN ('queued','running','waiting_user') ORDER BY created_at ASC",
    ).all().map(t => ({
      id: t.id,
      subject: t.subject,
      engine: t.engine || 'dsh',
      status: t.status,
      version: Number(t.version ?? 1),
      phase: 'unknown',
      execution_mode: t.execution_mode || '',
      workspace_title: t.workspace_title || '',
      external_session_id: t.external_session_id || '',
      next_step: t.next_step || '',
      created_at: t.created_at,
      updated_at: t.updated_at,
    }));
    const recentOutcomes = this.db.prepare(
      "SELECT id, subject, engine, status, version, progress_text, updated_at FROM tasks WHERE status IN ('completed','failed','cancelled') ORDER BY updated_at DESC LIMIT 12",
    ).all().map(t => ({
      id: t.id,
      subject: t.subject,
      engine: t.engine || 'dsh',
      status: t.status,
      version: Number(t.version ?? 1),
      reason: t.status === 'failed' ? String(t.progress_text ?? '').slice(0, 200) : '',
      finished_at: t.updated_at,
    }));
    const statusById = {};
    for (const row of this.db.prepare('SELECT id, status FROM tasks').all()) {
      statusById[row.id] = row.status;
    }
    return { active, recent_outcomes: recentOutcomes, status_by_id: statusById };
  }
  updateMeta(id, patch = {}) {
    const fields = [];
    const values = [];
    const allowed = ['external_session_id', 'cwd', 'workspace_id', 'workspace_title', 'execution_mode'];
    for (const key of allowed) {
      if (typeof patch[key] === 'string') {
        fields.push(`${key}=?`);
        values.push(patch[key].slice(0, 500));
      }
    }
    if (!fields.length) return false;
    fields.push('updated_at=?');
    values.push(new Date().toISOString(), id);
    this.db.prepare(`UPDATE tasks SET ${fields.join(',')} WHERE id=?`).run(...values);
    return true;
  }
  update(id, { instruction } = {}) {
    if (typeof instruction !== 'string' || !instruction.trim() || instruction.length > 16000) throw new CoreError('invalid_task_instruction');
    const task = this.get(id);
    if (!['waiting_user', 'running', 'queued'].includes(task.status)) throw new CoreError('task_not_updatable', 409);
    const prevController = this.activeControllers.get(id);
    if (prevController) {
      prevController.abort();
      this.activeControllers.delete(id);
    }
    const cleanFollowup = instruction.trim();
    const now = new Date().toISOString();
    const nextVersion = task.version + 1;
    this.db.prepare(
      "UPDATE tasks SET status='queued',version=?,followup_input=?,pending_approval_json='',next_step='',notified_version=?,updated_at=? WHERE id=?",
    ).run(nextVersion, cleanFollowup, nextVersion, now, id);
    const updated = this.get(id);
    this._emitTaskState(updated);
    this.launch(updated);
    return this.get(id);
  }
  resumeFromApproval(approvalRecord, { decision, note = '' } = {}) {
    if (!approvalRecord?.task_id) return { resumed: false, reason: 'missing_task_id' };
    let task;
    try { task = this.get(approvalRecord.task_id); } catch { return { resumed: false, reason: 'task_not_found' }; }
    if (!['waiting_user', 'running', 'queued'].includes(task.status)) {
      return { resumed: false, reason: 'task_not_active', status: task.status, task };
    }
    const prevController = this.activeControllers.get(task.id);
    if (prevController) {
      prevController.abort();
      this.activeControllers.delete(task.id);
    }
    const cleanNote = typeof note === 'string' ? note.trim().slice(0, 1000) : '';
    const notePart = cleanNote ? ` User note: ${cleanNote}` : '';
    const approved = decision === 'approved';
    const followup = approved
      ? `User APPROVED the requested action (${approvalRecord.tool}: ${approvalRecord.summary}).${notePart} Continue the remaining work of this task.`
      : `User DENIED the requested action (${approvalRecord.tool}: ${approvalRecord.summary}).${notePart} Do NOT execute the rejected command; adjust your approach or call report_task_progress to conclude.`;
    const pendingApprovalJson = approved && approvalRecord.snapshot?.tool
      ? JSON.stringify({
        approval_id: approvalRecord.id,
        tool: approvalRecord.tool,
        args: approvalRecord.args ?? {},
        args_hash: approvalRecord.args_hash,
      })
      : '';
    const now = new Date().toISOString();
    const nextVersion = task.version + 1;
    this.db.prepare(
      "UPDATE tasks SET status='queued',version=?,followup_input=?,pending_approval_json=?,next_step='',notified_version=?,updated_at=? WHERE id=?",
    ).run(nextVersion, followup, pendingApprovalJson, nextVersion, now, task.id);
    const updated = this.get(task.id);
    this._emitTaskState(updated);
    this.launch(updated);
    return { resumed: true, task: this.get(task.id) };
  }
  get(id) {
    const row = this.db.prepare('SELECT * FROM tasks WHERE id=?').get(id);
    if (!row) throw new CoreError('task_not_found', 404);
    return row;
  }
  list({ status = 'active' } = {}) {
    if (status === 'all') return this.db.prepare('SELECT * FROM tasks ORDER BY created_at DESC').all();
    if (status === 'active') return this.db.prepare("SELECT * FROM tasks WHERE status IN ('queued','running','waiting_user') ORDER BY created_at ASC").all();
    return this.db.prepare('SELECT * FROM tasks WHERE status=? ORDER BY created_at DESC').all(status);
  }
  cancel(id) {
    const task = this.get(id);
    if (!['queued', 'running', 'waiting_user'].includes(task.status)) throw new CoreError('task_not_cancellable', 409);
    const now = new Date().toISOString();
    this.db.prepare("UPDATE tasks SET status='cancelled',version=version+1,updated_at=? WHERE id=?").run(now, id);
    const controller = this.activeControllers.get(id);
    controller?.abort();
    this.activeControllers.delete(id);
    const cancelled = this.get(id);
    this._emitTaskState(cancelled);
    return cancelled;
  }
  launch(task) {
    const controller = new AbortController();
    this.activeControllers.set(task.id, controller);
    const runVersion = task.version;
    const now = new Date().toISOString();
    this.db.prepare("UPDATE tasks SET status='running',updated_at=? WHERE id=? AND version=?").run(now, task.id, runVersion);
    this._emitTaskState(this.get(task.id));

    const runPromise = (async () => {
      try {
        const current = this.get(task.id);
        let result;
        if (this.customRunner) {
          result = await this.customRunner(current, controller.signal);
        } else {
          const driver = this.drivers.get(current.engine || 'dsh');
          result = await driver.run(current, {
            signal: controller.signal,
            core: this.core,
            ctx: this.ctx,
            db: this.db,
            updateMeta: patch => this.updateMeta(task.id, patch),
          });
        }
        this.settle(task.id, runVersion, result);
      } catch (error) {
        if (controller.signal.aborted) return;
        this.settle(task.id, runVersion, {
          status: 'failed',
          summary: error?.message ?? 'background_task_failed',
        });
      } finally {
        if (this.activeControllers.get(task.id) === controller) this.activeControllers.delete(task.id);
      }
    })();
    return runPromise;
  }
  settle(id, expectedVersion, { status = 'completed', summary = '', next_step = '' } = {}) {
    const current = this.db.prepare('SELECT * FROM tasks WHERE id=?').get(id);
    if (!current || current.version !== expectedVersion || current.status === 'cancelled') return false;
    const finalStatus = ['completed', 'failed', 'waiting_user'].includes(status) ? status : 'completed';
    const now = new Date().toISOString();
    const nextVersion = current.version + 1;
    this.db.prepare('UPDATE tasks SET status=?,version=?,progress_text=?,next_step=?,updated_at=? WHERE id=? AND version=?').run(
      finalStatus, nextVersion, String(summary).slice(0, 8000), String(next_step).slice(0, 1000), now, id, expectedVersion,
    );
    const settled = this.get(id);
    this._emitTaskState(settled);
    this._deliverCallback(settled);
    return true;
  }
  _deliverCallback(task) {
    if (!task || !['completed', 'failed', 'waiting_user'].includes(task.status)) return false;
    if (Number(task.notified_version ?? 0) >= Number(task.version)) return false;
    const eventId = `task_${task.id.replace(/[^a-zA-Z0-9_-]/g, '')}_v${task.version}`.slice(0, 80);
    this.core.postEvent({
      id: eventId,
      source: 'tasks',
      payload: {
        type: 'task.callback',
        task_id: task.id,
        engine: task.engine || 'dsh',
        subject: task.subject,
        status: task.status,
        summary: String(task.progress_text ?? '').slice(0, 8000),
        ...(task.external_session_id ? { external_session_id: task.external_session_id } : {}),
        ...(task.workspace_title ? { workspace_title: task.workspace_title } : {}),
        ...(task.execution_mode ? { execution_mode: task.execution_mode } : {}),
        ...(task.next_step ? { next_step: String(task.next_step).slice(0, 1000) } : {}),
      },
    });
    this.db.prepare('UPDATE tasks SET notified_version=? WHERE id=? AND version=?').run(task.version, task.id, task.version);
    return true;
  }
  flushPendingCallbacks() {
    const rows = this.db.prepare(
      "SELECT * FROM tasks WHERE status IN ('completed','failed','waiting_user') AND notified_version < version ORDER BY updated_at ASC",
    ).all();
    let delivered = 0;
    for (const row of rows) {
      try {
        if (this._deliverCallback(row)) delivered += 1;
      } catch (err) {
        console.error(JSON.stringify({ event: 'tasks.callback_retry_failed', task_id: row.id, code: err?.code ?? err?.message }));
      }
    }
    return delivered;
  }
  contextSummary() {
    const active = this.list({ status: 'active' }).slice(0, 10);
    if (!active.length) return '';
    const lines = ['## Active Background Tasks'];
    for (const t of active) {
      const eng = t.engine && t.engine !== 'dsh' ? `[${t.engine}] ` : '';
      const progress = t.progress_text ? ` — ${t.progress_text.slice(0, 200)}` : '';
      const waiting = t.status === 'waiting_user' && t.next_step ? ` [waiting: ${t.next_step.slice(0, 120)}]` : '';
      lines.push(`- [${t.id}] ${eng}${t.subject} (${t.status})${waiting}${progress}`);
    }
    return lines.join('\n');
  }
  close() {
    for (const c of this.activeControllers.values()) c.abort();
    this.activeControllers.clear();
    this.executorHub.close();
    this.db.close();
  }
}

export function attachTasks(core, gateway, options = {}) {
  const manager = new TaskManager(core, options);
  const cleanups = [
    () => manager.close(),
    core.registerStateProvider?.('tasks', () => manager.stateSnapshot()),
    core.registerActivityProvider?.('tasks', () => manager.activityItems()),
    core.registerActivityAction?.('tasks', ({ sourceId, action }) => {
      if (action === 'cancel') return manager.cancel(sourceId);
      throw new CoreError('invalid_activity_action');
    }),
    core.registerContext('tasks', () => manager.contextSummary()),
    core.registerTool({
      name: 'start_background_task',
      description: 'Delegate long-running or asynchronous work to an independent background agent session (default engine: dsh, attached to the Bot workspace in Desktop). Its result returns automatically when done.',
      parameters: {
        type: 'object',
        properties: {
          subject: { type: 'string', description: 'Short title for the background task.' },
          instruction: { type: 'string', description: 'Complete, self-contained instructions and expected deliverables.' },
          engine: {
            type: 'string',
            enum: ['dsh', 'codex', 'claude', 'antigravity'],
            description: 'Execution engine for this background task. Defaults to "dsh".',
          },
          cwd: { type: 'string', description: 'Optional working directory override. Omit to place the session in the Bot workspace.' },
        },
        required: ['subject', 'instruction'],
        additionalProperties: false,
      },
      execute: args => manager.start(args),
    }),
    core.registerTool({
      name: 'list_background_tasks',
      description: 'List active or all background tasks and their latest status.',
      parameters: {
        type: 'object',
        properties: { status: { type: 'string', enum: ['active', 'completed', 'failed', 'cancelled', 'all'] } },
        additionalProperties: false,
      },
      execute: args => ({ items: manager.list(args) }),
    }),
    core.registerTool({
      name: 'update_background_task',
      description: 'Send follow-up instructions or answer a question for an active or waiting_user background task to resume it.',
      parameters: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'Background task id.' },
          instruction: { type: 'string', description: 'User reply or additional instructions for the task.' },
        },
        required: ['id', 'instruction'],
        additionalProperties: false,
      },
      execute: args => manager.update(args.id, { instruction: args.instruction }),
    }),
    core.registerTool({
      name: 'cancel_background_task',
      description: 'Cancel an active background task by id.',
      parameters: {
        type: 'object',
        properties: { id: { type: 'string' } },
        required: ['id'],
        additionalProperties: false,
      },
      execute: args => manager.cancel(args.id),
    }),
  ];
  if (gateway?.registerRoute) {
    cleanups.push(
      gateway.registerRoute({ method: 'GET', path: '/api/v1/tasks/engines', handler: () => ({ items: manager.listEngines(), connected_executors: manager.executorHub.connectedEngines() }) }),
      gateway.registerRoute({
        method: 'GET',
        path: '/api/v1/tasks/executor/stream',
        handler: ({ res, url }) => {
          const engines = url.searchParams.get('engines') ?? 'dsh';
          manager.executorHub.attachStream(res, { engines });
          manager.syncWorkspaceTitle();
        },
      }),
      gateway.registerRoute({
        method: 'POST',
        path: /^\/api\/v1\/tasks\/executor\/jobs\/([a-zA-Z0-9_-]{1,80})\/meta$/,
        handler: ({ match, body }) => manager.executorHub.reportMeta(match[1], body),
      }),
      gateway.registerRoute({
        method: 'POST',
        path: /^\/api\/v1\/tasks\/executor\/jobs\/([a-zA-Z0-9_-]{1,80})\/complete$/,
        handler: ({ match, body }) => manager.executorHub.complete(match[1], body),
      }),
      gateway.registerRoute({ method: 'GET', path: '/api/v1/tasks', handler: ({ url }) => ({ items: manager.list({ status: url.searchParams.get('status') ?? 'all' }) }) }),
      gateway.registerRoute({ method: 'POST', path: '/api/v1/tasks', handler: ({ body }) => ({ status: 201, body: manager.start(body) }) }),
      gateway.registerRoute({ method: 'POST', path: /^\/api\/v1\/tasks\/([a-zA-Z0-9_-]{1,80})\/update$/, handler: ({ match, body }) => manager.update(match[1], body) }),
      gateway.registerRoute({ method: 'POST', path: /^\/api\/v1\/tasks\/([a-zA-Z0-9_-]{1,80})\/cancel$/, handler: ({ match }) => manager.cancel(match[1]) }),
    );
  }
  return { manager, dispose() { for (const off of cleanups.reverse()) off?.(); } };
}
