import { DatabaseSync } from 'node:sqlite';
import { closeSync, existsSync, openSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { CoreError, atomicJson } from '@personal-agent/core';

export const ACCOUNT_PERMISSION_MODES = ['read-only', 'workspace-write', 'auto', 'danger-full-access'];
export const DEFAULT_PERMISSION_MODE = 'workspace-write';

const HIGH_RISK_BASH_PATTERNS = [
  { pattern: /\brm\s+-[a-zA-Z]*[rf][a-zA-Z]*\b/, reason: '递归或强制删除文件' },
  { pattern: /\bsudo\s+/, reason: '以管理员权限执行命令' },
  { pattern: /\bgit\s+push\s+.*(?:--force|-f)\b/, reason: '强制推送 Git 分支' },
  { pattern: /\bgit\s+reset\s+--hard\b/, reason: '强制重置 Git 工作区' },
  { pattern: /\b(?:mkfs|dd\s+if=|shutdown|reboot)\b/, reason: '高危系统级操作' },
  { pattern: /\bchmod\s+777\b/, reason: '放开全局文件权限' },
  { pattern: /\bkill\s+-9\b/, reason: '强制终止进程' },
];

export function detectHighRiskToolCall(toolName, args = {}) {
  if (toolName === 'bash') {
    const command = typeof args?.command === 'string' ? args.command : '';
    for (const rule of HIGH_RISK_BASH_PATTERNS) {
      if (rule.pattern.test(command)) {
        return {
          summary: `请求执行高风险命令（${rule.reason}）`,
          detail: command,
        };
      }
    }
    return null;
  }
  if (toolName === 'device_calendar_create') {
    const title = typeof args?.title === 'string' && args.title.trim() ? args.title.trim() : '未命名日程';
    const rawStart = typeof args?.start_iso === 'string' ? args.start_iso : typeof args?.start === 'string' ? args.start : '';
    return {
      summary: '写入系统日历日程',
      detail: rawStart ? `日程「${title}」，时间 ${rawStart}` : `日程「${title}」`,
    };
  }
  if (toolName === 'device_alarm_set') {
    const label = typeof args?.label === 'string' && args.label.trim() ? args.label.trim() : '提醒闹钟';
    const hour = args?.hour ?? '';
    const minute = args?.minute !== undefined ? String(args.minute).padStart(2, '0') : '';
    return {
      summary: '设置系统闹钟',
      detail: hour !== '' ? `闹钟「${label}」，时间：${hour}:${minute}` : `闹钟「${label}」`,
    };
  }
  if (/^(?:send_email|send_external|delete_|remove_|submit_|pay_)/.test(String(toolName ?? ''))) {
    return {
      summary: `执行外部高风险操作（${toolName}）`,
      detail: JSON.stringify(args ?? {}).slice(0, 600),
    };
  }
  return null;
}

function sanitizeVisibleDetail(text) {
  return String(text ?? '')
    .replace(/(\b(?:[A-Z_]*(?:PASSWORD|SECRET|TOKEN|API_KEY)|--(?:password|token|api-key))\s*(?:=|\s)\s*)(?:"[^"]*"|'[^']*'|[^\s;&|]+)/giu, '$1[已隐藏]')
    .replace(/(\b(?:Bearer|Basic)\s+)[A-Za-z0-9_+./=~-]+/giu, '$1[已隐藏]')
    .replace(/(https?:\/\/)[^/\s@]+:[^/\s@]+@/giu, '$1[已隐藏]@')
    .replace(/(?:[A-Za-z]:)?[^\s"'`]*?(\/workspaces(?:\/|$))/g, '$1');
}

export function formatApprovalPrompt(summary, detail, { tool = 'bash', cwd = '' } = {}) {
  const visible = sanitizeVisibleDetail(detail).trim();
  const visibleDir = sanitizeVisibleDetail(cwd).trim();
  if (tool !== 'bash') {
    return `这一步涉及**${summary}**（${visible}），确认继续吗？`;
  }
  const fence = visible.includes('```') ? '~~~~' : '```';
  const reason = summary.match(/^请求执行高风险命令（(.+)）$/u)?.[1] ?? summary;
  if (visibleDir) {
    return `这一步涉及**${reason}**，目录在 \`${visibleDir}\`，确认执行吗？\n\n${fence}sh\n${visible}\n${fence}`;
  }
  return `${summary}，确认执行吗？\n\n${fence}sh\n${visible}\n${fence}`;
}

export const hashArgs = args => createHash('sha256').update(JSON.stringify(args ?? null)).digest('hex');

const APPROVAL_GUIDANCE = [
  'User approval interactions (`request_user_input`):',
  '- System policy triggers high-risk approvals automatically; never fabricate an approval yourself.',
  '- When `pending_user_requests` is non-empty, judge naturally from the conversation whether the user is approving, denying, modifying scope, asking for explanation, or changing the subject.',
  '- If the user switches topics or replies with an unrelated acknowledgement, do NOT resolve a pending approval; answer the current topic normally or clarify naturally if unsure.',
  '- If the user denies an approval or changes its scope, call `request_user_input` with `operation: "resolve"`, `decision: "denied"`, and put their revised intent in `note`.',
  '- After calling `request_user_input` with `operation: "resolve"`, finish your current reply briefly (e.g. acknowledging their confirmation/cancellation). The original suspended action resumes automatically in a separate turn — do NOT execute it again here.',
].join('\n');

export class ApprovalStore {
  constructor(core) {
    this.core = core;
    this.permissionFile = join(core.accountDir, 'permission.json');
    const path = join(core.botDir, 'approvals.sqlite3');
    closeSync(openSync(path, 'a', 0o600));
    this.db = new DatabaseSync(path);
    this.db.exec(`PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL;
      CREATE TABLE IF NOT EXISTS approvals(
        id TEXT PRIMARY KEY,
        run_id TEXT,
        task_id TEXT,
        tool TEXT NOT NULL,
        args_json TEXT NOT NULL,
        args_hash TEXT NOT NULL,
        cwd TEXT NOT NULL DEFAULT '',
        summary TEXT NOT NULL,
        status TEXT NOT NULL CHECK(status IN ('pending','approved','denied','consumed')),
        decision_note TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        decided_at TEXT,
        snapshot_json TEXT NOT NULL DEFAULT '',
        notified_at TEXT
      );`);
    const cols = this.db.prepare('PRAGMA table_info(approvals)').all().map(c => c.name);
    if (!cols.includes('snapshot_json')) {
      this.db.exec("ALTER TABLE approvals ADD COLUMN snapshot_json TEXT NOT NULL DEFAULT ''");
    }
    if (!cols.includes('notified_at')) {
      this.db.exec('ALTER TABLE approvals ADD COLUMN notified_at TEXT');
      this.db.exec("UPDATE approvals SET notified_at=COALESCE(decided_at, created_at) WHERE status IN ('approved','denied','consumed') AND notified_at IS NULL");
    }
    this.flushPendingDecisions();
  }
  permissionMode() {
    if (!existsSync(this.permissionFile)) return DEFAULT_PERMISSION_MODE;
    try {
      const raw = JSON.parse(readFileSync(this.permissionFile, 'utf8'));
      return ACCOUNT_PERMISSION_MODES.includes(raw?.mode) ? raw.mode : DEFAULT_PERMISSION_MODE;
    } catch {
      return DEFAULT_PERMISSION_MODE;
    }
  }
  setPermissionMode(mode) {
    if (!ACCOUNT_PERMISSION_MODES.includes(mode)) throw new CoreError('invalid_permission_mode');
    atomicJson(this.permissionFile, { mode });
    return { mode };
  }
  check(toolName, args = {}) {
    const risk = detectHighRiskToolCall(toolName, args);
    if (!risk) return { kind: 'allow' };
    const mode = this.permissionMode();
    if (mode === 'danger-full-access') return { kind: 'allow' };
    if (mode === 'read-only') return { kind: 'deny', reason: 'Read-only policy' };
    return { kind: 'approval', risk };
  }
  formatPrompt(risk, opts = {}) {
    return formatApprovalPrompt(risk?.summary ?? '', risk?.detail ?? '', opts);
  }
  request({ run_id = null, task_id = null, tool, args = {}, cwd = '', summary, snapshot = null } = {}) {
    if (typeof tool !== 'string' || !tool.trim()) throw new CoreError('invalid_approval_tool');
    if (typeof summary !== 'string' || !summary.trim() || summary.length > 1000) throw new CoreError('invalid_approval_summary');
    const id = randomUUID();
    const argsJson = JSON.stringify(args);
    const argsHash = hashArgs(args);
    const snapshotJson = snapshot ? JSON.stringify(snapshot) : '';
    const now = new Date().toISOString();
    this.db.prepare('INSERT INTO approvals(id,run_id,task_id,tool,args_json,args_hash,cwd,summary,status,decision_note,created_at,decided_at,snapshot_json,notified_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,NULL,?,NULL)').run(
      id, run_id, task_id, tool.trim(), argsJson, argsHash, String(cwd ?? ''), summary.trim(), 'pending', '', now, snapshotJson,
    );
    this.core.record('approval.requested', { approval_id: id, run_id, task_id, tool: tool.trim(), summary: summary.trim() });
    this.core.emitStateFact?.('approval.state_changed', { approval_id: id, status: 'pending', run_id, task_id });
    this.core.emitActivityEvent?.({
      dedupe_key: `approval:${id}:requested`,
      source: 'approvals',
      source_id: id,
      category: 'attention',
      status: 'pending_user',
      title: summary.trim(),
      summary: `等待确认工具：${tool.trim()}`,
      occurred_at: now,
      meta: { tool: tool.trim(), run_id, task_id },
    });
    this.core.notify();
    return this.get(id);
  }
  get(id) {
    const row = this.db.prepare('SELECT * FROM approvals WHERE id=?').get(id);
    if (!row) throw new CoreError('approval_not_found', 404);
    return {
      ...row,
      args: JSON.parse(row.args_json),
      snapshot: row.snapshot_json ? JSON.parse(row.snapshot_json) : null,
    };
  }
  list({ status = 'pending' } = {}) {
    const rows = status === 'all'
      ? this.db.prepare('SELECT * FROM approvals ORDER BY created_at DESC').all()
      : this.db.prepare('SELECT * FROM approvals WHERE status=? ORDER BY created_at ASC').all(status);
    return rows.map(r => ({
      ...r,
      args: JSON.parse(r.args_json),
      snapshot: r.snapshot_json ? JSON.parse(r.snapshot_json) : null,
    }));
  }
  decide(id, { decision, note = '', wake = true } = {}) {
    if (!['approved', 'denied'].includes(decision)) throw new CoreError('invalid_approval_decision');
    const existing = this.get(id);
    if (existing.status !== 'pending') throw new CoreError('approval_not_pending', 409);
    const now = new Date().toISOString();
    const cleanNote = typeof note === 'string' ? note.slice(0, 1000) : '';
    const initialNotifiedAt = wake ? null : now;
    const res = this.db.prepare("UPDATE approvals SET status=?,decision_note=?,decided_at=?,notified_at=? WHERE id=? AND status='pending'").run(decision, cleanNote, now, initialNotifiedAt, id);
    if (!res.changes) throw new CoreError('approval_not_pending', 409);
    const updated = this.get(id);
    this.core.record('approval.decided', { approval_id: id, decision, tool: updated.tool, task_id: updated.task_id });
    this.core.emitStateFact?.('approval.state_changed', {
      approval_id: id,
      status: updated.status,
      run_id: updated.run_id ?? null,
      task_id: updated.task_id ?? null,
    });
    this.core.emitActivityEvent?.({
      dedupe_key: `approval:${id}:${decision}`,
      source: 'approvals',
      source_id: id,
      category: 'attention',
      status: decision === 'approved' ? 'completed' : 'cancelled',
      title: updated.summary,
      summary: decision === 'approved' ? '已批准' : (cleanNote ? `已拒绝：${cleanNote}` : '已拒绝'),
      occurred_at: now,
      meta: { decision, tool: updated.tool, run_id: updated.run_id ?? null, task_id: updated.task_id ?? null },
    });
    if (wake) {
      this._deliverDecision(updated);
      return this.get(id);
    }
    this.core.notify();
    return updated;
  }
  _deliverDecision(record) {
    if (!record || !['approved', 'denied'].includes(record.status) || record.notified_at) return false;
    const eventId = `approval_${record.id.replace(/[^a-zA-Z0-9_-]/g, '')}`.slice(0, 80);
    this.core.postEvent({
      id: eventId,
      source: 'approvals',
      payload: {
        type: 'approval.decided',
        approval_id: record.id,
        decision: record.status,
        note: record.decision_note ?? '',
        tool: record.tool,
        args_hash: record.args_hash,
        run_id: record.run_id,
        task_id: record.task_id,
      },
    });
    this.db.prepare('UPDATE approvals SET notified_at=? WHERE id=? AND notified_at IS NULL').run(new Date().toISOString(), record.id);
    return true;
  }
  flushPendingDecisions() {
    const rows = this.db.prepare(
      "SELECT * FROM approvals WHERE status IN ('approved','denied') AND notified_at IS NULL ORDER BY decided_at ASC",
    ).all();
    let delivered = 0;
    for (const row of rows) {
      try {
        if (this._deliverDecision(row)) delivered += 1;
      } catch (err) {
        console.error(JSON.stringify({ event: 'approvals.decision_retry_failed', approval_id: row.id, code: err?.code ?? err?.message }));
      }
    }
    return delivered;
  }
  consume(id, expectedArgsHash) {
    const existing = this.get(id);
    if (existing.status !== 'approved') throw new CoreError('approval_not_approved', 409);
    if (expectedArgsHash && existing.args_hash !== expectedArgsHash) throw new CoreError('approval_snapshot_mismatch', 409);
    const res = this.db.prepare("UPDATE approvals SET status='consumed' WHERE id=? AND status='approved'").run(id);
    if (!res.changes) throw new CoreError('approval_already_consumed', 409);
    return this.get(id);
  }
  contextSummary() {
    const pending = this.list({ status: 'pending' }).slice(0, 10);
    if (!pending.length) return '';
    const lines = ['## Pending User Requests (`pending_user_requests`)', APPROVAL_GUIDANCE];
    for (const a of pending) {
      const cwd = sanitizeVisibleDetail(a.cwd);
      const detail = sanitizeVisibleDetail(typeof a.args?.command === 'string' ? a.args.command : JSON.stringify(a.args)).slice(0, 400);
      lines.push(`- request_id=${a.id} | tool=${a.tool} | summary=${a.summary} | cwd=${cwd} | detail=${detail}`);
    }
    return lines.join('\n');
  }
  stateSnapshot() {
    const pending = this.list({ status: 'pending' }).map(a => ({
      id: a.id,
      run_id: a.run_id ?? null,
      task_id: a.task_id ?? null,
      tool: a.tool,
      summary: a.summary,
      created_at: a.created_at,
    }));
    return { pending };
  }
  activityItems() {
    return this.list({ status: 'pending' }).map(a => ({
      id: `approvals:${a.id}`,
      source: 'approvals',
      source_id: a.id,
      category: 'attention',
      bucket: 'attention',
      status: 'pending_user',
      title: a.summary,
      summary: sanitizeVisibleDetail(typeof a.args?.command === 'string' ? a.args.command : `${a.tool}`).slice(0, 300),
      created_at: a.created_at,
      updated_at: a.created_at,
      occurred_at: a.created_at,
      meta: { tool: a.tool, run_id: a.run_id ?? null, task_id: a.task_id ?? null },
      actions: [
        { id: 'approve', label: '批准' },
        { id: 'deny', label: '拒绝', danger: true },
      ],
    }));
  }
  close() { this.db.close(); }
}

export function attachApprovals(core, gateway) {
  const store = new ApprovalStore(core);
  const cleanups = [
    () => store.close(),
    core.registerStateProvider?.('approvals', () => store.stateSnapshot()),
    core.registerActivityProvider?.('approvals', () => store.activityItems()),
    core.registerActivityAction?.('approvals', ({ sourceId, action, payload }) => {
      if (action === 'approve') return store.decide(sourceId, { decision: 'approved', note: payload?.note ?? '', wake: true });
      if (action === 'deny') return store.decide(sourceId, { decision: 'denied', note: payload?.note ?? '', wake: true });
      throw new CoreError('invalid_activity_action');
    }),
    core.registerContext('approvals', () => store.contextSummary()),
    core.registerTool({
      name: 'request_user_input',
      description: 'Resolve an open pending approval in `pending_user_requests` based on the user\'s natural-language reply.',
      parameters: {
        type: 'object',
        properties: {
          operation: { type: 'string', enum: ['resolve'], description: 'Use "resolve" to record the user\'s approval or denial.' },
          request_id: { type: 'string', description: 'ID of the pending request from `pending_user_requests`.' },
          decision: { type: 'string', enum: ['approved', 'denied'], description: '"approved" only for clear consent to the unchanged action; "denied" for rejection or scope changes.' },
          note: { type: 'string', description: 'Optional user reason, constraints, or revised scope.' },
        },
        required: ['operation', 'request_id', 'decision'],
        additionalProperties: false,
      },
      execute: ({ operation, request_id, decision, note }) => {
        if (operation !== 'resolve') throw new CoreError('invalid_operation');
        const updated = store.decide(request_id, { decision, note: note ?? '', wake: true });
        return {
          ok: true,
          request_id: updated.id,
          decision: updated.status,
          next_step: 'Finish this reply briefly. The original suspended action resumes separately; do not execute it again here.',
        };
      },
    }),
  ];
  if (gateway?.registerRoute) {
    cleanups.push(
      gateway.registerRoute({ method: 'GET', path: '/api/v1/approvals', handler: ({ url }) => ({ items: store.list({ status: url.searchParams.get('status') ?? 'pending' }) }) }),
      gateway.registerRoute({ method: 'POST', path: /^\/api\/v1\/approvals\/([a-zA-Z0-9_-]{1,80})\/decide$/, handler: ({ match, body }) => store.decide(match[1], body) }),
      gateway.registerRoute({ method: 'GET', path: '/api/v1/permission', handler: () => ({ mode: store.permissionMode() }) }),
      gateway.registerRoute({ method: 'POST', path: '/api/v1/permission', handler: ({ body }) => store.setPermissionMode(body?.mode) }),
    );
  }
  return { store, dispose() { for (const off of cleanups.reverse()) off?.(); } };
}
