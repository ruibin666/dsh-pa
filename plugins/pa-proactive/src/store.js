import { DatabaseSync } from 'node:sqlite';
import { closeSync, existsSync, openSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { CoreError, atomicJson } from '@personal-agent/core';

const HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/;
const VALID_STATUSES = ['active', 'paused', 'resolved', 'open', 'waiting', 'done', 'dropped'];
const ACTIVE_STATUSES = new Set(['active', 'open', 'waiting']);
const VALID_PRIORITIES = ['low', 'normal', 'high'];

export const DEFAULT_ACCOUNT_PROACTIVE = {
  enabled: true,
  maxDailyProactive: 5,
  sweepIntervalMinutes: 120,
  quietHours: {
    enabled: true,
    start: '23:00',
    end: '07:00',
    timeZone: 'Asia/Shanghai',
  },
  dispatchRules: [],
  note: '',
};

function validTime(value, fallback) {
  return typeof value === 'string' && HHMM.test(value) ? value : fallback;
}

function validTimeZone(value, fallback) {
  if (typeof value !== 'string' || !value.trim()) return fallback;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value }).format(new Date());
    return value;
  } catch {
    return fallback;
  }
}

function parseMinutes(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

function localClockInZone(ms, timeZone) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(new Date(ms));
  const h = Number(parts.find(p => p.type === 'hour')?.value ?? '0') % 24;
  const m = Number(parts.find(p => p.type === 'minute')?.value ?? '0');
  const s = Number(parts.find(p => p.type === 'second')?.value ?? '0');
  return { minutes: h * 60 + m, seconds: s, ms: ((ms % 1000) + 1000) % 1000 };
}

export function isInQuietHours(quietHours, now = new Date()) {
  if (!quietHours?.enabled) return false;
  const start = parseMinutes(quietHours.start);
  const end = parseMinutes(quietHours.end);
  if (start === end) return false;
  const current = localClockInZone(now.getTime(), quietHours.timeZone || 'Asia/Shanghai').minutes;
  return start < end ? current >= start && current < end : current >= start || current < end;
}

export function evaluateProactiveGate(config, todayNotifiedCount, priority = 'normal', now = new Date()) {
  if (!config.enabled) return { allowed: false, reason: 'proactive_disabled' };
  if (priority === 'high') return { allowed: true };
  if (isInQuietHours(config.quietHours, now)) {
    return { allowed: false, reason: 'quiet_hours', deferMinutes: 30 };
  }
  if (todayNotifiedCount >= config.maxDailyProactive) {
    return { allowed: false, reason: 'daily_limit_reached', deferMinutes: 60 };
  }
  return { allowed: true };
}

function testRule(rule, haystack) {
  if (!rule?.pattern) return false;
  if (rule.isRegex) {
    try { return new RegExp(rule.pattern, 'i').test(haystack); }
    catch { return false; }
  }
  return haystack.toLowerCase().includes(rule.pattern.toLowerCase());
}

/**
 * Evaluate include/exclude dispatch rules for non-chat events.
 * Exclude rules always take precedence over include rules.
 */
export function matchDispatchRules(meta, rules = []) {
  if (!Array.isArray(rules) || !rules.length) return undefined;
  const scoped = rules.filter(r => !r.source || r.source === meta?.sourceId);
  if (!scoped.length) return undefined;
  const p = meta?.payload ?? {};
  const text = [meta?.subject, p.from, p.title, p.text].filter(v => typeof v === 'string' && v.length > 0).join('\n').slice(0, 2000);
  if (!text) return undefined;
  for (const rule of scoped) {
    if (rule.mode === 'exclude' && testRule(rule, text)) return 'buffered';
  }
  for (const rule of scoped) {
    if (rule.mode === 'include' && testRule(rule, text)) return 'immediate';
  }
  return undefined;
}

/**
 * Compute the next aligned sweep window and push past quietHours if enabled.
 */
export function resolveBufferedWindow(receivedIso, options = {}) {
  const interval = typeof options.intervalMinutes === 'number' && Number.isInteger(options.intervalMinutes) && options.intervalMinutes >= 1
    ? options.intervalMinutes
    : DEFAULT_ACCOUNT_PROACTIVE.sweepIntervalMinutes;
  const timeZone = options.quietHours?.timeZone || 'UTC';
  const receivedMs = Date.parse(receivedIso);
  const clock = localClockInZone(receivedMs, timeZone);
  const nextSlotMin = (Math.floor(clock.minutes / interval) + 1) * interval;
  let candidateMs = receivedMs + (nextSlotMin - clock.minutes) * 60_000 - clock.seconds * 1000 - clock.ms;

  const qh = options.quietHours;
  if (qh?.enabled) {
    const start = parseMinutes(qh.start);
    const end = parseMinutes(qh.end);
    if (start !== end) {
      const candMin = localClockInZone(candidateMs, timeZone).minutes;
      const inQuiet = start < end ? candMin >= start && candMin < end : candMin >= start || candMin < end;
      if (inQuiet) {
        const deltaMin = (end - candMin + 1440) % 1440;
        candidateMs += deltaMin * 60_000;
      }
    }
  }
  return new Date(candidateMs).toISOString();
}

function normalizeRules(raw, fallback) {
  if (!Array.isArray(raw)) return fallback;
  const out = [];
  const seen = new Set();
  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const id = typeof item.id === 'string' ? item.id.trim().slice(0, 64) : '';
    const mode = item.mode === 'include' || item.mode === 'exclude' ? item.mode : undefined;
    const pattern = typeof item.pattern === 'string' ? item.pattern.trim().slice(0, 120) : '';
    const isRegex = item.isRegex === true;
    const source = typeof item.source === 'string' && item.source.trim() ? item.source.trim().slice(0, 64) : undefined;
    if (!id || !mode || !pattern || seen.has(id)) continue;
    if (isRegex) {
      try { new RegExp(pattern, 'i'); } catch { continue; }
    }
    seen.add(id);
    out.push({ id, mode, pattern, ...(isRegex ? { isRegex: true } : {}), ...(source ? { source } : {}) });
    if (out.length >= 50) break;
  }
  return out;
}

function normalizeConfig(raw, base = DEFAULT_ACCOUNT_PROACTIVE) {
  const qh = raw.quietHours && typeof raw.quietHours === 'object' && !Array.isArray(raw.quietHours) ? raw.quietHours : {};
  let quietHours = {
    enabled: typeof qh.enabled === 'boolean' ? qh.enabled : base.quietHours.enabled,
    start: validTime(qh.start, base.quietHours.start),
    end: validTime(qh.end, base.quietHours.end),
    timeZone: validTimeZone(qh.timeZone, base.quietHours.timeZone),
  };
  if (typeof raw.quiet_hours === 'string') {
    const trimmed = raw.quiet_hours.trim();
    if (!trimmed) {
      quietHours = { ...quietHours, enabled: false };
    } else {
      const m = trimmed.match(/^([01]\d|2[0-3]):([0-5]\d)\s*-\s*([01]\d|2[0-3]):([0-5]\d)$/);
      if (!m) throw new CoreError('invalid_dispatch_rules');
      quietHours = { ...quietHours, enabled: true, start: `${m[1]}:${m[2]}`, end: `${m[3]}:${m[4]}` };
    }
  }
  const maxDaily = raw.maxDailyProactive ?? raw.max_daily_proactive;
  const sweepMin = raw.sweepIntervalMinutes ?? raw.sweep_interval_minutes;
  if (raw.enabled !== undefined && typeof raw.enabled !== 'boolean') throw new CoreError('invalid_dispatch_rules');
  if (maxDaily !== undefined && (typeof maxDaily !== 'number' || !Number.isInteger(maxDaily) || maxDaily < 0 || maxDaily > 50)) {
    throw new CoreError('invalid_dispatch_rules');
  }
  if (sweepMin !== undefined && (typeof sweepMin !== 'number' || !Number.isInteger(sweepMin) || sweepMin < 15 || sweepMin > 1440)) {
    throw new CoreError('invalid_dispatch_rules');
  }
  if (raw.note !== undefined && (typeof raw.note !== 'string' || raw.note.length > 1000)) {
    throw new CoreError('invalid_dispatch_rules');
  }
  return {
    enabled: typeof raw.enabled === 'boolean' ? raw.enabled : base.enabled,
    maxDailyProactive: maxDaily ?? base.maxDailyProactive,
    sweepIntervalMinutes: sweepMin ?? base.sweepIntervalMinutes,
    quietHours,
    dispatchRules: normalizeRules(raw.dispatchRules, base.dispatchRules),
    note: typeof raw.note === 'string' ? raw.note.trim() : base.note,
  };
}

function formatDispatchRulesSummary(config) {
  return {
    enabled: config.enabled,
    quiet_hours: config.quietHours.enabled ? `${config.quietHours.start}-${config.quietHours.end}` : '',
    quietHours: config.quietHours,
    max_daily_proactive: config.maxDailyProactive,
    sweep_interval_minutes: config.sweepIntervalMinutes,
    rules: config.dispatchRules,
    note: config.note,
  };
}

export class ProactiveStore {
  constructor(core) {
    this.core = core;
    this.configFile = join(core.accountDir, 'proactive.json');
    const dbPath = join(core.botDir, 'proactive.sqlite3');
    closeSync(openSync(dbPath, 'a', 0o600));
    this.db = new DatabaseSync(dbPath);
    this.db.exec(`PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL;
      CREATE TABLE IF NOT EXISTS tracking_items(
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        context TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'active',
        priority TEXT NOT NULL DEFAULT 'normal',
        next_check_at TEXT,
        interval_minutes INTEGER,
        last_checked_at TEXT,
        last_notified_at TEXT,
        last_reported_summary TEXT,
        last_reported_source_at TEXT,
        notify_count INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS tracking_notifications(
        id TEXT PRIMARY KEY,
        tracking_id TEXT NOT NULL,
        notified_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS tracking_due ON tracking_items(status, next_check_at);
      CREATE INDEX IF NOT EXISTS tracking_notifications_time ON tracking_notifications(notified_at);`);
  }
  readConfig() {
    if (!existsSync(this.configFile)) return structuredClone(DEFAULT_ACCOUNT_PROACTIVE);
    try {
      const raw = JSON.parse(readFileSync(this.configFile, 'utf8'));
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return structuredClone(DEFAULT_ACCOUNT_PROACTIVE);
      return normalizeConfig(raw);
    } catch {
      return structuredClone(DEFAULT_ACCOUNT_PROACTIVE);
    }
  }
  writeConfig(patch) {
    if (!patch || typeof patch !== 'object' || Array.isArray(patch)) throw new CoreError('invalid_dispatch_rules');
    const next = normalizeConfig(patch, this.readConfig());
    atomicJson(this.configFile, next);
    return next;
  }
  read() {
    const config = this.readConfig();
    return {
      version: 2,
      config,
      dispatch_rules: formatDispatchRulesSummary(config),
      tracked_items: this.listItems({ status: 'all' }),
    };
  }
  getItem(id) {
    const row = this.db.prepare('SELECT * FROM tracking_items WHERE id=?').get(id);
    if (!row) throw new CoreError('tracked_item_not_found', 404);
    return { ...row, note: row.context };
  }
  listItems({ status = 'all' } = {}) {
    let rows;
    if (!status || status === 'all') {
      rows = this.db.prepare('SELECT * FROM tracking_items ORDER BY updated_at DESC LIMIT 100').all();
    } else if (status === 'active') {
      rows = this.db.prepare("SELECT * FROM tracking_items WHERE status IN ('active','open','waiting') ORDER BY updated_at DESC LIMIT 100").all();
    } else if (status === 'resolved') {
      rows = this.db.prepare("SELECT * FROM tracking_items WHERE status IN ('resolved','done','dropped') ORDER BY updated_at DESC LIMIT 100").all();
    } else {
      rows = this.db.prepare('SELECT * FROM tracking_items WHERE status=? ORDER BY updated_at DESC LIMIT 100').all(status);
    }
    return rows.map(r => ({ ...r, note: r.context }));
  }
  trackItem({ title, context, note, status = 'active', priority = 'normal', next_check_at, interval_minutes, delay_seconds } = {}) {
    if (typeof title !== 'string' || !title.trim() || title.length > 200) throw new CoreError('invalid_tracked_title');
    if (!VALID_STATUSES.includes(status)) throw new CoreError('invalid_tracked_status');
    const safePriority = VALID_PRIORITIES.includes(priority) ? priority : 'normal';
    const text = typeof context === 'string' ? context : (typeof note === 'string' ? note : '');
    const interval = typeof interval_minutes === 'number' && Number.isInteger(interval_minutes) && interval_minutes >= 1 ? interval_minutes : null;
    let nextCheckAt = null;
    if (typeof delay_seconds === 'number' && Number.isFinite(delay_seconds) && delay_seconds >= 1) {
      nextCheckAt = new Date(Date.now() + Math.floor(delay_seconds * 1000)).toISOString();
    } else if (typeof next_check_at === 'string' && !Number.isNaN(Date.parse(next_check_at))) {
      nextCheckAt = new Date(next_check_at).toISOString();
    } else if (interval) {
      nextCheckAt = new Date(Date.now() + interval * 60_000).toISOString();
    }
    const id = randomUUID();
    const now = new Date().toISOString();
    this.db.prepare(
      `INSERT INTO tracking_items
        (id, title, context, status, priority, next_check_at, interval_minutes, last_checked_at, last_notified_at, last_reported_summary, last_reported_source_at, notify_count, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, NULL, NULL, NULL, NULL, 0, ?, ?)`,
    ).run(id, title.trim(), text.trim().slice(0, 4000), status, safePriority, nextCheckAt, interval, now, now);
    const created = this.getItem(id);
    this.core.notifyActivityChanged?.({ source: 'proactive', bucket: 'scheduled' });
    return created;
  }
  updateItem({ id, status, context, note, title, priority, next_check_at, interval_minutes, last_reported_summary, last_reported_source_at } = {}) {
    const existing = this.getItem(id);
    const nextStatus = status !== undefined ? status : existing.status;
    if (!VALID_STATUSES.includes(nextStatus)) throw new CoreError('invalid_tracked_status');
    const nextTitle = title !== undefined ? title : existing.title;
    if (typeof nextTitle !== 'string' || !nextTitle.trim() || nextTitle.length > 200) throw new CoreError('invalid_tracked_title');
    const nextContext = context !== undefined ? String(context) : (note !== undefined ? String(note) : existing.context);
    const nextPriority = priority !== undefined && VALID_PRIORITIES.includes(priority) ? priority : existing.priority;
    let nextCheck = existing.next_check_at;
    if (next_check_at === null) nextCheck = null;
    else if (typeof next_check_at === 'string' && !Number.isNaN(Date.parse(next_check_at))) nextCheck = new Date(next_check_at).toISOString();
    const nextInterval = interval_minutes === null
      ? null
      : (typeof interval_minutes === 'number' && Number.isInteger(interval_minutes) && interval_minutes >= 1 ? interval_minutes : existing.interval_minutes);
    const nextReportedSummary = last_reported_summary === null
      ? null
      : (typeof last_reported_summary === 'string' ? last_reported_summary.trim().slice(0, 1000) : existing.last_reported_summary);
    const nextReportedSourceAt = last_reported_source_at === null
      ? null
      : (typeof last_reported_source_at === 'string' ? last_reported_source_at.trim().slice(0, 200) : existing.last_reported_source_at);
    const now = new Date().toISOString();
    this.db.prepare(
      `UPDATE tracking_items
       SET title=?, context=?, status=?, priority=?, next_check_at=?, interval_minutes=?, last_reported_summary=?, last_reported_source_at=?, updated_at=?
       WHERE id=?`,
    ).run(nextTitle.trim(), nextContext.trim().slice(0, 4000), nextStatus, nextPriority, nextCheck, nextInterval, nextReportedSummary, nextReportedSourceAt, now, id);
    const updated = this.getItem(id);
    const isResolved = ['resolved', 'done', 'dropped'].includes(nextStatus);
    const wasResolved = ['resolved', 'done', 'dropped'].includes(existing.status);
    if (isResolved && !wasResolved) {
      this.core.emitActivityEvent?.({
        dedupe_key: `proactive:${id}:resolved:${now}`,
        source: 'proactive',
        source_id: id,
        category: 'proactive',
        status: 'completed',
        title: updated.title,
        summary: '主动追踪已关闭',
        occurred_at: now,
        meta: { status: nextStatus, priority: updated.priority },
      });
    } else {
      this.core.notifyActivityChanged?.({ source: 'proactive', bucket: 'scheduled' });
    }
    return updated;
  }
  dispatchRules(patch) {
    if (!patch || !Object.keys(patch).length) return formatDispatchRulesSummary(this.readConfig());
    return formatDispatchRulesSummary(this.writeConfig(patch));
  }
  manageDispatchRule({ action, mode, pattern, is_regex, source, id } = {}) {
    const current = this.readConfig();
    if (action === 'list') {
      return { sweepIntervalMinutes: current.sweepIntervalMinutes, rules: current.dispatchRules };
    }
    if (action === 'remove') {
      if (typeof id !== 'string' || !id.trim()) throw new CoreError('invalid_dispatch_rule_id');
      const next = current.dispatchRules.filter(r => r.id !== id.trim());
      if (next.length === current.dispatchRules.length) throw new CoreError('dispatch_rule_not_found', 404);
      const saved = this.writeConfig({ dispatchRules: next });
      return { removed: id.trim(), rules: saved.dispatchRules };
    }
    if (action !== 'add') throw new CoreError('invalid_dispatch_rule_action');
    if (mode !== 'include' && mode !== 'exclude') throw new CoreError('invalid_dispatch_rule_mode');
    const trimmed = typeof pattern === 'string' ? pattern.trim() : '';
    if (!trimmed || trimmed.length > 120) throw new CoreError('invalid_dispatch_rule_pattern');
    if (is_regex) {
      try { new RegExp(trimmed, 'i'); } catch { throw new CoreError('invalid_dispatch_rule_regex'); }
    }
    if (current.dispatchRules.length >= 50) throw new CoreError('dispatch_rule_limit_reached');
    const rule = {
      id: randomUUID().slice(0, 8),
      mode,
      pattern: trimmed,
      ...(is_regex ? { isRegex: true } : {}),
      ...(typeof source === 'string' && source.trim() ? { source: source.trim().slice(0, 64) } : {}),
    };
    const saved = this.writeConfig({ dispatchRules: [...current.dispatchRules, rule] });
    return { added: rule, rules: saved.dispatchRules };
  }
  notifiedCountSince(sinceIso) {
    const row = this.db.prepare('SELECT count(*) AS c FROM tracking_notifications WHERE notified_at >= ?').get(sinceIso);
    return Number(row?.c ?? 0);
  }
  /**
   * Scan due proactive tracking items against quietHours and daily caps.
   * Deferred items are pushed forward; allowed items enqueue `proactive.check` into Core Inbox.
   */
  scan(now = new Date()) {
    if (this.core.isPaused?.()) return { checked: 0, enqueued: 0, deferred: 0, paused: true };
    const nowIso = now.toISOString();
    const due = this.db.prepare(
      "SELECT * FROM tracking_items WHERE status IN ('active','open','waiting') AND next_check_at IS NOT NULL AND next_check_at <= ? ORDER BY next_check_at ASC",
    ).all(nowIso);
    if (!due.length) return { checked: 0, enqueued: 0, deferred: 0 };
    const config = this.readConfig();
    const startOfDay = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();
    let todayNotified = typeof this.core.publishedProactiveCountSince === 'function'
      ? this.core.publishedProactiveCountSince(startOfDay)
      : this.notifiedCountSince(startOfDay);
    let enqueued = 0;
    let deferred = 0;
    for (const item of due) {
      const gate = evaluateProactiveGate(config, todayNotified, item.priority, now);
      if (!gate.allowed) {
        if (gate.deferMinutes) {
          const deferredIso = new Date(now.getTime() + gate.deferMinutes * 60_000).toISOString();
          this.db.prepare('UPDATE tracking_items SET next_check_at=?, updated_at=? WHERE id=?').run(deferredIso, nowIso, item.id);
          deferred += 1;
        }
        continue;
      }
      const nextCheckAt = item.interval_minutes
        ? new Date(now.getTime() + item.interval_minutes * 60_000).toISOString()
        : null;
      const nextCount = Number(item.notify_count ?? 0) + 1;
      this.db.prepare(
        'UPDATE tracking_items SET last_checked_at=?, last_notified_at=?, next_check_at=?, notify_count=?, updated_at=? WHERE id=?',
      ).run(nowIso, nowIso, nextCheckAt, nextCount, nowIso, item.id);
      this.db.prepare('INSERT INTO tracking_notifications VALUES(?,?,?)').run(randomUUID(), item.id, nowIso);
      const eventId = `proactive_${item.id.replace(/[^a-zA-Z0-9_-]/g, '')}_${nextCount}`.slice(0, 80);
      const ruleDecision = matchDispatchRules(
        { source: 'proactive', type: 'proactive.check', title: item.title, text: item.context },
        config.dispatchRules,
      );
      const isBuffered = item.priority !== 'high' && (ruleDecision === 'buffered' || (ruleDecision === null && item.priority === 'low'));
      const bufferedWindow = isBuffered
        ? resolveBufferedWindow(nowIso, { sweepIntervalMinutes: config.sweepIntervalMinutes, quietHours: config.quietHours })
        : null;
      this.core.postEvent({
        id: eventId,
        source: 'proactive',
        dispatch_mode: isBuffered ? 'buffered' : 'immediate',
        eligible_at: bufferedWindow?.eligibleAt ?? null,
        window_id: bufferedWindow?.windowId ?? null,
        payload: {
          type: 'proactive.check',
          tracking_id: item.id,
          title: item.title,
          context: item.context,
          priority: item.priority,
          last_reported_summary: item.last_reported_summary,
          last_reported_source_at: item.last_reported_source_at,
          checked_at: nowIso,
        },
      });
      this.core.emitActivityEvent?.({
        dedupe_key: `proactive:${item.id}:scan:${nextCount}`,
        source: 'proactive',
        source_id: item.id,
        category: 'proactive',
        status: 'info',
        title: item.title,
        summary: '已触发主动巡检',
        occurred_at: nowIso,
        meta: { priority: item.priority, notify_count: nextCount },
      });
      todayNotified += 1;
      enqueued += 1;
    }
    return { checked: due.length, enqueued, deferred };
  }
  contextSummary({ run } = {}) {
    const config = this.readConfig();
    const active = this.listItems({ status: 'active' }).slice(0, 15);
    const summary = formatDispatchRulesSummary(config);
    if (!active.length && config.enabled && !summary.quiet_hours && !config.note && !config.dispatchRules.length) return '';
    const isProactiveRun = run?.source === 'proactive';
    const lines = ['## Proactive Tracking & Dispatch Rules'];
    const ruleBits = [
      `enabled=${summary.enabled}`,
      ...(summary.quiet_hours ? [`quiet_hours=${summary.quiet_hours}`] : []),
      `max_daily=${summary.max_daily_proactive}`,
      `sweep=${summary.sweep_interval_minutes}m`,
    ];
    lines.push(`- Policy: ${ruleBits.join(', ')}`);
    if (summary.rules?.length) {
      lines.push(`- Filters: ${summary.rules.map(r => `${r.mode}:${r.pattern}`).join(', ')}`);
    }
    if (summary.note) lines.push(`- Note: ${summary.note}`);
    if (active.length) {
      lines.push('Tracked items:');
      for (const i of active) {
        if (isProactiveRun) {
          const last = i.last_reported_summary ? ` | last: ${i.last_reported_summary.slice(0, 120)}` : '';
          lines.push(`- [${i.id}] ${i.title} (${i.priority}, every ${i.interval_minutes}m, next: ${i.next_check_at})${last}`);
        } else {
          lines.push(`- [${i.id}] ${i.title} (${i.priority}, every ${i.interval_minutes}m)`);
        }
      }
    }
    return lines.join('\n');
  }
  activityItems() {
    const rows = this.db.prepare(
      "SELECT * FROM tracking_items WHERE status IN ('active','open','waiting','paused') ORDER BY next_check_at ASC, updated_at DESC LIMIT 100",
    ).all();
    return rows.map(item => ({
      id: `proactive:${item.id}`,
      source: 'proactive',
      source_id: item.id,
      category: 'proactive',
      bucket: 'scheduled',
      status: item.status === 'paused' ? 'paused' : 'scheduled',
      title: item.title,
      summary: String(item.last_reported_summary || item.context || '').slice(0, 240),
      created_at: item.created_at,
      updated_at: item.updated_at,
      occurred_at: item.updated_at,
      next_run_at: item.next_check_at ?? null,
      meta: {
        priority: item.priority,
        interval_minutes: item.interval_minutes,
        notify_count: Number(item.notify_count ?? 0),
        last_checked_at: item.last_checked_at ?? null,
      },
      actions: item.status === 'paused'
        ? [{ id: 'resume', label: '恢复' }, { id: 'resolve', label: '关闭', danger: true }]
        : [{ id: 'scan_now', label: '立即巡检' }, { id: 'pause', label: '暂停' }, { id: 'resolve', label: '关闭', danger: true }],
    }));
  }
  close() { this.db.close(); }
}

export function attachProactive(core, gateway, { pollMs = 15000 } = {}) {
  const store = new ProactiveStore(core);
  const interval = pollMs > 0 ? setInterval(() => {
    try { store.scan(); } catch (err) { console.error(JSON.stringify({ event: 'proactive.scan_failed', code: err?.code ?? err?.message })); }
  }, pollMs) : null;
  interval?.unref?.();
  const cleanups = [
    () => { if (interval) clearInterval(interval); },
    () => store.close(),
    core.registerContext('proactive', ({ run } = {}) => store.contextSummary({ run })),
    core.registerActivityProvider?.('proactive', () => store.activityItems()),
    core.registerActivityAction?.('proactive', ({ sourceId, action }) => {
      if (action === 'pause') return store.updateItem({ id: sourceId, status: 'paused' });
      if (action === 'resume') return store.updateItem({ id: sourceId, status: 'active' });
      if (action === 'resolve') return store.updateItem({ id: sourceId, status: 'resolved' });
      if (action === 'scan_now') {
        store.updateItem({ id: sourceId, status: 'active', next_check_at: new Date().toISOString() });
        return store.scan();
      }
      throw new CoreError('invalid_activity_action');
    }),
    ...(typeof core.registerSearchProvider === 'function' ? [core.registerSearchProvider('proactive', ({ query, limit }) => {
      const q = query.toLowerCase();
      return store.listItems({ status: 'all' })
        .filter(i => `${i.title}\n${i.context}\n${i.last_reported_summary ?? ''}`.toLowerCase().includes(q))
        .slice(0, limit);
    })] : []),
    core.registerTool({
      name: 'track_item',
      description: 'Record an ongoing topic, deadline, or follow-up item to proactively check on a schedule (respecting quiet hours and daily proactive caps).',
      parameters: {
        type: 'object',
        properties: {
          title: { type: 'string', description: 'Short descriptive title of what is being tracked.' },
          context: { type: 'string', description: 'Relevant details, goals, or check criteria.' },
          note: { type: 'string', description: 'Alias for context.' },
          status: { type: 'string', enum: ['active', 'paused', 'open', 'waiting'] },
          priority: { type: 'string', enum: ['low', 'normal', 'high'] },
          next_check_at: { type: 'string', description: 'ISO-8601 timestamp for the next proactive check.' },
          delay_seconds: { type: 'number', description: 'Optional convenience delay in seconds for the next check.' },
          interval_minutes: { type: 'integer', minimum: 1, description: 'Optional recurring check interval in minutes.' },
        },
        required: ['title'],
        additionalProperties: false,
      },
      execute: args => store.trackItem(args),
    }),
    core.registerTool({
      name: 'list_tracked_items',
      description: 'List active, paused, resolved, or all proactive tracking items for this bot.',
      parameters: {
        type: 'object',
        properties: {
          status: { type: 'string', enum: ['all', 'active', 'paused', 'resolved'] },
        },
        additionalProperties: false,
      },
      execute: args => ({ items: store.listItems(args) }),
    }),
    core.registerTool({
      name: 'update_tracked_item',
      description: 'Update status, context, next check schedule, or last_reported_summary of a tracked item.',
      parameters: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          status: { type: 'string', enum: ['active', 'paused', 'resolved', 'open', 'waiting', 'done', 'dropped'] },
          title: { type: 'string' },
          context: { type: 'string' },
          note: { type: 'string' },
          priority: { type: 'string', enum: ['low', 'normal', 'high'] },
          next_check_at: { type: ['string', 'null'] },
          interval_minutes: { type: ['integer', 'null'] },
          last_reported_summary: { type: ['string', 'null'] },
          last_reported_source_at: { type: ['string', 'null'] },
        },
        required: ['id'],
        additionalProperties: false,
      },
      execute: args => store.updateItem(args),
    }),
    core.registerTool({
      name: 'pa_dispatch_rules',
      description: 'Read or update proactive outreach settings (enabled, quiet_hours e.g. "23:00-07:00", max_daily_proactive, sweep_interval_minutes, note).',
      parameters: {
        type: 'object',
        properties: {
          enabled: { type: 'boolean' },
          quiet_hours: { type: 'string', description: 'HH:MM-HH:MM range, or empty string to disable quiet hours.' },
          max_daily_proactive: { type: 'integer' },
          sweep_interval_minutes: { type: 'integer' },
          note: { type: 'string' },
        },
        additionalProperties: false,
      },
      execute: args => store.dispatchRules(args),
    }),
    core.registerTool({
      name: 'manage_dispatch_rules',
      description: 'List, add, or remove Event Inbox dispatch rules (include/exclude keywords or regex) deciding immediate vs buffered sweep. Exclude always overrides include.',
      parameters: {
        type: 'object',
        properties: {
          action: { type: 'string', enum: ['list', 'add', 'remove'] },
          mode: { type: 'string', enum: ['include', 'exclude'] },
          pattern: { type: 'string' },
          is_regex: { type: 'boolean' },
          source: { type: 'string' },
          id: { type: 'string' },
        },
        required: ['action'],
        additionalProperties: false,
      },
      execute: args => store.manageDispatchRule(args),
    }),
  ];
  if (gateway?.registerRoute) {
    cleanups.push(
      gateway.registerRoute({ method: 'GET', path: '/api/v1/proactive', handler: () => store.read() }),
      gateway.registerRoute({
        method: 'POST',
        path: '/api/v1/proactive',
        handler: ({ body }) => body?.dispatch_rules ? { dispatch_rules: store.dispatchRules(body.dispatch_rules) } : store.trackItem(body),
      }),
      gateway.registerRoute({ method: 'POST', path: '/api/v1/proactive/scan', handler: () => store.scan() }),
      gateway.registerRoute({ method: 'GET', path: '/api/v1/proactive/rules', handler: () => store.manageDispatchRule({ action: 'list' }) }),
      gateway.registerRoute({ method: 'POST', path: '/api/v1/proactive/rules', handler: ({ body }) => store.manageDispatchRule(body) }),
    );
  }
  return { store, dispose() { for (const off of cleanups.reverse()) off?.(); } };
}
