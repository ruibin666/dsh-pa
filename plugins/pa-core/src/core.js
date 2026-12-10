import { DatabaseSync } from 'node:sqlite';
import { constants, mkdirSync, readFileSync, writeFileSync, renameSync, openSync, closeSync, existsSync, appendFileSync, realpathSync, statSync, fstatSync, readSync } from 'node:fs';
import { basename, extname, resolve, relative, join, sep } from 'node:path';
import { homedir } from 'node:os';
import { randomUUID, createHash } from 'node:crypto';

const DELIVERY_MEDIA_TYPES = {
  txt: 'text/plain', md: 'text/markdown', csv: 'text/csv', json: 'application/json', pdf: 'application/pdf',
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', zip: 'application/zip',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};

export class CoreError extends Error {
  constructor(code, status = 400) { super(code); this.code = code; this.status = status; }
}
export function atomicJson(path, value) {
  const tmp = `${path}.${process.pid}.tmp`;
  writeFileSync(tmp, JSON.stringify(value, null, 2) + '\n', { mode: 0o600 });
  renameSync(tmp, path);
}
function database(path) {
  closeSync(openSync(path, 'a', 0o600));
  const db = new DatabaseSync(path);
  db.exec('PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON;');
  return db;
}
const identifier = value => typeof value === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(value);
function normalizeQuote(raw) {
  if (raw === undefined || raw === null) return null;
  if (typeof raw !== 'object' || Array.isArray(raw)) throw new CoreError('invalid_quote');
  const messageId = typeof raw.message_id === 'string' ? raw.message_id.trim() : '';
  if (!messageId || messageId.length > 200 || (raw.role !== 'user' && raw.role !== 'assistant') || typeof raw.text !== 'string') {
    throw new CoreError('invalid_quote');
  }
  return { message_id: messageId, role: raw.role, text: raw.text.trim().slice(0, 600) };
}
function receiptStateOf(status, errorCode) {
  if (status === 'pending') return 'queued';
  if (status === 'running') return 'processing';
  if (status === 'completed') return errorCode === 'outbox_pending' ? 'delivering' : 'delivered';
  if (status === 'unconfirmed') return 'unconfirmed';
  return 'failed';
}

// Derived from the archived identity, Inbox/Run/Outbox and SQLite execution-lock mechanisms.
export class Core {
  constructor({ home, accountId = 'default', botId = 'main' } = {}) {
    if (!identifier(accountId) || !identifier(botId)) throw new CoreError('invalid_owner');
    this.home = resolve(home ?? process.env.DS_DOT_HOME ?? join(homedir(), '.ds-dot'));
    this.accountId = accountId; this.botId = botId;
    this.accountDir = join(this.home, 'accounts', accountId);
    this.botDir = join(this.accountDir, 'bots', botId);
    this.sessionDir = join(this.botDir, 'sessions');
    this.attachmentDir = join(this.accountDir, 'attachments');
    this.tools = new Map(); this.contexts = new Map(); this.searchProviders = new Map(); this.listeners = new Set();
    this.instanceId = randomUUID();
    this.stateProviders = new Map();
    this.stateFactListeners = new Set();
    this.activityProviders = new Map();
    this.activityActions = new Map();
    this.activityEventListeners = new Set();
    this.activityChangeListeners = new Set();
    for (const p of [this.sessionDir, this.attachmentDir, join(this.home, 'identity'), join(this.home, 'runtime')]) mkdirSync(p, { recursive: true, mode: 0o700 });
    this.lock = database(join(this.botDir, 'writer-lock.sqlite3'));
    this.lock.exec('PRAGMA busy_timeout=0');
    try { this.lock.exec('BEGIN IMMEDIATE'); }
    catch (error) { this.lock.close(); throw new CoreError(error.errcode === 5 ? 'writer_already_active' : 'writer_lock_failed', 409); }
    try {
      this.identity = database(join(this.home, 'identity', 'identity.sqlite3'));
      this.identity.exec(`CREATE TABLE IF NOT EXISTS accounts(id TEXT PRIMARY KEY, name TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS bots(id TEXT NOT NULL, account_id TEXT NOT NULL REFERENCES accounts(id), session_id TEXT NOT NULL, PRIMARY KEY(account_id,id));`);
      this.identity.prepare('INSERT OR IGNORE INTO accounts VALUES(?,?)').run(accountId, accountId);
      this.identity.prepare('INSERT OR IGNORE INTO bots VALUES(?,?,?)').run(botId, accountId, randomUUID());
      this.sessionId = this.identity.prepare('SELECT session_id FROM bots WHERE account_id=? AND id=?').get(accountId, botId).session_id;
      const profile = join(this.botDir, 'profile.json');
      if (!existsSync(profile)) atomicJson(profile, { name: 'Dot', session: `sessions/${this.sessionId}.jsonl` });
      try {
        this._paused = Boolean(JSON.parse(readFileSync(profile, 'utf8'))?.paused);
      } catch {
        this._paused = false;
      }
      this.db = database(join(this.botDir, 'ledger.sqlite3'));
      this.db.exec(`PRAGMA journal_mode=WAL;
        CREATE TABLE IF NOT EXISTS inbox(id TEXT PRIMARY KEY, seq INTEGER NOT NULL UNIQUE, source TEXT NOT NULL, payload TEXT NOT NULL, created_at TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS runs(id TEXT PRIMARY KEY, event_id TEXT NOT NULL UNIQUE REFERENCES inbox(id), session_id TEXT NOT NULL,
          status TEXT NOT NULL CHECK(status IN ('pending','running','completed','failed','unconfirmed')), error_code TEXT, created_at TEXT NOT NULL, finished_at TEXT,
          dispatch_mode TEXT NOT NULL DEFAULT 'immediate' CHECK(dispatch_mode IN ('immediate','batch','buffered')), eligible_at TEXT, window_id TEXT, merged_into TEXT);
        CREATE UNIQUE INDEX IF NOT EXISTS active_run ON runs(session_id) WHERE status='running';
        CREATE TABLE IF NOT EXISTS outbox(seq INTEGER PRIMARY KEY AUTOINCREMENT, run_id TEXT NOT NULL REFERENCES runs(id), kind TEXT NOT NULL DEFAULT 'final' CHECK(kind IN ('holding','final')), text TEXT NOT NULL, created_at TEXT NOT NULL, UNIQUE(run_id,kind));
        CREATE TABLE IF NOT EXISTS messages(seq INTEGER PRIMARY KEY AUTOINCREMENT, event_id TEXT NOT NULL REFERENCES inbox(id), run_id TEXT NOT NULL REFERENCES runs(id), role TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'final', content TEXT NOT NULL, attachments TEXT NOT NULL DEFAULT '[]', quote TEXT, created_at TEXT NOT NULL, UNIQUE(run_id,role,kind));
        CREATE TABLE IF NOT EXISTS message_reactions(message_id TEXT NOT NULL, emoji TEXT NOT NULL, sender TEXT NOT NULL CHECK(sender IN ('user','bot')), created_at TEXT NOT NULL, PRIMARY KEY(message_id,emoji,sender));
        CREATE INDEX IF NOT EXISTS message_reactions_msg ON message_reactions(message_id);
        CREATE TABLE IF NOT EXISTS work_observations(seq INTEGER PRIMARY KEY AUTOINCREMENT, run_id TEXT NOT NULL REFERENCES runs(id), call_id TEXT NOT NULL, tool TEXT NOT NULL, args_summary TEXT NOT NULL DEFAULT '', excerpt TEXT NOT NULL DEFAULT '', is_error INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, UNIQUE(run_id,call_id));
        CREATE INDEX IF NOT EXISTS work_observations_run ON work_observations(run_id, seq);
        CREATE TABLE IF NOT EXISTS events(seq INTEGER PRIMARY KEY AUTOINCREMENT, type TEXT NOT NULL, data TEXT NOT NULL);`);
      this.migrateOutboxKinds();
      this.transaction(() => {
        for (const r of this.db.prepare("SELECT id, event_id FROM runs WHERE status='running'").all()) {
          this.db.prepare("UPDATE runs SET status='unconfirmed',error_code='process_interrupted',finished_at=? WHERE id=?").run(new Date().toISOString(), r.id);
          this.record('run.failed', { event_id: r.event_id, run_id: r.id, status: 'unconfirmed', receipt_state: 'unconfirmed', error: 'process_interrupted' });
        }
      });
      this.projectHistory();
    } catch (error) { this.close(); throw error; }
  }
  migrateOutboxKinds() {
    const outboxCols = this.db.prepare('PRAGMA table_info(outbox)').all().map(c => c.name);
    if (!outboxCols.includes('kind')) {
      this.transaction(() => {
        this.db.exec(`ALTER TABLE outbox RENAME TO outbox_v1;
          CREATE TABLE outbox(seq INTEGER PRIMARY KEY AUTOINCREMENT, run_id TEXT NOT NULL REFERENCES runs(id), kind TEXT NOT NULL DEFAULT 'final' CHECK(kind IN ('holding','final')), text TEXT NOT NULL, created_at TEXT NOT NULL, UNIQUE(run_id,kind));
          INSERT INTO outbox(seq,run_id,kind,text,created_at) SELECT seq,run_id,'final',text,created_at FROM outbox_v1;
          DROP TABLE outbox_v1;`);
      });
    }
    const msgCols = this.db.prepare('PRAGMA table_info(messages)').all().map(c => c.name);
    if (!msgCols.includes('kind')) {
      this.transaction(() => {
        this.db.exec(`ALTER TABLE messages RENAME TO messages_v1;
          CREATE TABLE messages(seq INTEGER PRIMARY KEY AUTOINCREMENT, event_id TEXT NOT NULL REFERENCES inbox(id), run_id TEXT NOT NULL REFERENCES runs(id), role TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'final', content TEXT NOT NULL, attachments TEXT NOT NULL DEFAULT '[]', quote TEXT, created_at TEXT NOT NULL, UNIQUE(run_id,role,kind));
          INSERT INTO messages(seq,event_id,run_id,role,kind,content,attachments,created_at) SELECT seq,event_id,run_id,role,'final',content,attachments,created_at FROM messages_v1;
          DROP TABLE messages_v1;`);
      });
    } else if (!msgCols.includes('quote')) {
      this.db.exec('ALTER TABLE messages ADD COLUMN quote TEXT;');
    }
    const runCols = this.db.prepare('PRAGMA table_info(runs)').all().map(c => c.name);
    if (!runCols.includes('dispatch_mode')) this.db.exec("ALTER TABLE runs ADD COLUMN dispatch_mode TEXT NOT NULL DEFAULT 'immediate';");
    if (!runCols.includes('eligible_at')) this.db.exec('ALTER TABLE runs ADD COLUMN eligible_at TEXT;');
    if (!runCols.includes('window_id')) this.db.exec('ALTER TABLE runs ADD COLUMN window_id TEXT;');
    if (!runCols.includes('merged_into')) this.db.exec('ALTER TABLE runs ADD COLUMN merged_into TEXT;');
  }
  quickResponseTimeoutMs() {
    const profile = JSON.parse(readFileSync(join(this.botDir, 'profile.json'), 'utf8'));
    const value = profile.runtimePreferences?.quickResponseTimeoutMs ?? profile.quickResponseTimeoutMs;
    return typeof value === 'number' && Number.isFinite(value) && value >= 0
      ? Math.floor(value)
      : undefined;
  }
  runtimePreferences() {
    const profile = JSON.parse(readFileSync(join(this.botDir, 'profile.json'), 'utf8'));
    const prefs = profile.runtimePreferences && typeof profile.runtimePreferences === 'object' ? profile.runtimePreferences : {};
    const autoHandoffMs = typeof prefs.autoHandoffMs === 'number' && Number.isFinite(prefs.autoHandoffMs) && prefs.autoHandoffMs >= 0
      ? Math.floor(prefs.autoHandoffMs)
      : 30000;
    const rawQuick = prefs.quickResponseTimeoutMs ?? profile.quickResponseTimeoutMs;
    const quickResponseTimeoutMs = typeof rawQuick === 'number' && Number.isFinite(rawQuick) && rawQuick >= 0
      ? Math.floor(rawQuick)
      : 8000;
    const validEfforts = ['', 'off', 'low', 'medium', 'high', 'max'];
    const taskReasoningEffort = typeof prefs.taskReasoningEffort === 'string' && validEfforts.includes(prefs.taskReasoningEffort)
      ? prefs.taskReasoningEffort
      : '';
    return { autoHandoffMs, quickResponseTimeoutMs, taskReasoningEffort };
  }
  updateRuntimePreferences(patch) {
    const keys = ['autoHandoffMs', 'quickResponseTimeoutMs', 'taskReasoningEffort'];
    const validEfforts = ['', 'off', 'low', 'medium', 'high', 'max'];
    if (!patch || Array.isArray(patch) || typeof patch !== 'object' || Object.keys(patch).some(key => !keys.includes(key))) {
      throw new CoreError('invalid_preferences');
    }
    if (patch.autoHandoffMs !== undefined) {
      const n = patch.autoHandoffMs;
      if (typeof n !== 'number' || !Number.isInteger(n) || (n !== 0 && (n < 5000 || n > 300000))) {
        throw new CoreError('invalid_preferences');
      }
    }
    if (patch.quickResponseTimeoutMs !== undefined) {
      const n = patch.quickResponseTimeoutMs;
      if (typeof n !== 'number' || !Number.isInteger(n) || (n !== 0 && (n < 1000 || n > 30000))) {
        throw new CoreError('invalid_preferences');
      }
    }
    if (patch.taskReasoningEffort !== undefined) {
      if (typeof patch.taskReasoningEffort !== 'string' || !validEfforts.includes(patch.taskReasoningEffort)) {
        throw new CoreError('invalid_preferences');
      }
    }
    const path = join(this.botDir, 'profile.json');
    const profile = JSON.parse(readFileSync(path, 'utf8'));
    const next = { ...this.runtimePreferences(), ...patch };
    atomicJson(path, { ...profile, quickResponseTimeoutMs: next.quickResponseTimeoutMs, runtimePreferences: next });
    return next;
  }
  isPaused() {
    return Boolean(this._paused);
  }
  setPaused(paused) {
    const prev = this._paused;
    const next = Boolean(paused);
    const path = join(this.botDir, 'profile.json');
    const profile = JSON.parse(readFileSync(path, 'utf8'));
    const pausedAt = next ? (profile.paused_at || new Date().toISOString()) : null;
    atomicJson(path, { ...profile, paused: next, paused_at: pausedAt });
    this._paused = next;
    this.emitStateFact('runtime.paused_changed', { paused: next, paused_at: pausedAt });
    if (prev !== next) {
      this.emitActivityEvent({
        source: 'system',
        source_id: next ? 'bot_paused' : 'bot_resumed',
        category: 'system',
        status: next ? 'paused' : 'info',
        title: next ? 'Bot 已暂停' : 'Bot 已启动',
        summary: next ? '自动提醒、主动巡检与新对话已暂停' : '已恢复接收新对话与计划任务',
        meta: { paused: next, paused_at: pausedAt },
      });
    }
    this.notify();
    return { paused: next, paused_at: pausedAt };
  }
  desktopProfile() {
    const profile = JSON.parse(readFileSync(join(this.botDir, 'profile.json'), 'utf8'));
    return { botName: profile.name, avatarUrl: '', botDescription: '', customInstructions: '', accentColor: '', paused: Boolean(profile.paused), ...profile.desktop };
  }
  updateDesktopProfile(patch) {
    const keys = ['botName', 'avatarUrl', 'botDescription', 'customInstructions', 'accentColor'];
    const validAccents = ['', 'blue', 'cyan', 'green', 'lime', 'yellow', 'orange', 'pink', 'magenta', 'purple', 'black'];
    if (!patch || Array.isArray(patch) || typeof patch !== 'object' || Object.entries(patch).some(([key, value]) => !keys.includes(key) || typeof value !== 'string' || value.length > 1048576)) throw new CoreError('invalid_profile');
    if (patch.botName !== undefined && (!patch.botName.trim() || patch.botName.length > 120)) throw new CoreError('invalid_profile');
    if (patch.avatarUrl && !/^(?:https:\/\/|data:image\/(?:png|jpeg|webp|gif);base64,)/.test(patch.avatarUrl)) throw new CoreError('invalid_profile');
    if (patch.accentColor !== undefined && !validAccents.includes(patch.accentColor)) throw new CoreError('invalid_profile');
    const path = join(this.botDir, 'profile.json');
    const profile = JSON.parse(readFileSync(path, 'utf8'));
    const desktop = { ...this.desktopProfile(), ...patch };
    atomicJson(path, { ...profile, name: desktop.botName, desktop });
    return desktop;
  }
  transaction(fn) {
    this.db.exec('BEGIN IMMEDIATE');
    try { const value = fn(); this.db.exec('COMMIT'); return value; }
    catch (error) { this.db.exec('ROLLBACK'); throw error; }
  }
  record(type, data) { this.db.prepare('INSERT INTO events(type,data) VALUES(?,?)').run(type, JSON.stringify(data)); }
  notify() { for (const fn of this.listeners) fn(); }
  subscribe(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  registerTool(tool) {
    if (!identifier(tool.name) || ['send_message', 'finish_quietly'].includes(tool.name) || this.tools.has(tool.name)) throw new CoreError('invalid_or_duplicate_tool');
    this.tools.set(tool.name, tool); return () => this.tools.delete(tool.name);
  }
  registerContext(name, fn) {
    if (this.contexts.has(name)) throw new CoreError('duplicate_context');
    this.contexts.set(name, fn); return () => this.contexts.delete(name);
  }
  registerSearchProvider(kind, fn) {
    if (!identifier(kind) || kind === 'messages' || this.searchProviders.has(kind)) throw new CoreError('invalid_or_duplicate_search_provider');
    this.searchProviders.set(kind, fn); return () => this.searchProviders.delete(kind);
  }
  searchMessages({ query, role, before_seq, after_seq, limit = 10, context = 1 } = {}) {
    const q = typeof query === 'string' ? query.trim() : '';
    if (!q || q.length > 200) throw new CoreError('invalid_search_query');
    if (role !== undefined && role !== 'user' && role !== 'assistant') throw new CoreError('invalid_search_role');
    const maxItems = Math.min(30, Math.max(1, Number.isInteger(limit) ? limit : 10));
    const ctxWindow = Math.min(3, Math.max(0, Number.isInteger(context) ? context : 1));
    const tokens = q.toLowerCase().split(/\s+/).filter(Boolean);
    const all = this.history();
    const matchedIndices = [];
    for (let i = all.length - 1; i >= 0; i--) {
      const m = all[i];
      if (role && m.role !== role) continue;
      if (Number.isInteger(before_seq) && m.seq >= before_seq) continue;
      if (Number.isInteger(after_seq) && m.seq <= after_seq) continue;
      const haystack = `${m.content ?? ''}\n${m.quote?.text ?? ''}`.toLowerCase();
      if (tokens.every(tok => haystack.includes(tok))) matchedIndices.push(i);
    }
    const matches = matchedIndices.slice(0, maxItems).map(idx => {
      const m = all[idx];
      const text = String(m.content ?? '');
      const pos = text.toLowerCase().indexOf(tokens[0]);
      const start = pos >= 0 ? Math.max(0, pos - 60) : 0;
      const snippet = (start > 0 ? '…' : '') + text.slice(start, start + 220) + (start + 220 < text.length ? '…' : '');
      const brief = item => ({ seq: item.seq, role: item.role, kind: item.kind, content: String(item.content ?? '').slice(0, 240), created_at: item.created_at });
      return {
        seq: m.seq,
        event_id: m.event_id,
        role: m.role,
        kind: m.kind,
        content: text,
        snippet,
        created_at: m.created_at,
        ...(m.quote ? { quote: m.quote } : {}),
        ...(ctxWindow > 0 ? {
          context_before: all.slice(Math.max(0, idx - ctxWindow), idx).map(brief),
          context_after: all.slice(idx + 1, idx + 1 + ctxWindow).map(brief),
        } : {}),
      };
    });
    return { query: q, total: matchedIndices.length, matches };
  }
  unifiedSearch({ query, kinds, limit = 10 } = {}) {
    const q = typeof query === 'string' ? query.trim() : '';
    if (!q || q.length > 200) throw new CoreError('invalid_search_query');
    const maxItems = Math.min(30, Math.max(1, Number.isInteger(limit) ? limit : 10));
    const allowedKinds = Array.isArray(kinds) && kinds.length ? new Set(kinds) : null;
    const results = {};
    if (!allowedKinds || allowedKinds.has('messages')) {
      results.messages = this.searchMessages({ query: q, limit: maxItems, context: 0 }).matches;
    }
    for (const [kind, provider] of this.searchProviders.entries()) {
      if (allowedKinds && !allowedKinds.has(kind)) continue;
      results[kind] = provider({ query: q, limit: maxItems }) ?? [];
    }
    return { query: q, results };
  }
  submit({ content = '', client_message_id = randomUUID(), attachment_ids = [], quote, message_source, reply_target }) {
    const normalizedQuote = normalizeQuote(quote);
    if (!identifier(client_message_id) || typeof content !== 'string' || Buffer.byteLength(content) > 32768 || !Array.isArray(attachment_ids) || attachment_ids.length > 8 || attachment_ids.some(id => typeof id !== 'string')) throw new CoreError('invalid_message');
    if (!content.trim() && !attachment_ids.length && !normalizedQuote) throw new CoreError('invalid_message');
    const attachments = attachment_ids.map(id => this.attachment(id));
    const safeMeta = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : undefined);
    const srcMeta = safeMeta(message_source);
    const targetMeta = safeMeta(reply_target);
    const payload = JSON.stringify({
      content,
      attachment_ids,
      ...(normalizedQuote ? { quote: normalizedQuote } : {}),
      ...(srcMeta ? { message_source: srcMeta } : {}),
      ...(targetMeta ? { reply_target: targetMeta } : {}),
    });
    const result = this.transaction(() => {
      const old = this.db.prepare('SELECT payload FROM inbox WHERE id=?').get(client_message_id);
      if (old) {
        if (old.payload !== payload) throw new CoreError('message_id_conflict', 409);
        return this.submission(client_message_id);
      }
      const run = randomUUID(), now = new Date().toISOString();
      this.db.prepare("INSERT INTO inbox SELECT ?,coalesce(max(seq),0)+1,'chat',?,? FROM inbox").run(client_message_id, payload, now);
      this.db.prepare("INSERT INTO runs(id,event_id,session_id,status,error_code,created_at,finished_at,dispatch_mode,eligible_at,window_id,merged_into) VALUES(?,?,?,'pending',NULL,?,NULL,'immediate',NULL,NULL,NULL)").run(run, client_message_id, this.sessionId, now);
      const inserted = this.db.prepare("INSERT INTO messages(event_id,run_id,role,content,attachments,quote,created_at) VALUES(?,?,'user',?,?,?,?)").run(
        client_message_id,
        run,
        content,
        JSON.stringify(attachments),
        normalizedQuote ? JSON.stringify(normalizedQuote) : null,
        now,
      );
      this.record('message.accepted', {
        event_id: client_message_id,
        run_id: run,
        user_message_seq: Number(inserted.lastInsertRowid),
        receipt_state: 'queued',
        ...(normalizedQuote ? { quote: normalizedQuote } : {}),
      });
      return this.submission(client_message_id);
    });
    this.notify(); return result;
  }
  inboxEvent(id) {
    const row = this.db.prepare('SELECT id,seq,source,payload,created_at FROM inbox WHERE id=?').get(id);
    if (!row) return null;
    return { ...row, payload: JSON.parse(row.payload) };
  }
  outboxSince(afterSeq = 0, limit = 100) {
    const safeAfter = Math.max(0, Number(afterSeq) || 0);
    const safeLimit = Math.max(1, Math.min(200, Number(limit) || 100));
    const rows = this.db.prepare(`
      SELECT o.seq, o.run_id, o.kind, o.text, o.created_at,
             r.event_id, i.source AS inbox_source, i.payload AS inbox_payload,
             m.seq AS message_seq, m.attachments AS message_attachments
      FROM outbox o
      JOIN runs r ON r.id = o.run_id
      JOIN inbox i ON i.id = r.event_id
      LEFT JOIN messages m ON m.run_id = o.run_id AND m.role = 'assistant' AND m.kind = o.kind
      WHERE o.seq > ? AND o.kind IN ('holding', 'final')
      ORDER BY o.seq ASC
      LIMIT ?
    `).all(safeAfter, safeLimit);
    return rows.map(row => {
      let inboxPayload = {};
      try { inboxPayload = JSON.parse(row.inbox_payload); } catch {}
      let replyTarget = inboxPayload?.reply_target ?? null;
      if (!replyTarget) {
        const merged = this.db.prepare(`
          SELECT i.payload FROM runs r JOIN inbox i ON i.id = r.event_id
          WHERE r.merged_into = ? ORDER BY i.seq DESC LIMIT 5
        `).all(row.run_id);
        for (const item of merged) {
          try {
            const p = JSON.parse(item.payload);
            if (p?.reply_target) { replyTarget = p.reply_target; break; }
          } catch {}
        }
      }
      let attachments = [];
      try { attachments = JSON.parse(row.message_attachments || '[]'); } catch {}
      return {
        seq: Number(row.seq),
        run_id: row.run_id,
        kind: row.kind,
        event_id: row.event_id,
        message_seq: row.message_seq ? Number(row.message_seq) : null,
        text: row.text,
        attachments,
        source: row.inbox_source,
        message_source: inboxPayload?.message_source ?? null,
        reply_target: replyTarget,
        created_at: row.created_at,
      };
    });
  }
  postEvent({ id = randomUUID(), source, payload, wake = true, dispatch_mode = 'immediate', eligible_at = null, window_id = null }) {
    if (!identifier(id) || !identifier(source) || source === 'chat') throw new CoreError('invalid_event');
    if (!['immediate', 'batch', 'buffered'].includes(dispatch_mode)) throw new CoreError('invalid_dispatch_mode');
    if (eligible_at !== null && (typeof eligible_at !== 'string' || !Number.isFinite(Date.parse(eligible_at)))) throw new CoreError('invalid_eligible_at');
    const value = JSON.stringify(payload);
    if (value === undefined) throw new CoreError('invalid_event');
    this.transaction(() => {
      const old = this.db.prepare('SELECT source,payload FROM inbox WHERE id=?').get(id);
      if (old) { if (old.source !== source || old.payload !== value) throw new CoreError('event_conflict', 409); return; }
      const now = new Date().toISOString();
      this.db.prepare('INSERT INTO inbox SELECT ?,coalesce(max(seq),0)+1,?,?,? FROM inbox').run(id, source, value, now);
      if (wake) {
        this.db.prepare("INSERT INTO runs(id,event_id,session_id,status,error_code,created_at,finished_at,dispatch_mode,eligible_at,window_id,merged_into) VALUES(?,?,?,'pending',NULL,?,NULL,?,?,?,NULL)")
          .run(randomUUID(), id, this.sessionId, now, dispatch_mode, eligible_at, window_id);
      }
      this.record('inbox.event', { event_id: id, source, dispatch_mode, ...(eligible_at ? { eligible_at } : {}), ...(window_id ? { window_id } : {}) });
    });
    this.notify(); return id;
  }
  nextEligibleAt() {
    const row = this.db.prepare("SELECT min(eligible_at) AS next_at FROM runs WHERE status='pending' AND eligible_at IS NOT NULL").get();
    return row?.next_at ? String(row.next_at) : null;
  }
  publishedProactiveCountSince(sinceIso) {
    const published = Number(this.db.prepare(
      "SELECT count(*) AS n FROM outbox o JOIN runs r ON r.id=o.run_id JOIN inbox i ON i.id=r.event_id WHERE o.kind='final' AND i.source!='chat' AND o.created_at>=?",
    ).get(sinceIso)?.n ?? 0);
    const active = Number(this.db.prepare(
      "SELECT count(*) AS n FROM runs r JOIN inbox i ON i.id=r.event_id WHERE i.source!='chat' AND r.status IN ('pending','running') AND r.merged_into IS NULL",
    ).get()?.n ?? 0);
    return published + active;
  }
  claim(nowIso = new Date().toISOString()) {
    const claimed = this.transaction(() => {
      if (this.db.prepare("SELECT 1 FROM runs WHERE status='running'").get()) return null;
      const row = this.db.prepare(
        "SELECT r.*,i.source,i.payload,i.seq AS inbox_seq FROM runs r JOIN inbox i ON i.id=r.event_id WHERE r.status='pending' AND (r.eligible_at IS NULL OR r.eligible_at<=?) ORDER BY i.seq LIMIT 1",
      ).get(nowIso);
      if (!row) return null;
      this.db.prepare("UPDATE runs SET status='running' WHERE id=?").run(row.id);

      // Coalesce sibling pending events:
      // 1) Consecutive pending chat messages (user burst while busy or queued) -> up to 10
      // 2) Eligible buffered events sharing the same window_id (cross-source) -> up to 30
      let siblings = [];
      if (row.source === 'chat') {
        siblings = this.db.prepare(
          "SELECT r.*,i.source,i.payload,i.seq AS inbox_seq FROM runs r JOIN inbox i ON i.id=r.event_id WHERE r.status='pending' AND r.id!=? AND i.source='chat' AND (r.eligible_at IS NULL OR r.eligible_at<=?) ORDER BY i.seq LIMIT 9",
        ).all(row.id, nowIso);
      } else if (row.dispatch_mode === 'buffered' && row.window_id) {
        siblings = this.db.prepare(
          "SELECT r.*,i.source,i.payload,i.seq AS inbox_seq FROM runs r JOIN inbox i ON i.id=r.event_id WHERE r.status='pending' AND r.id!=? AND r.dispatch_mode='buffered' AND r.window_id=? AND (r.eligible_at IS NULL OR r.eligible_at<=?) ORDER BY i.seq LIMIT 29",
        ).all(row.id, row.window_id, nowIso);
      }
      if (siblings.length) {
        const mergeStmt = this.db.prepare("UPDATE runs SET status='completed', merged_into=?, finished_at=? WHERE id=?");
        for (const sib of siblings) mergeStmt.run(row.id, nowIso, sib.id);
      }
      const batched_events = [row, ...siblings].map(item => ({
        run_id: item.id,
        event_id: item.event_id,
        source: item.source,
        dispatch_mode: item.dispatch_mode,
        window_id: item.window_id,
        created_at: item.created_at,
        payload: JSON.parse(item.payload),
      }));
      const max_inbox_seq = Math.max(Number(row.inbox_seq ?? 0), ...siblings.map(s => Number(s.inbox_seq ?? 0)));
      return { ...row, payload: JSON.parse(row.payload), batched_events, max_inbox_seq };
    });
    if (claimed) {
      this.emitStateFact('run.started', { run_id: claimed.id, event_id: claimed.event_id, source: claimed.source });
      this.notify();
    }
    return claimed;
  }
  publishHolding(runId, text) {
    if (typeof text !== 'string' || !text.trim() || Buffer.byteLength(text) > 262144) throw new CoreError('invalid_public_message');
    const published = this.transaction(() => {
      const r = this.db.prepare('SELECT * FROM runs WHERE id=?').get(runId);
      if (r?.status !== 'running') return false;
      if (this.db.prepare("SELECT 1 FROM outbox WHERE run_id=? AND kind='holding'").get(runId)) return false;
      const now = new Date().toISOString();
      this.db.prepare("INSERT INTO outbox(run_id,kind,text,created_at) VALUES(?,'holding',?,?)").run(runId, text, now);
      this.db.prepare("INSERT INTO messages(event_id,run_id,role,kind,content,created_at) VALUES(?,?,'assistant','holding',?,?)").run(r.event_id, runId, text, now);
      this.record('message.published', { event_id: r.event_id, run_id: runId, kind: 'holding', text });
      return true;
    });
    if (published) { this.projectHistory(); this.notify(); }
    return published;
  }
  publish(runId, text, { attachments = [] } = {}) {
    if (typeof text !== 'string' || !text.trim() || Buffer.byteLength(text) > 262144) throw new CoreError('invalid_public_message');
    if (!Array.isArray(attachments) || attachments.length > 8) throw new CoreError('invalid_attachment');
    const resolvedAttachments = attachments.map(item => this.attachment(typeof item === 'string' ? item : item?.id));
    this.transaction(() => {
      const r = this.db.prepare('SELECT * FROM runs WHERE id=?').get(runId);
      if (r?.status === 'completed') {
        if (this.db.prepare("SELECT text FROM outbox WHERE run_id=? AND kind='final'").get(runId)?.text !== text) throw new CoreError('publication_conflict', 409);
        return;
      }
      if (r?.status !== 'running') throw new CoreError('run_not_running', 409);
      const now = new Date().toISOString();
      this.db.prepare("INSERT INTO outbox(run_id,kind,text,created_at) VALUES(?,'final',?,?)").run(runId, text, now);
      const inserted = this.db.prepare("INSERT INTO messages(event_id,run_id,role,kind,content,attachments,created_at) VALUES(?,?,'assistant','final',?,?,?)").run(r.event_id, runId, text, JSON.stringify(resolvedAttachments), now);
      this.db.prepare("UPDATE runs SET status='completed',error_code='outbox_pending',finished_at=? WHERE id=?").run(now, runId);
      this.record('message.published', {
        event_id: r.event_id,
        run_id: runId,
        kind: 'final',
        text,
        assistant_message_seq: Number(inserted.lastInsertRowid),
        receipt_state: 'delivered',
        ...(resolvedAttachments.length ? { attachments: resolvedAttachments } : {}),
      });
    });
    this.projectHistory();
    this.emitStateFact('core.runs_changed', { run_id: runId, status: 'completed', kind: 'final' });
    this.notify();
  }
  completeQuietly(runId, reason = '') {
    // The caller journals the reason privately; public records contain only identities.
    this.transaction(() => {
      const r = this.db.prepare('SELECT * FROM runs WHERE id=?').get(runId);
      if (this.db.prepare("SELECT 1 FROM outbox WHERE run_id=? AND kind='final'").get(runId)) throw new CoreError('publication_conflict', 409);
      if (r?.status === 'completed') return;
      if (r?.status !== 'running') throw new CoreError('run_not_running', 409);
      this.db.prepare("UPDATE runs SET status='completed',finished_at=? WHERE id=?").run(new Date().toISOString(), runId);
      this.record('run.completed_quietly', { event_id: r.event_id, run_id: runId });
    });
    this.projectHistory();
    this.emitStateFact('core.runs_changed', { run_id: runId, status: 'completed', kind: 'quiet' });
    this.notify();
  }
  fail(runId, code, uncertain = false) {
    this.transaction(() => {
      const status = uncertain ? 'unconfirmed' : 'failed';
      const r = this.db.prepare('SELECT event_id FROM runs WHERE id=?').get(runId);
      const result = this.db.prepare("UPDATE runs SET status=?,error_code=?,finished_at=? WHERE id=? AND status='running'").run(status, code, new Date().toISOString(), runId);
      if (result.changes) {
        this.record('run.failed', { event_id: r?.event_id ?? null, run_id: runId, status, receipt_state: status, error: code });
      }
    });
    this.projectHistory();
    this.emitStateFact('core.runs_changed', { run_id: runId, status: uncertain ? 'unconfirmed' : 'failed', error_code: code });
    this.notify();
  }
  registerStateProvider(name, fn) {
    if (typeof name !== 'string' || !name.trim() || typeof fn !== 'function') throw new CoreError('invalid_state_provider');
    this.stateProviders.set(name, fn);
    return () => { if (this.stateProviders.get(name) === fn) this.stateProviders.delete(name); };
  }
  onStateFact(fn) {
    if (typeof fn !== 'function') return () => {};
    this.stateFactListeners.add(fn);
    return () => this.stateFactListeners.delete(fn);
  }
  emitStateFact(type, payload = {}) {
    if (!this.stateFactListeners.size) return;
    const fact = {
      type,
      instance_id: this.instanceId,
      account_id: this.accountId,
      bot_id: this.botId,
      ts: new Date().toISOString(),
      ...payload,
    };
    for (const fn of this.stateFactListeners) {
      try { fn(fact); } catch {}
    }
  }
  registerActivityProvider(source, fn) {
    if (!identifier(source) || typeof fn !== 'function') throw new CoreError('invalid_activity_provider');
    this.activityProviders.set(source, fn);
    return () => { if (this.activityProviders.get(source) === fn) this.activityProviders.delete(source); };
  }
  registerActivityAction(source, fn) {
    if (!identifier(source) || typeof fn !== 'function') throw new CoreError('invalid_activity_action');
    this.activityActions.set(source, fn);
    return () => { if (this.activityActions.get(source) === fn) this.activityActions.delete(source); };
  }
  onActivityEvent(fn) {
    if (typeof fn !== 'function') return () => {};
    this.activityEventListeners.add(fn);
    return () => this.activityEventListeners.delete(fn);
  }
  onActivityChanged(fn) {
    if (typeof fn !== 'function') return () => {};
    this.activityChangeListeners.add(fn);
    return () => this.activityChangeListeners.delete(fn);
  }
  emitActivityEvent(event) {
    if (!event || typeof event !== 'object' || !this.activityEventListeners.size) return;
    const payload = {
      occurred_at: new Date().toISOString(),
      ...event,
    };
    for (const fn of this.activityEventListeners) {
      try { fn(payload); } catch {}
    }
  }
  notifyActivityChanged(hint = {}) {
    if (!this.activityChangeListeners.size) return;
    const payload = {
      ts: new Date().toISOString(),
      ...hint,
    };
    for (const fn of this.activityChangeListeners) {
      try { fn(payload); } catch {}
    }
  }
  foregroundRunsFact(nowIso = new Date().toISOString()) {
    const running = this.db.prepare(
      "SELECT r.id AS run_id, r.event_id, i.source, r.created_at FROM runs r JOIN inbox i ON i.id=r.event_id WHERE r.status='running' LIMIT 1",
    ).get() ?? null;
    const eligiblePendingRow = this.db.prepare(
      "SELECT count(*) AS cnt FROM runs WHERE status='pending' AND (eligible_at IS NULL OR eligible_at<=?)",
    ).get(nowIso);
    const nextEligibleRow = this.db.prepare(
      "SELECT min(eligible_at) AS next_at FROM runs WHERE status='pending' AND eligible_at IS NOT NULL AND eligible_at>?",
    ).get(nowIso);
    const unconfirmed = this.db.prepare(
      "SELECT r.id AS run_id, r.event_id, i.source, r.error_code, r.finished_at FROM runs r JOIN inbox i ON i.id=r.event_id WHERE r.status='unconfirmed' AND r.merged_into IS NULL ORDER BY r.finished_at DESC LIMIT 10",
    ).all();
    const recentOutcomes = this.db.prepare(
      "SELECT r.id AS run_id, r.event_id, i.source, r.status, r.error_code, r.finished_at FROM runs r JOIN inbox i ON i.id=r.event_id WHERE r.status IN ('completed','failed','unconfirmed') AND r.merged_into IS NULL ORDER BY r.finished_at DESC LIMIT 12",
    ).all();
    return {
      running,
      eligible_pending_count: Number(eligiblePendingRow?.cnt ?? 0),
      next_eligible_at: nextEligibleRow?.next_at ?? null,
      unconfirmed,
      recent_outcomes: recentOutcomes,
    };
  }
  typingState() {
    const row = this.db.prepare("SELECT r.id AS run_id, r.event_id, i.source FROM runs r JOIN inbox i ON i.id=r.event_id WHERE r.status='running' LIMIT 1").get();
    return row
      ? { active: true, run_id: row.run_id, event_id: row.event_id, source: row.source }
      : { active: false, run_id: null, event_id: null, source: null };
  }
  reactionsFor(messageId) {
    return this.db
      .prepare('SELECT emoji, sender, created_at FROM message_reactions WHERE message_id=? ORDER BY created_at ASC')
      .all(String(messageId))
      .map(row => ({ emoji: String(row.emoji), sender: String(row.sender), created_at: String(row.created_at) }));
  }
  reactionsMap() {
    const map = new Map();
    for (const row of this.db.prepare('SELECT message_id, emoji, sender, created_at FROM message_reactions ORDER BY created_at ASC').all()) {
      const id = String(row.message_id);
      if (!map.has(id)) map.set(id, []);
      map.get(id).push({ emoji: String(row.emoji), sender: String(row.sender), created_at: String(row.created_at) });
    }
    return map;
  }
  toggleReaction({ message_id, emoji, sender = 'user' } = {}) {
    const messageId = typeof message_id === 'string' ? message_id.trim() : '';
    const emojiValue = typeof emoji === 'string' ? emoji.trim() : '';
    if (!messageId || messageId.length > 200 || !emojiValue || emojiValue.length > 32 || (sender !== 'user' && sender !== 'bot')) {
      throw new CoreError('invalid_reaction');
    }
    const result = this.transaction(() => {
      const exists = this.db.prepare('SELECT 1 FROM message_reactions WHERE message_id=? AND emoji=? AND sender=?').get(messageId, emojiValue, sender);
      let active;
      if (exists) {
        this.db.prepare('DELETE FROM message_reactions WHERE message_id=? AND emoji=? AND sender=?').run(messageId, emojiValue, sender);
        active = false;
      } else {
        this.db.prepare('INSERT INTO message_reactions(message_id,emoji,sender,created_at) VALUES(?,?,?,?)').run(messageId, emojiValue, sender, new Date().toISOString());
        active = true;
      }
      const reactions = this.reactionsFor(messageId);
      this.record('message.reaction', { message_id: messageId, emoji: emojiValue, sender, active, reactions });
      return { message_id: messageId, active, reactions };
    });
    this.notify();
    return result;
  }
  submission(id) {
    const raw = this.db.prepare('SELECT id AS run_id,event_id,status,error_code,session_id,created_at,finished_at,merged_into FROM runs WHERE event_id=?').get(id);
    if (!raw) throw new CoreError('submission_not_found', 404);
    const effective = raw.merged_into
      ? (this.db.prepare('SELECT id AS run_id,status,error_code,session_id,finished_at FROM runs WHERE id=?').get(raw.merged_into) ?? raw)
      : raw;
    const row = {
      run_id: effective.run_id,
      event_id: raw.event_id,
      status: effective.status,
      error_code: effective.error_code,
      session_id: effective.session_id,
      created_at: raw.created_at,
      finished_at: effective.finished_at,
    };
    const reply = this.db.prepare("SELECT text FROM outbox WHERE run_id=? AND kind='final'").get(row.run_id);
    const holding = this.db.prepare("SELECT text FROM outbox WHERE run_id=? AND kind='holding'").get(row.run_id);
    const userMsg = this.db.prepare("SELECT seq FROM messages WHERE event_id=? AND role='user' LIMIT 1").get(raw.event_id);
    const finalMsg = this.db.prepare("SELECT seq, attachments FROM messages WHERE run_id=? AND role='assistant' AND kind='final'").get(row.run_id);
    const attachments = finalMsg ? JSON.parse(finalMsg.attachments) : [];
    return {
      ...row,
      receipt_state: receiptStateOf(row.status, row.error_code),
      user_message_seq: userMsg ? Number(userMsg.seq) : null,
      assistant_message_seq: finalMsg ? Number(finalMsg.seq) : null,
      ...(holding ? { holding_text: holding.text } : {}),
      ...(reply ? { text: reply.text } : {}),
      ...(attachments.length ? { attachments } : {}),
    };
  }
  _formatMessages(rows) {
    const reactionsByMsg = this.reactionsMap();
    return rows.map(row => {
      const { run_status, run_error_code, quote, attachments, ...rest } = row;
      const msg = { ...rest, attachments: JSON.parse(attachments) };
      if (quote) msg.quote = JSON.parse(quote);
      if (row.role === 'user' && run_status) msg.receipt_state = receiptStateOf(run_status, run_error_code);
      const reactions = reactionsByMsg.get(String(row.seq)) ?? (row.role === 'user' ? reactionsByMsg.get(String(row.event_id)) : undefined);
      if (reactions?.length) msg.reactions = reactions;
      return msg;
    });
  }
  history() {
    return this._formatMessages(
      this.db.prepare('SELECT m.*, r.status AS run_status, r.error_code AS run_error_code FROM messages m JOIN runs r ON r.id=m.run_id ORDER BY m.seq').all(),
    );
  }
  completedHistory({ excludeRunId = null, maxInboxSeq = null } = {}) {
    const clauses = ["coalesce(p.status, r.status)='completed'"];
    const params = [];
    if (excludeRunId) {
      clauses.push('m.run_id!=? AND coalesce(r.merged_into,\'\')!=?');
      params.push(excludeRunId, excludeRunId);
    }
    if (Number.isSafeInteger(maxInboxSeq) && maxInboxSeq > 0) {
      clauses.push('i.seq<=?');
      params.push(maxInboxSeq);
    }
    return this._formatMessages(
      this.db.prepare(`SELECT m.*, coalesce(p.status, r.status) AS run_status, coalesce(p.error_code, r.error_code) AS run_error_code FROM messages m JOIN runs r ON r.id=m.run_id JOIN inbox i ON i.id=m.event_id LEFT JOIN runs p ON p.id=r.merged_into WHERE ${clauses.join(' AND ')} ORDER BY m.seq`).all(...params),
    );
  }
  recordWorkObservation(runId, { callId, tool, argsSummary = '', excerpt = '', isError = false } = {}) {
    if (!runId || !tool || ['send_message', 'finish_quietly'].includes(tool)) return false;
    const cleanCallId = String(callId || randomUUID()).slice(0, 120);
    const cleanArgs = String(argsSummary ?? '').replace(/\s+/g, ' ').trim().slice(0, 200);
    const cleanExcerpt = String(excerpt ?? '').replace(/\s+/g, ' ').trim().slice(0, 1500);
    this.db.prepare(
      'INSERT OR REPLACE INTO work_observations(run_id,call_id,tool,args_summary,excerpt,is_error,created_at) VALUES(?,?,?,?,?,?,?)',
    ).run(runId, cleanCallId, String(tool).slice(0, 80), cleanArgs, cleanExcerpt, isError ? 1 : 0, new Date().toISOString());
    return true;
  }
  recentWorkObservations({ excludeRunId = null, limitRuns = 3, limitSteps = 10, maxAgeMinutes = 0 } = {}) {
    const runLimit = Math.max(1, Math.min(Number(limitRuns) || 3, 6));
    const stepLimit = Math.max(1, Math.min(Number(limitSteps) || 10, 20));
    const cutoffIso = Number(maxAgeMinutes) > 0
      ? new Date(Date.now() - Number(maxAgeMinutes) * 60_000).toISOString()
      : null;
    const runRows = this.db.prepare(
      `SELECT o.run_id, max(o.seq) AS last_seq, r.status, i.source, i.payload, r.created_at
       FROM work_observations o
       JOIN runs r ON r.id=o.run_id
       JOIN inbox i ON i.id=r.event_id
       WHERE (? IS NULL OR o.run_id!=?)
         AND (? IS NULL OR r.created_at>=?)
         AND r.status IN ('completed','unconfirmed','failed')
       GROUP BY o.run_id
       ORDER BY last_seq DESC
       LIMIT ?`,
    ).all(excludeRunId, excludeRunId, cutoffIso, cutoffIso, runLimit).reverse();
    const out = [];
    for (const row of runRows) {
      let request = '';
      try {
        const p = JSON.parse(row.payload);
        request = String(p?.content ?? p?.title ?? p?.subject ?? p?.type ?? row.source).replace(/\s+/g, ' ').trim().slice(0, 120);
      } catch {
        request = String(row.source ?? '');
      }
      const steps = this.db.prepare(
        'SELECT seq, call_id, tool, args_summary, substr(excerpt, 1, 240) AS excerpt, is_error, created_at FROM work_observations WHERE run_id=? ORDER BY seq ASC LIMIT ?',
      ).all(row.run_id, stepLimit).map(s => ({
        seq: Number(s.seq),
        tool: s.tool,
        args_summary: s.args_summary,
        excerpt: s.excerpt,
        is_error: Boolean(s.is_error),
        created_at: s.created_at,
      }));
      if (steps.length) out.push({ run_id: row.run_id, status: row.status, request, created_at: row.created_at, steps });
    }
    return out;
  }
  readWorkObservation(seq, offset = 0) {
    if (!Number.isSafeInteger(seq) || seq < 1 || !Number.isSafeInteger(offset) || offset < 0) throw new CoreError('invalid_observation');
    const row = this.db.prepare('SELECT seq, run_id, tool, args_summary, excerpt, is_error, created_at FROM work_observations WHERE seq=?').get(seq);
    if (!row) throw new CoreError('observation_not_found', 404);
    const full = String(row.excerpt ?? '');
    return {
      seq: Number(row.seq),
      tool: row.tool,
      args_summary: row.args_summary,
      is_error: Boolean(row.is_error),
      total: full.length,
      text: full.slice(offset, offset + 1500),
      created_at: row.created_at,
    };
  }
  events(after = 0) { return this.db.prepare('SELECT * FROM events WHERE seq>? ORDER BY seq').all(after).map(e => ({ ...e, data: JSON.parse(e.data) })); }
  projectHistory() {
    const file = join(this.sessionDir, `${this.sessionId}.jsonl`), tmp = file + '.tmp';
    writeFileSync(tmp, this.history().map(m => JSON.stringify(m)).join('\n') + '\n', { mode: 0o600 });
    renameSync(tmp, file);
    this.db.prepare("UPDATE runs SET error_code=NULL WHERE status='completed' AND error_code='outbox_pending'").run();
  }
  journal(runId, kind, data) {
    appendFileSync(join(this.sessionDir, `${this.sessionId}.private.jsonl`), JSON.stringify({ run_id: runId, kind, data, at: new Date().toISOString() }) + '\n', { mode: 0o600 });
  }
  storeAttachment(name, mediaType, bytes) {
    if (typeof name !== 'string' || !name || name.length > 255 || typeof mediaType !== 'string' || !/^[\w.+-]+\/[\w.+-]+$/.test(mediaType) || bytes.length > 10 * 1024 * 1024) throw new CoreError('invalid_attachment');
    const sha256 = createHash('sha256').update(bytes).digest('hex');
    const id = createHash('sha256').update(JSON.stringify([this.accountId, name, mediaType, sha256])).digest('hex');
    writeFileSync(join(this.attachmentDir, `${id}.bin`), bytes, { mode: 0o600 });
    const meta = { id, name, media_type: mediaType, size: bytes.length, sha256 };
    atomicJson(join(this.attachmentDir, `${id}.json`), meta); return meta;
  }
  attachment(id) {
    if (typeof id !== 'string' || !/^[a-f0-9]{64}$/.test(id)) throw new CoreError('invalid_attachment_id');
    try { return JSON.parse(readFileSync(join(this.attachmentDir, `${id}.json`), 'utf8')); }
    catch (error) { if (error.code === 'ENOENT') throw new CoreError('attachment_not_found', 404); throw error; }
  }
  attachmentBytes(id) { const meta = this.attachment(id); return { meta, bytes: readFileSync(join(this.attachmentDir, `${id}.bin`)) }; }
  publishWorkspaceFile(workspaceDir, filePath) {
    if (typeof filePath !== 'string' || !filePath.trim()) throw new CoreError('invalid_delivery_path');
    const canonicalRoot = realpathSync(workspaceDir);
    const requested = resolve(workspaceDir, filePath);
    const rel = requested.startsWith(canonicalRoot + sep) ? relative(canonicalRoot, requested) : relative(workspaceDir, requested);
    const name = basename(rel);
    if (!name.trim() || rel === '..' || rel.startsWith('..' + sep) || name.length > 160 || /[\\\x00-\x1f\x7f]/.test(name)) {
      throw new CoreError('invalid_delivery_path');
    }
    const target = join(canonicalRoot, rel);
    let realTarget;
    try { realTarget = realpathSync(target); }
    catch { throw new CoreError('delivery_file_not_found', 404); }
    if (realTarget !== target) throw new CoreError('delivery_symlink_rejected');
    const fd = openSync(target, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
    try {
      const info = fstatSync(fd);
      const current = statSync(realTarget);
      if (!info.isFile() || info.nlink !== 1 || info.ino !== current.ino || info.dev !== current.dev || realpathSync(target) !== target) {
        throw new CoreError('delivery_regular_file_required');
      }
      const limit = 8 * 1024 * 1024;
      if (info.size > limit) throw new CoreError('delivery_file_too_large');
      const data = Buffer.alloc(info.size);
      let offset = 0;
      while (offset < data.length) {
        const read = readSync(fd, data, offset, data.length - offset, offset);
        if (!read) break;
        offset += read;
      }
      const after = fstatSync(fd);
      if (after.ctimeMs !== info.ctimeMs || offset !== info.size) throw new CoreError('delivery_file_changed', 409);
      const ext = extname(name).slice(1).toLowerCase();
      const mediaType = Object.hasOwn(DELIVERY_MEDIA_TYPES, ext) ? DELIVERY_MEDIA_TYPES[ext] : 'application/octet-stream';
      return this.storeAttachment(name, mediaType, data);
    } finally {
      closeSync(fd);
    }
  }
  close() {
    this.listeners.clear();
    this.stateFactListeners.clear();
    this.activityEventListeners.clear();
    this.activityChangeListeners.clear();
    this.db?.close();
    this.identity?.close();
    this.lock?.close();
  }
}
