import { DatabaseSync } from 'node:sqlite';
import { closeSync, openSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { CoreError } from '@personal-agent/core';

export const ACTIVITY_BUCKETS = ['attention', 'active', 'scheduled', 'history'];
export const ACTIVITY_CATEGORIES = ['attention', 'task', 'schedule', 'proactive', 'system'];
export const ACTIVITY_STATUSES = [
  'pending_user',
  'running',
  'queued',
  'scheduled',
  'paused',
  'completed',
  'failed',
  'cancelled',
  'skipped',
  'info',
];

const BUCKET_SET = new Set(ACTIVITY_BUCKETS);
const CATEGORY_SET = new Set(ACTIVITY_CATEGORIES);
const STATUS_SET = new Set(ACTIVITY_STATUSES);

export function sanitizeText(value, maxLen = 400) {
  if (value === undefined || value === null) return '';
  let text = '';
  if (typeof value === 'string') {
    text = value;
  } else if (value instanceof Error) {
    text = value.message || value.name || '';
  } else if (typeof value === 'object') {
    text = typeof value.message === 'string'
      ? value.message
      : typeof value.error === 'string'
        ? value.error
        : typeof value.code === 'string'
          ? value.code
          : '';
    if (!text) {
      try { text = JSON.stringify(value); } catch { text = ''; }
    }
  } else {
    text = String(value);
  }
  return text.replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

function normalizeIso(value, fallback = null) {
  if (typeof value === 'string' && value.trim()) {
    const ms = Date.parse(value);
    if (!Number.isNaN(ms)) return new Date(ms).toISOString();
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return new Date(value).toISOString();
  }
  return fallback;
}

function normalizeActions(actions) {
  if (!Array.isArray(actions)) return [];
  const out = [];
  for (const a of actions) {
    if (!a || typeof a !== 'object') continue;
    const id = typeof a.id === 'string' ? a.id.trim() : '';
    const label = typeof a.label === 'string' ? a.label.trim() : '';
    if (!id || !label) continue;
    out.push({ id, label, ...(a.danger ? { danger: true } : {}) });
  }
  return out;
}

function normalizeMeta(meta) {
  if (!meta || typeof meta !== 'object' || Array.isArray(meta)) return {};
  return meta;
}

export function normalizeActivityItem(raw, fallbackSource = 'system') {
  if (!raw || typeof raw !== 'object') return null;
  const source = typeof raw.source === 'string' && raw.source.trim() ? raw.source.trim() : fallbackSource;
  const sourceId = raw.source_id !== undefined && raw.source_id !== null ? String(raw.source_id).trim() : '';
  const id = typeof raw.id === 'string' && raw.id.trim()
    ? raw.id.trim()
    : sourceId ? `${source}:${sourceId}` : `${source}:${randomUUID()}`;
  const bucket = BUCKET_SET.has(raw.bucket) ? raw.bucket : 'active';
  const category = CATEGORY_SET.has(raw.category) ? raw.category : 'system';
  const status = STATUS_SET.has(raw.status) ? raw.status : 'info';
  const nowIso = new Date().toISOString();
  const createdAt = normalizeIso(raw.created_at, nowIso);
  const updatedAt = normalizeIso(raw.updated_at, createdAt);
  const occurredAt = normalizeIso(raw.occurred_at, updatedAt);
  const nextRunAt = normalizeIso(raw.next_run_at, null);
  const finishedAt = normalizeIso(raw.finished_at, null);
  const title = sanitizeText(raw.title, 200) || source;
  const summary = sanitizeText(raw.summary, 600);
  return {
    id,
    source,
    source_id: sourceId,
    category,
    bucket,
    status,
    title,
    summary,
    created_at: createdAt,
    updated_at: updatedAt,
    occurred_at: occurredAt,
    next_run_at: nextRunAt,
    finished_at: finishedAt,
    meta: normalizeMeta(raw.meta),
    actions: bucket === 'history' ? [] : normalizeActions(raw.actions),
  };
}

function hydrateEventRow(row) {
  let meta = {};
  try {
    const parsed = JSON.parse(row.meta_json || '{}');
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) meta = parsed;
  } catch {}
  return {
    seq: Number(row.seq),
    id: row.id,
    source: row.source,
    source_id: row.source_id ?? '',
    category: row.category,
    bucket: 'history',
    status: row.status,
    title: row.title,
    summary: row.summary ?? '',
    created_at: row.occurred_at,
    updated_at: row.occurred_at,
    occurred_at: row.occurred_at,
    next_run_at: null,
    finished_at: ['completed', 'failed', 'cancelled', 'skipped'].includes(row.status) ? row.occurred_at : null,
    meta,
    actions: [],
  };
}

export class ActivityService {
  constructor(core, gateway) {
    this.core = core;
    this.gateway = gateway ?? null;
    const dbPath = join(core.botDir, 'activity.sqlite3');
    closeSync(openSync(dbPath, 'a', 0o600));
    this.db = new DatabaseSync(dbPath);
    this.db.exec(`PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL;
      CREATE TABLE IF NOT EXISTS activity_events (
        seq INTEGER PRIMARY KEY AUTOINCREMENT,
        id TEXT NOT NULL UNIQUE,
        dedupe_key TEXT UNIQUE,
        source TEXT NOT NULL,
        source_id TEXT NOT NULL DEFAULT '',
        category TEXT NOT NULL,
        status TEXT NOT NULL,
        title TEXT NOT NULL,
        summary TEXT NOT NULL DEFAULT '',
        occurred_at TEXT NOT NULL,
        meta_json TEXT NOT NULL DEFAULT '{}'
      );
      CREATE INDEX IF NOT EXISTS activity_events_occurred ON activity_events(occurred_at DESC, seq DESC);
      CREATE INDEX IF NOT EXISTS activity_events_source ON activity_events(source, seq DESC);
      CREATE INDEX IF NOT EXISTS activity_events_category ON activity_events(category, seq DESC);`);
  }

  recordEvent(event) {
    if (!event || typeof event !== 'object') return { inserted: false, item: null };
    const source = typeof event.source === 'string' && event.source.trim() ? event.source.trim().slice(0, 80) : 'system';
    const sourceId = event.source_id !== undefined && event.source_id !== null ? String(event.source_id).trim().slice(0, 120) : '';
    const category = CATEGORY_SET.has(event.category) ? event.category : 'system';
    const status = STATUS_SET.has(event.status) ? event.status : 'info';
    const title = sanitizeText(event.title, 200) || source;
    const summary = sanitizeText(event.summary, 600);
    const occurredAt = normalizeIso(event.occurred_at, new Date().toISOString());
    const dedupeKey = typeof event.dedupe_key === 'string' && event.dedupe_key.trim() ? event.dedupe_key.trim().slice(0, 200) : null;
    const id = typeof event.id === 'string' && event.id.trim() ? event.id.trim().slice(0, 160) : `evt:${randomUUID()}`;
    const metaJson = JSON.stringify(normalizeMeta(event.meta));

    const res = this.db.prepare(
      `INSERT OR IGNORE INTO activity_events(id, dedupe_key, source, source_id, category, status, title, summary, occurred_at, meta_json)
       VALUES(?,?,?,?,?,?,?,?,?,?)`,
    ).run(id, dedupeKey, source, sourceId, category, status, title, summary, occurredAt, metaJson);

    if (!res.changes) {
      const existing = dedupeKey
        ? this.db.prepare('SELECT * FROM activity_events WHERE dedupe_key=?').get(dedupeKey)
        : this.db.prepare('SELECT * FROM activity_events WHERE id=?').get(id);
      return { inserted: false, item: existing ? hydrateEventRow(existing) : null };
    }
    const inserted = this.db.prepare('SELECT * FROM activity_events WHERE seq=?').get(Number(res.lastInsertRowid));
    return { inserted: true, item: inserted ? hydrateEventRow(inserted) : null };
  }

  historyTotal({ category, source } = {}) {
    const clauses = [];
    const params = [];
    if (category) { clauses.push('category=?'); params.push(category); }
    if (source) { clauses.push('source=?'); params.push(source); }
    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const row = this.db.prepare(`SELECT count(*) AS cnt FROM activity_events ${where}`).get(...params);
    return Number(row?.cnt ?? 0);
  }

  listHistory({ category, source, limit = 30, before, since } = {}) {
    const parsedLimit = Number(limit);
    const safeLimit = Number.isFinite(parsedLimit) ? Math.max(1, Math.min(200, Math.trunc(parsedLimit))) : 30;
    const clauses = [];
    const params = [];
    if (category) {
      if (!CATEGORY_SET.has(category)) throw new CoreError('invalid_activity_category');
      clauses.push('category=?');
      params.push(category);
    }
    if (source) {
      clauses.push('source=?');
      params.push(String(source));
    }
    if (before !== undefined && before !== null && String(before).trim() !== '') {
      const beforeSeq = Number(before);
      if (!Number.isSafeInteger(beforeSeq) || beforeSeq < 1) throw new CoreError('invalid_activity_cursor');
      clauses.push('seq<?');
      params.push(beforeSeq);
    }
    if (since !== undefined && since !== null && String(since).trim() !== '') {
      const sinceIso = normalizeIso(since, null);
      if (!sinceIso) throw new CoreError('invalid_activity_since');
      clauses.push('occurred_at>=?');
      params.push(sinceIso);
    }
    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const rows = this.db.prepare(
      `SELECT * FROM activity_events ${where} ORDER BY seq DESC LIMIT ?`,
    ).all(...params, safeLimit + 1);
    const hasMore = rows.length > safeLimit;
    const page = hasMore ? rows.slice(0, safeLimit) : rows;
    const items = page.map(hydrateEventRow);
    const nextCursor = hasMore && items.length ? String(items[items.length - 1].seq) : null;
    return { items, has_more: hasMore, next_cursor: nextCursor };
  }

  collectLive({ category, source } = {}) {
    const attention = [];
    const active = [];
    const scheduled = [];
    const warnings = [];
    const providers = this.core.activityProviders ?? new Map();

    for (const [providerSource, fn] of providers.entries()) {
      if (source && providerSource !== source) continue;
      try {
        const rawItems = fn();
        if (!Array.isArray(rawItems)) continue;
        for (const raw of rawItems) {
          const item = normalizeActivityItem(raw, providerSource);
          if (!item || item.bucket === 'history') continue;
          if (category && item.category !== category) continue;
          if (source && item.source !== source) continue;
          if (item.bucket === 'attention') attention.push(item);
          else if (item.bucket === 'active') active.push(item);
          else if (item.bucket === 'scheduled') scheduled.push(item);
        }
      } catch (err) {
        warnings.push({
          source: providerSource,
          error: sanitizeText(err, 200) || 'provider_failed',
        });
      }
    }

    attention.sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
    active.sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)));
    scheduled.sort((a, b) => {
      const aPaused = a.status === 'paused' ? 1 : 0;
      const bPaused = b.status === 'paused' ? 1 : 0;
      if (aPaused !== bPaused) return aPaused - bPaused;
      if (a.next_run_at && b.next_run_at) return a.next_run_at.localeCompare(b.next_run_at);
      if (a.next_run_at) return -1;
      if (b.next_run_at) return 1;
      return String(b.updated_at).localeCompare(String(a.updated_at));
    });

    return { attention, active, scheduled, warnings };
  }

  summary({ category, source } = {}) {
    const live = this.collectLive({ category, source });
    return {
      attention_count: live.attention.length,
      active_count: live.active.length,
      scheduled_count: live.scheduled.length,
      history_total: this.historyTotal({ category, source }),
    };
  }

  query({ bucket = 'all', category, source, limit = 30, before, since } = {}) {
    const cleanBucket = bucket ? String(bucket).trim() : 'all';
    if (cleanBucket !== 'all' && !BUCKET_SET.has(cleanBucket)) {
      throw new CoreError('invalid_activity_bucket');
    }
    const cleanCategory = category ? String(category).trim() : undefined;
    if (cleanCategory && !CATEGORY_SET.has(cleanCategory)) {
      throw new CoreError('invalid_activity_category');
    }
    const cleanSource = source ? String(source).trim() : undefined;

    const live = this.collectLive({ category: cleanCategory, source: cleanSource });
    const historyTotal = this.historyTotal({ category: cleanCategory, source: cleanSource });
    const includeHistory = cleanBucket === 'all' || cleanBucket === 'history';
    const historyPage = includeHistory
      ? this.listHistory({ category: cleanCategory, source: cleanSource, limit, before, since })
      : { items: [], has_more: false, next_cursor: null };

    return {
      summary: {
        attention_count: live.attention.length,
        active_count: live.active.length,
        scheduled_count: live.scheduled.length,
        history_total: historyTotal,
      },
      attention: cleanBucket === 'all' || cleanBucket === 'attention' ? live.attention : [],
      active: cleanBucket === 'all' || cleanBucket === 'active' ? live.active : [],
      scheduled: cleanBucket === 'all' || cleanBucket === 'scheduled' ? live.scheduled : [],
      history: historyPage.items,
      next_cursor: historyPage.next_cursor,
      has_more: historyPage.has_more,
      warnings: live.warnings,
    };
  }

  async executeAction(activityId, { action, payload = {} } = {}) {
    const rawId = typeof activityId === 'string' ? activityId.trim() : '';
    const sepIndex = rawId.indexOf(':');
    if (sepIndex <= 0 || sepIndex === rawId.length - 1) {
      throw new CoreError('invalid_activity_id');
    }
    const source = rawId.slice(0, sepIndex);
    const sourceId = rawId.slice(sepIndex + 1);
    const cleanAction = typeof action === 'string' ? action.trim() : '';
    if (!cleanAction || cleanAction.length > 64) {
      throw new CoreError('invalid_activity_action');
    }
    const handler = this.core.activityActions?.get(source);
    if (typeof handler !== 'function') {
      throw new CoreError('activity_action_unsupported', 404);
    }
    const result = await handler({
      sourceId,
      action: cleanAction,
      payload: payload && typeof payload === 'object' ? payload : {},
    });
    const summary = this.broadcastUpdate({ reason: 'action', source, bucket: 'all' });
    return { ok: true, id: rawId, action: cleanAction, result, summary };
  }

  broadcastUpdate({ reason = 'changed', source = 'system', bucket = 'all' } = {}) {
    const summary = this.summary();
    try {
      this.gateway?.broadcast?.('activity.updated', {
        type: 'activity.updated',
        reason,
        source,
        bucket,
        summary,
      });
    } catch {}
    return summary;
  }

  close() {
    this.db?.close();
  }
}

export function attachActivity(core, gateway) {
  const service = new ActivityService(core, gateway);
  const cleanups = [
    () => service.close(),
    core.onActivityEvent(event => {
      const res = service.recordEvent(event);
      if (res.inserted) {
        service.broadcastUpdate({
          reason: 'event',
          source: res.item?.source ?? 'system',
          bucket: 'history',
        });
      }
    }),
    core.onActivityChanged(hint => {
      service.broadcastUpdate({
        reason: 'changed',
        source: hint?.source ?? 'system',
        bucket: hint?.bucket ?? 'all',
      });
    }),
  ];

  if (gateway?.registerRoute) {
    cleanups.push(
      gateway.registerRoute({
        method: 'GET',
        path: '/api/v1/activity',
        handler: ({ url }) => service.query({
          bucket: url.searchParams.get('bucket') ?? 'all',
          category: url.searchParams.get('category') ?? undefined,
          source: url.searchParams.get('source') ?? undefined,
          limit: url.searchParams.get('limit') ?? 30,
          before: url.searchParams.get('before') ?? undefined,
          since: url.searchParams.get('since') ?? undefined,
        }),
      }),
      gateway.registerRoute({
        method: 'POST',
        path: /^\/api\/v1\/activity\/([^/]{1,160})\/action$/,
        handler: async ({ match, body }) => {
          let decodedId;
          try {
            decodedId = decodeURIComponent(match[1]);
          } catch {
            throw new CoreError('invalid_activity_id');
          }
          return service.executeAction(decodedId, body ?? {});
        },
      }),
    );
  }

  return {
    service,
    dispose() {
      for (const off of cleanups.reverse()) off?.();
    },
  };
}
