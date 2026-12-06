import { DatabaseSync } from 'node:sqlite';
import { closeSync, openSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { CoreError } from '@personal-agent/core';

const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function normalizeRecurrence(raw) {
  if (raw === undefined || raw === null) return null;
  if (typeof raw !== 'object' || Array.isArray(raw)) throw new CoreError('invalid_recurrence');
  const freq = raw.freq;
  if (!['daily', 'weekdays', 'weekly', 'monthly'].includes(freq)) throw new CoreError('invalid_recurrence');
  const timeMatch = typeof raw.time === 'string' ? TIME_RE.exec(raw.time.trim()) : null;
  if (!timeMatch) throw new CoreError('invalid_recurrence_time');
  const time = `${timeMatch[1]}:${timeMatch[2]}`;
  if (freq === 'weekly') {
    if (!Array.isArray(raw.days) || !raw.days.length) throw new CoreError('invalid_recurrence_days');
    const days = [...new Set(raw.days.map(d => Number(d)))].sort((a, b) => a - b);
    if (days.some(d => !Number.isInteger(d) || d < 0 || d > 6)) throw new CoreError('invalid_recurrence_days');
    return { freq, time, days };
  }
  if (freq === 'monthly') {
    const day = Number(raw.day);
    if (!Number.isInteger(day) || day < 1 || day > 31) throw new CoreError('invalid_recurrence_day');
    return { freq, time, day };
  }
  return { freq, time };
}

export function computeNextCalendarRunMs(recurrence, fromMs = Date.now()) {
  const rec = normalizeRecurrence(recurrence);
  const [hour, minute] = rec.time.split(':').map(Number);
  const base = new Date(fromMs);
  if (rec.freq === 'monthly') {
    for (let offset = 0; offset < 24; offset++) {
      const year = base.getFullYear();
      const month = base.getMonth() + offset;
      const lastDay = new Date(year, month + 1, 0).getDate();
      const day = Math.min(rec.day, lastDay);
      const candidate = new Date(year, month, day, hour, minute, 0, 0);
      if (candidate.getTime() > fromMs) return candidate.getTime();
    }
    throw new CoreError('invalid_recurrence');
  }
  for (let offset = 0; offset <= 14; offset++) {
    const candidate = new Date(base.getFullYear(), base.getMonth(), base.getDate() + offset, hour, minute, 0, 0);
    if (candidate.getTime() <= fromMs) continue;
    const dow = candidate.getDay();
    if (rec.freq === 'daily') return candidate.getTime();
    if (rec.freq === 'weekdays' && dow >= 1 && dow <= 5) return candidate.getTime();
    if (rec.freq === 'weekly' && rec.days.includes(dow)) return candidate.getTime();
  }
  throw new CoreError('invalid_recurrence');
}

function hydrateTimer(row) {
  if (!row) return row;
  const { recurrence_json, ...rest } = row;
  return {
    ...rest,
    ...(recurrence_json ? { recurrence: JSON.parse(recurrence_json) } : {}),
  };
}

export class TimerStore {
  constructor(core) {
    this.core = core;
    const path = join(core.botDir, 'timers.sqlite3');
    closeSync(openSync(path, 'a', 0o600));
    this.db = new DatabaseSync(path);
    this.db.exec(`PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL;
      CREATE TABLE IF NOT EXISTS timers(
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        prompt TEXT NOT NULL,
        kind TEXT NOT NULL CHECK(kind IN ('once','interval','calendar')),
        run_at_ms INTEGER NOT NULL,
        interval_ms INTEGER,
        recurrence_json TEXT,
        expires_at_ms INTEGER,
        status TEXT NOT NULL CHECK(status IN ('active','paused','fired','cancelled')),
        fire_count INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS schedule_versions(
        id TEXT PRIMARY KEY,
        timer_id TEXT NOT NULL,
        version INTEGER NOT NULL,
        summary TEXT NOT NULL,
        observation TEXT,
        created_at TEXT NOT NULL,
        UNIQUE(timer_id, version)
      );
      CREATE INDEX IF NOT EXISTS schedule_versions_timer ON schedule_versions(timer_id, version);`);
    this.migrateLegacySchema();
  }
  migrateLegacySchema() {
    const sqlRow = this.db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='timers'").get();
    const ddl = String(sqlRow?.sql ?? '');
    if (!ddl.includes("'calendar'") || !ddl.includes('recurrence_json')) {
      this.db.exec('BEGIN IMMEDIATE');
      try {
        this.db.exec(`ALTER TABLE timers RENAME TO timers_v1;
          CREATE TABLE timers(
            id TEXT PRIMARY KEY,
            title TEXT NOT NULL,
            prompt TEXT NOT NULL,
            kind TEXT NOT NULL CHECK(kind IN ('once','interval','calendar')),
            run_at_ms INTEGER NOT NULL,
            interval_ms INTEGER,
            recurrence_json TEXT,
            expires_at_ms INTEGER,
            status TEXT NOT NULL CHECK(status IN ('active','paused','fired','cancelled')),
            fire_count INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
          );
          INSERT INTO timers(id,title,prompt,kind,run_at_ms,interval_ms,recurrence_json,expires_at_ms,status,fire_count,created_at,updated_at)
            SELECT id,title,prompt,kind,run_at_ms,interval_ms,NULL,NULL,status,fire_count,created_at,updated_at FROM timers_v1;
          DROP TABLE timers_v1;`);
        this.db.exec('COMMIT');
      } catch (err) {
        this.db.exec('ROLLBACK');
        throw err;
      }
    }
  }
  create({ title, prompt, delay_seconds, run_at, interval_seconds, recurrence, expires_at } = {}) {
    if (typeof title !== 'string' || !title.trim() || title.length > 160) throw new CoreError('invalid_timer_title');
    if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > 4000) throw new CoreError('invalid_timer_prompt');
    const normalizedRec = normalizeRecurrence(recurrence);
    let expiresAtMs = null;
    if (expires_at !== undefined && expires_at !== null) {
      expiresAtMs = Date.parse(expires_at);
      if (!Number.isFinite(expiresAtMs)) throw new CoreError('invalid_timer_expires_at');
    }
    let kind = 'once', intervalMs = null, runAtMs;
    if (normalizedRec) {
      kind = 'calendar';
      runAtMs = run_at !== undefined ? Date.parse(run_at) : computeNextCalendarRunMs(normalizedRec, Date.now());
      if (!Number.isFinite(runAtMs)) throw new CoreError('invalid_timer_run_at');
    } else {
      if (delay_seconds !== undefined) {
        if (typeof delay_seconds !== 'number' || !Number.isFinite(delay_seconds) || delay_seconds < 0) throw new CoreError('invalid_timer_delay');
        runAtMs = Date.now() + Math.floor(delay_seconds * 1000);
      } else if (run_at !== undefined) {
        runAtMs = Date.parse(run_at);
        if (!Number.isFinite(runAtMs)) throw new CoreError('invalid_timer_run_at');
      } else {
        throw new CoreError('timer_time_required');
      }
      if (interval_seconds !== undefined && interval_seconds !== null) {
        if (typeof interval_seconds !== 'number' || !Number.isFinite(interval_seconds) || interval_seconds < 5) throw new CoreError('invalid_timer_interval');
        kind = 'interval';
        intervalMs = Math.floor(interval_seconds * 1000);
      }
    }
    const id = randomUUID();
    const now = new Date().toISOString();
    this.db.prepare('INSERT INTO timers VALUES(?,?,?,?,?,?,?,?,?,?,?,?)')
      .run(id, title.trim(), prompt.trim(), kind, runAtMs, intervalMs, normalizedRec ? JSON.stringify(normalizedRec) : null, expiresAtMs, 'active', 0, now, now);
    const created = this.get(id);
    this.core.notifyActivityChanged?.({ source: 'timers', bucket: 'scheduled' });
    return created;
  }
  edit(id, patch = {}) {
    const existing = this.get(id);
    if (!['active', 'paused'].includes(existing.status)) throw new CoreError('timer_not_editable', 409);
    const title = patch.title !== undefined ? patch.title.trim() : existing.title;
    if (!title || title.length > 160) throw new CoreError('invalid_timer_title');
    const prompt = patch.prompt !== undefined ? patch.prompt.trim() : existing.prompt;
    if (!prompt || prompt.length > 4000) throw new CoreError('invalid_timer_prompt');
    const status = patch.status !== undefined ? patch.status : existing.status;
    if (!['active', 'paused'].includes(status)) throw new CoreError('invalid_timer_status');
    let kind = existing.kind;
    let intervalMs = existing.interval_ms;
    let rec = existing.recurrence ?? null;
    let runAtMs = existing.run_at_ms;
    let expiresAtMs = existing.expires_at_ms;
    if (patch.expires_at !== undefined) {
      if (patch.expires_at === null) expiresAtMs = null;
      else {
        expiresAtMs = Date.parse(patch.expires_at);
        if (!Number.isFinite(expiresAtMs)) throw new CoreError('invalid_timer_expires_at');
      }
    }
    if (patch.recurrence !== undefined) {
      rec = normalizeRecurrence(patch.recurrence);
      if (rec) {
        kind = 'calendar';
        intervalMs = null;
        runAtMs = computeNextCalendarRunMs(rec, Date.now());
      }
    } else if (patch.interval_seconds !== undefined) {
      if (patch.interval_seconds === null) {
        kind = 'once';
        intervalMs = null;
      } else {
        if (typeof patch.interval_seconds !== 'number' || !Number.isFinite(patch.interval_seconds) || patch.interval_seconds < 5) throw new CoreError('invalid_timer_interval');
        kind = 'interval';
        intervalMs = Math.floor(patch.interval_seconds * 1000);
        rec = null;
      }
    }
    if (patch.run_at !== undefined) {
      runAtMs = Date.parse(patch.run_at);
      if (!Number.isFinite(runAtMs)) throw new CoreError('invalid_timer_run_at');
    } else if (status === 'active' && existing.status === 'paused' && kind === 'calendar' && rec && runAtMs <= Date.now()) {
      runAtMs = computeNextCalendarRunMs(rec, Date.now());
    }
    const now = new Date().toISOString();
    this.db.prepare(
      'UPDATE timers SET title=?,prompt=?,kind=?,run_at_ms=?,interval_ms=?,recurrence_json=?,expires_at_ms=?,status=?,updated_at=? WHERE id=?',
    ).run(title, prompt, kind, runAtMs, intervalMs, rec ? JSON.stringify(rec) : null, expiresAtMs, status, now, id);
    const updated = this.get(id);
    this.core.notifyActivityChanged?.({ source: 'timers', bucket: 'scheduled' });
    return updated;
  }
  get(id) {
    const row = this.db.prepare('SELECT * FROM timers WHERE id=?').get(id);
    if (!row) throw new CoreError('timer_not_found', 404);
    return hydrateTimer(row);
  }
  list({ status = 'active' } = {}) {
    const rows = status === 'all'
      ? this.db.prepare('SELECT * FROM timers ORDER BY run_at_ms ASC').all()
      : this.db.prepare('SELECT * FROM timers WHERE status=? ORDER BY run_at_ms ASC').all(status);
    return rows.map(hydrateTimer);
  }
  cancel(id) {
    const now = new Date().toISOString();
    const res = this.db.prepare("UPDATE timers SET status='cancelled',updated_at=? WHERE id=? AND status IN ('active','paused')").run(now, id);
    if (!res.changes) throw new CoreError('timer_not_active', 404);
    const cancelled = this.get(id);
    this.core.emitActivityEvent?.({
      dedupe_key: `timer:${id}:cancelled`,
      source: 'timers',
      source_id: id,
      category: 'schedule',
      status: 'cancelled',
      title: cancelled.title,
      summary: '定时任务已取消',
      occurred_at: now,
      meta: { kind: cancelled.kind },
    });
    return cancelled;
  }
  recordVersion(timerId, { summary, observation = null } = {}) {
    this.get(timerId);
    if (typeof summary !== 'string' || !summary.trim() || summary.length > 4000) throw new CoreError('invalid_version_summary');
    if (observation !== null && (typeof observation !== 'string' || observation.length > 16000)) throw new CoreError('invalid_version_observation');
    const latest = this.db.prepare('SELECT max(version) AS v FROM schedule_versions WHERE timer_id=?').get(timerId);
    const version = Number(latest?.v ?? 0) + 1;
    const id = randomUUID();
    const now = new Date().toISOString();
    this.db.prepare('INSERT INTO schedule_versions VALUES(?,?,?,?,?,?)').run(id, timerId, version, summary.trim(), observation, now);
    return { id, timer_id: timerId, version, summary: summary.trim(), observation, created_at: now };
  }
  readVersion(timerId, version) {
    this.get(timerId);
    const row = Number.isInteger(version)
      ? this.db.prepare('SELECT * FROM schedule_versions WHERE timer_id=? AND version=?').get(timerId, version)
      : this.db.prepare('SELECT * FROM schedule_versions WHERE timer_id=? ORDER BY version DESC LIMIT 1').get(timerId);
    const versions = this.db.prepare('SELECT version, summary, created_at FROM schedule_versions WHERE timer_id=? ORDER BY version DESC LIMIT 10').all(timerId);
    return { timer_id: timerId, latest: row ?? null, recent_versions: versions };
  }
  skipOverdue(nowMs = Date.now()) {
    const due = this.db.prepare("SELECT * FROM timers WHERE status='active' AND run_at_ms<=? ORDER BY run_at_ms ASC").all(nowMs);
    if (!due.length) return 0;
    const nowIso = new Date(nowMs).toISOString();
    let skipped = 0;
    for (const raw of due) {
      const row = hydrateTimer(raw);
      if (row.expires_at_ms && nowMs >= row.expires_at_ms) {
        this.db.prepare("UPDATE timers SET status='fired',updated_at=? WHERE id=?").run(nowIso, row.id);
      } else if (row.kind === 'calendar' && row.recurrence) {
        const nextRunAt = computeNextCalendarRunMs(row.recurrence, nowMs);
        if (row.expires_at_ms && nextRunAt > row.expires_at_ms) {
          this.db.prepare("UPDATE timers SET status='fired',updated_at=? WHERE id=?").run(nowIso, row.id);
        } else {
          this.db.prepare('UPDATE timers SET run_at_ms=?,updated_at=? WHERE id=?').run(nextRunAt, nowIso, row.id);
        }
      } else if (row.kind === 'interval' && row.interval_ms) {
        const nextRunAt = nowMs + row.interval_ms;
        if (row.expires_at_ms && nextRunAt > row.expires_at_ms) {
          this.db.prepare("UPDATE timers SET status='fired',updated_at=? WHERE id=?").run(nowIso, row.id);
        } else {
          this.db.prepare('UPDATE timers SET run_at_ms=?,updated_at=? WHERE id=?').run(nextRunAt, nowIso, row.id);
        }
      } else {
        // One-shot timer missed during pause: expire without firing backlog storm.
        this.db.prepare("UPDATE timers SET status='fired',updated_at=? WHERE id=?").run(nowIso, row.id);
      }
      this.core.emitActivityEvent?.({
        dedupe_key: `timer:${row.id}:skipped:${row.run_at_ms}`,
        source: 'timers',
        source_id: row.id,
        category: 'schedule',
        status: 'skipped',
        title: row.title,
        summary: 'Bot 暂停期间已跳过此次触发',
        occurred_at: nowIso,
        meta: { kind: row.kind, scheduled_run_at: new Date(row.run_at_ms).toISOString() },
      });
      skipped += 1;
    }
    return skipped;
  }
  tick(nowMs = Date.now()) {
    if (this.core.isPaused?.()) {
      this.skipOverdue(nowMs);
      return [];
    }
    const due = this.db.prepare("SELECT * FROM timers WHERE status='active' AND run_at_ms<=? ORDER BY run_at_ms ASC").all(nowMs);
    const fired = [];
    for (const raw of due) {
      const row = hydrateTimer(raw);
      const nowIso = new Date(nowMs).toISOString();
      if (row.expires_at_ms && nowMs >= row.expires_at_ms) {
        this.db.prepare("UPDATE timers SET status='fired',updated_at=? WHERE id=?").run(nowIso, row.id);
        continue;
      }
      const nextCount = row.fire_count + 1;
      if (row.kind === 'calendar' && row.recurrence) {
        const nextRunAt = computeNextCalendarRunMs(row.recurrence, nowMs);
        if (row.expires_at_ms && nextRunAt > row.expires_at_ms) {
          this.db.prepare("UPDATE timers SET status='fired',fire_count=?,updated_at=? WHERE id=?").run(nextCount, nowIso, row.id);
        } else {
          this.db.prepare('UPDATE timers SET fire_count=?,run_at_ms=?,updated_at=? WHERE id=?').run(nextCount, nextRunAt, nowIso, row.id);
        }
      } else if (row.kind === 'interval' && row.interval_ms) {
        const nextRunAt = Math.max(nowMs + row.interval_ms, row.run_at_ms + row.interval_ms);
        if (row.expires_at_ms && nextRunAt > row.expires_at_ms) {
          this.db.prepare("UPDATE timers SET status='fired',fire_count=?,updated_at=? WHERE id=?").run(nextCount, nowIso, row.id);
        } else {
          this.db.prepare('UPDATE timers SET fire_count=?,run_at_ms=?,updated_at=? WHERE id=?').run(nextCount, nextRunAt, nowIso, row.id);
        }
      } else {
        this.db.prepare("UPDATE timers SET status='fired',fire_count=?,updated_at=? WHERE id=?").run(nextCount, nowIso, row.id);
      }
      const latestVersion = this.db.prepare('SELECT version, summary, created_at FROM schedule_versions WHERE timer_id=? ORDER BY version DESC LIMIT 1').get(row.id) ?? null;
      const eventId = `timer_${row.id.replace(/[^a-zA-Z0-9_-]/g, '')}_${nextCount}`.slice(0, 80);
      this.core.postEvent({
        id: eventId,
        source: 'timers',
        payload: {
          type: 'timer.fired',
          timer_id: row.id,
          title: row.title,
          prompt: row.prompt,
          kind: row.kind,
          ...(row.recurrence ? { recurrence: row.recurrence } : {}),
          ...(latestVersion ? { previous_version: latestVersion } : {}),
          fire_count: nextCount,
          fired_at: nowIso,
        },
      });
      this.core.emitActivityEvent?.({
        dedupe_key: `timer:${row.id}:fired:${nextCount}`,
        source: 'timers',
        source_id: row.id,
        category: 'schedule',
        status: 'completed',
        title: row.title,
        summary: String(row.prompt ?? '').slice(0, 200),
        occurred_at: nowIso,
        meta: { kind: row.kind, fire_count: nextCount },
      });
      fired.push({ id: row.id, event_id: eventId, fire_count: nextCount });
    }
    return fired;
  }
  search({ query, limit = 10 } = {}) {
    const q = String(query ?? '').toLowerCase();
    return this.list({ status: 'all' })
      .filter(t => `${t.title}\n${t.prompt}`.toLowerCase().includes(q))
      .slice(0, limit);
  }
  contextSummary() {
    const active = this.list({ status: 'active' }).slice(0, 10);
    if (!active.length) return '';
    const lines = ['## Active Timers & Schedules'];
    for (const t of active) {
      const rule = t.recurrence ? `, ${t.recurrence}` : '';
      const next = new Date(t.run_at_ms).toLocaleString('sv-SE', { hour12: false }).slice(0, 16);
      lines.push(`- [${t.id}] ${t.title} (${t.kind}${rule}; next: ${next})`);
    }
    return lines.join('\n');
  }
  activityItems() {
    const rows = this.db.prepare("SELECT * FROM timers WHERE status IN ('active','paused') ORDER BY run_at_ms ASC").all().map(hydrateTimer);
    return rows.map(t => ({
      id: `timers:${t.id}`,
      source: 'timers',
      source_id: t.id,
      category: 'schedule',
      bucket: 'scheduled',
      status: t.status === 'paused' ? 'paused' : 'scheduled',
      title: t.title,
      summary: String(t.prompt ?? '').slice(0, 200),
      created_at: t.created_at,
      updated_at: t.updated_at,
      occurred_at: t.updated_at,
      next_run_at: Number.isFinite(t.run_at_ms) ? new Date(t.run_at_ms).toISOString() : null,
      meta: {
        kind: t.kind,
        fire_count: t.fire_count,
        ...(t.recurrence ? { recurrence: t.recurrence } : {}),
        ...(t.interval_ms ? { interval_ms: t.interval_ms } : {}),
      },
      actions: t.status === 'paused'
        ? [{ id: 'resume', label: '恢复' }, { id: 'delete', label: '删除', danger: true }]
        : [{ id: 'pause', label: '暂停' }, { id: 'delete', label: '删除', danger: true }],
    }));
  }
  close() { this.db.close(); }
}

export function attachTimers(core, gateway, { pollMs = 1000 } = {}) {
  const store = new TimerStore(core);
  const interval = pollMs > 0 ? setInterval(() => {
    try { store.tick(); } catch (err) { console.error(JSON.stringify({ event: 'timers.tick_failed', code: err?.code ?? err?.message })); }
  }, pollMs) : null;
  interval?.unref?.();
  const offPauseFact = core.onStateFact?.(fact => {
    if (fact?.type === 'runtime.paused_changed' && fact.paused === false) {
      try { store.skipOverdue(Date.now()); } catch {}
    }
  });
  const cleanups = [
    () => { if (interval) clearInterval(interval); },
    () => { try { offPauseFact?.(); } catch {} },
    () => store.close(),
    core.registerContext('timers', () => store.contextSummary()),
    core.registerActivityProvider?.('timers', () => store.activityItems()),
    core.registerActivityAction?.('timers', ({ sourceId, action }) => {
      if (action === 'pause') return store.edit(sourceId, { status: 'paused' });
      if (action === 'resume') return store.edit(sourceId, { status: 'active' });
      if (action === 'delete') return store.cancel(sourceId);
      throw new CoreError('invalid_activity_action');
    }),
    ...(typeof core.registerSearchProvider === 'function' ? [core.registerSearchProvider('timers', args => store.search(args))] : []),
    core.registerTool({
      name: 'schedule_create',
      description: 'Create a one-shot reminder, fixed-interval timer, or calendar recurring schedule (daily/weekdays/weekly/monthly at local HH:MM).',
      parameters: {
        type: 'object',
        properties: {
          title: { type: 'string', description: 'Short title for the reminder or schedule.' },
          prompt: { type: 'string', description: 'Instruction or reminder message to act on when it fires.' },
          delay_seconds: { type: 'number', description: 'Seconds from now until it fires (use this, run_at, or recurrence).' },
          run_at: { type: 'string', description: 'ISO-8601 timestamp when it should fire.' },
          interval_seconds: { type: 'number', description: 'Optional fixed recurring interval in seconds (>= 5).' },
          recurrence: {
            type: 'object',
            description: 'Calendar recurrence rule in local time: { freq: "daily"|"weekdays"|"weekly"|"monthly", time: "HH:MM", days?: [0..6], day?: 1..31 }.',
            properties: {
              freq: { type: 'string', enum: ['daily', 'weekdays', 'weekly', 'monthly'] },
              time: { type: 'string', description: 'Local wall-clock time HH:MM (24h).' },
              days: { type: 'array', items: { type: 'integer' }, description: 'Weekdays 0(Sun)..6(Sat) when freq="weekly".' },
              day: { type: 'integer', description: 'Day of month 1..31 when freq="monthly".' },
            },
            required: ['freq', 'time'],
            additionalProperties: false,
          },
          expires_at: { type: 'string', description: 'Optional ISO-8601 expiry timestamp after which the schedule stops firing.' },
        },
        required: ['title', 'prompt'],
        additionalProperties: false,
      },
      execute: args => store.create(args),
    }),
    core.registerTool({
      name: 'schedule_edit',
      description: 'Edit, pause, or resume an existing schedule (title, prompt, recurrence, run_at, expires_at, status="active"|"paused").',
      parameters: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          title: { type: 'string' },
          prompt: { type: 'string' },
          status: { type: 'string', enum: ['active', 'paused'] },
          run_at: { type: 'string' },
          interval_seconds: { type: ['number', 'null'] },
          recurrence: { type: ['object', 'null'] },
          expires_at: { type: ['string', 'null'] },
        },
        required: ['id'],
        additionalProperties: false,
      },
      execute: ({ id, ...patch }) => store.edit(id, patch),
    }),
    core.registerTool({
      name: 'schedule_list',
      description: 'List active, paused, or all timers and recurring schedules.',
      parameters: {
        type: 'object',
        properties: { status: { type: 'string', enum: ['active', 'paused', 'fired', 'cancelled', 'all'] } },
        additionalProperties: false,
      },
      execute: args => ({ items: store.list(args) }),
    }),
    core.registerTool({
      name: 'schedule_cancel',
      description: 'Cancel an active or paused timer/schedule by id.',
      parameters: {
        type: 'object',
        properties: { id: { type: 'string' } },
        required: ['id'],
        additionalProperties: false,
      },
      execute: args => store.cancel(args.id),
    }),
    core.registerTool({
      name: 'schedule_record_version',
      description: 'Record a versioned summary/observation for a recurring check schedule so future runs can compare and avoid duplicate alerts.',
      parameters: {
        type: 'object',
        properties: {
          timer_id: { type: 'string' },
          summary: { type: 'string', description: 'Concise summary of what was observed or reported.' },
          observation: { type: 'string', description: 'Optional raw details/evidence.' },
        },
        required: ['timer_id', 'summary'],
        additionalProperties: false,
      },
      execute: ({ timer_id, ...rest }) => store.recordVersion(timer_id, rest),
    }),
    core.registerTool({
      name: 'read_scheduled_version',
      description: 'Read the latest or specific historical version recorded for a recurring schedule to compare what changed since last report.',
      parameters: {
        type: 'object',
        properties: {
          timer_id: { type: 'string' },
          version: { type: 'integer', description: 'Optional specific version number; omit for latest.' },
        },
        required: ['timer_id'],
        additionalProperties: false,
      },
      execute: ({ timer_id, version }) => store.readVersion(timer_id, version),
    }),
  ];
  if (gateway?.registerRoute) {
    cleanups.push(
      gateway.registerRoute({ method: 'GET', path: '/api/v1/timers', handler: ({ url }) => ({ items: store.list({ status: url.searchParams.get('status') ?? 'active' }) }) }),
      gateway.registerRoute({ method: 'POST', path: '/api/v1/timers', handler: ({ body }) => ({ status: 201, body: store.create(body) }) }),
      gateway.registerRoute({ method: 'POST', path: /^\/api\/v1\/timers\/([a-zA-Z0-9_-]{1,80})$/, handler: ({ match, body }) => store.edit(match[1], body) }),
      gateway.registerRoute({ method: 'GET', path: /^\/api\/v1\/timers\/([a-zA-Z0-9_-]{1,80})\/versions$/, handler: ({ match, url }) => store.readVersion(match[1], url.searchParams.get('version') ? Number(url.searchParams.get('version')) : undefined) }),
      gateway.registerRoute({ method: 'DELETE', path: /^\/api\/v1\/timers\/([a-zA-Z0-9_-]{1,80})$/, handler: ({ match }) => store.cancel(match[1]) }),
    );
  }
  return { store, dispose() { for (const off of cleanups.reverse()) off?.(); } };
}
