import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { CoreError, atomicJson } from '@personal-agent/core';

const validKey = key => typeof key === 'string' && /^[a-zA-Z0-9_.\u4e00-\u9fff-]{1,80}$/.test(key.trim());

const PREFERENCE_SIGNAL_RE = /(?:以后|请记住|记住|不要再|别再|默认用|我习惯|我更喜欢|偏好|always\b|never\b|remember\s+that\b|from\s+now\s+on\b|i\s+prefer\b)/i;

function readJson(path, fallback) {
  if (!existsSync(path)) return fallback();
  return JSON.parse(readFileSync(path, 'utf8'));
}

function normalizeMemoryText(text) {
  return String(text ?? '')
    .toLowerCase()
    .replace(/[\s\p{P}\p{S}]+/gu, '')
    .trim();
}

function slugKeyFromText(text) {
  const cleaned = text.trim().replace(/[^\w\u4e00-\u9fff]+/g, '_').replace(/^_+|_+$/g, '');
  return (cleaned.slice(0, 24) || 'pref') + '_' + Math.abs([...text].reduce((h, c) => ((h << 5) - h + c.charCodeAt(0)) | 0, 0)).toString(36).slice(0, 5);
}

/**
 * Tiered Personal Agent memory store:
 * - Account global memory: ~/.ds-dot/accounts/<acc>/memory/global.json (with revision history)
 * - Bot memory: ~/.ds-dot/accounts/<acc>/bots/<bot>/memory/bot-note.json (with revision history)
 * - Reported log: ~/.ds-dot/accounts/<acc>/bots/<bot>/memory/reported.json (anti-duplicate proactive alerts)
 * - Memory candidates: ~/.ds-dot/accounts/<acc>/memory/candidates.json (auto-distilled & revisable)
 */
export class MemoryStore {
  constructor(core) {
    this.core = core;
    this.accountMemDir = join(core.accountDir, 'memory');
    this.botMemDir = join(core.botDir, 'memory');
    mkdirSync(this.accountMemDir, { recursive: true, mode: 0o700 });
    mkdirSync(this.botMemDir, { recursive: true, mode: 0o700 });
    this.accountFile = join(this.accountMemDir, 'global.json');
    this.botFile = join(this.botMemDir, 'bot-note.json');
    this.reportedFile = join(this.botMemDir, 'reported.json');
    this.candidatesFile = join(this.accountMemDir, 'candidates.json');
    this.dreamFile = join(this.botMemDir, 'dream-state.json');
    this.changeLogFile = join(this.botMemDir, 'change-log.json');
    this.wikiFile = join(this.accountMemDir, 'wiki-entities.json');
  }
  readAccount() {
    return readJson(this.accountFile, () => ({ version: 1, topics: {} }));
  }
  readBot() {
    return readJson(this.botFile, () => ({ version: 1, notes: {} }));
  }
  readReported() {
    return readJson(this.reportedFile, () => ({ version: 1, items: [] }));
  }
  readCandidates() {
    return readJson(this.candidatesFile, () => ({ version: 1, last_distilled_seq: 0, items: [] }));
  }
  readDreamState() {
    return readJson(this.dreamFile, () => ({ version: 1, last_dream_at: null, last_summary: null }));
  }
  readChangeLog() {
    return readJson(this.changeLogFile, () => ({ version: 1, items: [] }));
  }
  readWiki() {
    return readJson(this.wikiFile, () => ({ version: 1, entities: {} }));
  }
  listEntities({ kind } = {}) {
    const entities = Object.values(this.readWiki().entities);
    const filtered = kind ? entities.filter(e => e.kind === kind) : entities;
    return filtered.sort((a, b) => String(b.updated_at ?? '').localeCompare(String(a.updated_at ?? '')));
  }
  readEntity(slug) {
    const key = typeof slug === 'string' ? slug.trim().toLowerCase() : '';
    if (!key) return null;
    return this.readWiki().entities[key] ?? null;
  }
  upsertEntity({ slug, title, kind = 'topic', summary, body, links = [], evidence = [] } = {}) {
    const key = typeof slug === 'string' ? slug.trim().toLowerCase().replace(/[^a-z0-9_\-:.]/g, '-') : '';
    if (!key) throw new CoreError('invalid_entity_slug');
    const cleanBody = typeof body === 'string' ? body.trim() : '';
    if (!cleanBody) throw new CoreError('invalid_entity_body');
    const data = this.readWiki();
    const prev = data.entities[key] ?? null;
    const cleanLinks = Array.isArray(links)
      ? [...new Set(links.map(l => String(l ?? '').trim().toLowerCase()).filter(l => l && l !== key))].slice(0, 30)
      : (prev?.links ?? []);
    const now = new Date().toISOString();
    const entry = {
      slug: key,
      title: typeof title === 'string' && title.trim() ? title.trim().slice(0, 120) : (prev?.title ?? key),
      kind: typeof kind === 'string' && kind.trim() ? kind.trim().slice(0, 32) : (prev?.kind ?? 'topic'),
      summary: typeof summary === 'string' && summary.trim() ? summary.trim().slice(0, 160) : cleanBody.slice(0, 120),
      body: cleanBody.slice(0, 8000),
      links: cleanLinks,
      evidence: Array.isArray(evidence) ? [...new Set([...(prev?.evidence ?? []), ...evidence.map(String)])].slice(-20) : (prev?.evidence ?? []),
      revision: (prev?.revision ?? 0) + 1,
      updated_at: now,
    };
    data.entities[key] = entry;
    atomicJson(this.wikiFile, data);
    return { entity: entry, previous: prev };
  }
  deleteEntity(slug) {
    const key = typeof slug === 'string' ? slug.trim().toLowerCase() : '';
    if (!key) throw new CoreError('invalid_entity_slug');
    const data = this.readWiki();
    const prev = data.entities[key] ?? null;
    if (!prev) return { deleted: false, slug: key };
    delete data.entities[key];
    atomicJson(this.wikiFile, data);
    return { deleted: true, slug: key, previous: prev };
  }
  findBrokenLinks() {
    const entities = this.readWiki().entities;
    const broken = [];
    for (const entity of Object.values(entities)) {
      for (const target of entity.links ?? []) {
        if (!Object.prototype.hasOwnProperty.call(entities, target)) {
          broken.push({ from: entity.slug, missing: target });
        }
      }
    }
    return broken;
  }
  _recordChange({ scope, key, action, summary, prevEntry, nextEntry, changedAt }) {
    const changeId = randomUUID();
    const log = this.readChangeLog();
    log.items.unshift({
      change_id: changeId,
      scope,
      key,
      action,
      summary,
      prev_entry: prevEntry ?? null,
      next_entry: nextEntry ?? null,
      changed_at: changedAt,
      reverted: false,
    });
    if (log.items.length > 30) log.items.length = 30;
    atomicJson(this.changeLogFile, log);
    if (typeof this.core.record === 'function') {
      this.core.record('memory.changed', {
        change_id: changeId,
        scope,
        key,
        action,
        summary,
        changed_at: changedAt,
      });
      this.core.notify?.();
    }
    return changeId;
  }
  revertChange(changeId) {
    if (typeof changeId !== 'string' || !changeId.trim()) throw new CoreError('invalid_memory_change_id');
    const log = this.readChangeLog();
    const item = log.items.find(entry => entry.change_id === changeId.trim());
    if (!item) throw new CoreError('memory_change_not_found', 404);
    if (item.reverted) return { ok: true, already_reverted: true, change_id: item.change_id, scope: item.scope, key: item.key };
    const isAccount = item.scope === 'account';
    const file = isAccount ? this.accountFile : this.botFile;
    const data = isAccount ? this.readAccount() : this.readBot();
    const map = isAccount ? data.topics : data.notes;
    if (item.prev_entry) map[item.key] = item.prev_entry;
    else delete map[item.key];
    atomicJson(file, data);
    item.reverted = true;
    item.reverted_at = new Date().toISOString();
    atomicJson(this.changeLogFile, log);
    if (typeof this.core.record === 'function') {
      this.core.record('memory.reverted', { change_id: item.change_id, scope: item.scope, key: item.key });
      this.core.notify?.();
    }
    return { ok: true, reverted: true, change_id: item.change_id, scope: item.scope, key: item.key };
  }
  read({ scope = 'all', key } = {}) {
    if (!['all', 'account', 'bot'].includes(scope)) throw new CoreError('invalid_memory_scope');
    const account = scope !== 'bot' ? this.readAccount().topics : undefined;
    const bot = scope !== 'account' ? this.readBot().notes : undefined;
    if (key !== undefined) {
      if (!validKey(key)) throw new CoreError('invalid_memory_key');
      return {
        ...(account ? { account: account[key] ?? null } : {}),
        ...(bot ? { bot: bot[key] ?? null } : {}),
      };
    }
    return { ...(account ? { account } : {}), ...(bot ? { bot } : {}) };
  }
  update({ scope = 'bot', action = 'set', key, value, summary, evidence } = {}) {
    if (!['account', 'bot'].includes(scope)) throw new CoreError('invalid_memory_scope');
    if (!['set', 'delete'].includes(action)) throw new CoreError('invalid_memory_action');
    if (!validKey(key)) throw new CoreError('invalid_memory_key');
    const now = new Date().toISOString();
    const isAccount = scope === 'account';
    const file = isAccount ? this.accountFile : this.botFile;
    const data = isAccount ? this.readAccount() : this.readBot();
    const map = isAccount ? data.topics : data.notes;
    if (action === 'delete') {
      const prev = Object.hasOwn(map, key) ? structuredClone(map[key]) : null;
      const existed = Boolean(prev);
      delete map[key];
      atomicJson(file, data);
      let changeId = null;
      if (existed) {
        const displaySummary = `已删除「${prev.summary || key}」`;
        changeId = this._recordChange({ scope, key, action, summary: displaySummary, prevEntry: prev, nextEntry: null, changedAt: now });
      }
      return { scope, key, deleted: existed, ...(changeId ? { change_id: changeId } : {}) };
    }
    if (typeof value !== 'string' || !value.trim() || Buffer.byteLength(value) > 16384) throw new CoreError('invalid_memory_value');
    const prev = Object.hasOwn(map, key) ? structuredClone(map[key]) : null;
    const revisions = Array.isArray(prev?.revisions) ? [...prev.revisions] : [];
    if (prev && prev.value !== value.trim()) {
      revisions.push({ value: prev.value, updated_at: prev.updated_at });
      if (revisions.length > 5) revisions.splice(0, revisions.length - 5);
    }
    map[key] = {
      value: value.trim(),
      summary: typeof summary === 'string' && summary.trim() ? summary.trim().slice(0, 200) : value.trim().slice(0, 120),
      updated_at: now,
      ...(Array.isArray(evidence) && evidence.length ? { evidence: evidence.slice(0, 10) } : prev?.evidence ? { evidence: prev.evidence } : {}),
      ...(revisions.length ? { revisions } : {}),
    };
    atomicJson(file, data);
    const changeId = this._recordChange({ scope, key, action, summary: map[key].summary, prevEntry: prev, nextEntry: map[key], changedAt: now });
    return { scope, key, entry: map[key], change_id: changeId };
  }
  recordReported({ topic, summary, source_ref = null } = {}) {
    if (typeof topic !== 'string' || !topic.trim() || topic.length > 120) throw new CoreError('invalid_reported_topic');
    if (typeof summary !== 'string' || !summary.trim() || summary.length > 1000) throw new CoreError('invalid_reported_summary');
    const data = this.readReported();
    const entry = {
      id: randomUUID(),
      topic: topic.trim(),
      summary: summary.trim(),
      ...(source_ref ? { source_ref: String(source_ref).slice(0, 200) } : {}),
      reported_at: new Date().toISOString(),
    };
    data.items.unshift(entry);
    if (data.items.length > 100) data.items.length = 100;
    atomicJson(this.reportedFile, data);
    return entry;
  }
  listReported({ limit = 20 } = {}) {
    const max = Math.min(100, Math.max(1, Number.isInteger(limit) ? limit : 20));
    return this.readReported().items.slice(0, max);
  }
  proposeCandidate({ scope = 'account', key, value, summary, evidence = [] } = {}) {
    if (!['account', 'bot'].includes(scope)) throw new CoreError('invalid_memory_scope');
    if (typeof value !== 'string' || !value.trim() || Buffer.byteLength(value) > 4096) throw new CoreError('invalid_memory_value');
    const normalizedKey = key && validKey(key) ? key.trim() : slugKeyFromText(value);
    const data = this.readCandidates();
    const trimmed = value.trim();
    const existing = data.items.find(c => c.status === 'pending' && (c.key === normalizedKey || c.value === trimmed));
    const now = new Date().toISOString();
    if (existing) {
      existing.value = trimmed;
      existing.summary = typeof summary === 'string' && summary.trim() ? summary.trim().slice(0, 200) : trimmed.slice(0, 120);
      existing.evidence = [...new Set([...(existing.evidence ?? []), ...evidence])].slice(0, 10);
      existing.updated_at = now;
      atomicJson(this.candidatesFile, data);
      return existing;
    }
    const candidate = {
      id: randomUUID(),
      scope,
      key: normalizedKey,
      value: trimmed,
      summary: typeof summary === 'string' && summary.trim() ? summary.trim().slice(0, 200) : trimmed.slice(0, 120),
      evidence: Array.isArray(evidence) ? evidence.slice(0, 10) : [],
      status: 'pending',
      created_at: now,
      updated_at: now,
    };
    data.items.unshift(candidate);
    if (data.items.length > 100) data.items.length = 100;
    atomicJson(this.candidatesFile, data);
    return candidate;
  }
  listCandidates({ status = 'pending' } = {}) {
    const items = this.readCandidates().items;
    if (status === 'all') return items;
    return items.filter(c => c.status === status);
  }
  resolveCandidate(id, { action, key, value, summary, scope } = {}) {
    if (!['promote', 'dismiss'].includes(action)) throw new CoreError('invalid_candidate_action');
    const data = this.readCandidates();
    const candidate = data.items.find(c => c.id === id);
    if (!candidate) throw new CoreError('candidate_not_found', 404);
    const now = new Date().toISOString();
    if (action === 'dismiss') {
      candidate.status = 'dismissed';
      candidate.updated_at = now;
      atomicJson(this.candidatesFile, data);
      return { candidate };
    }
    const targetScope = scope ?? candidate.scope;
    const targetKey = key ?? candidate.key;
    const targetValue = value ?? candidate.value;
    const targetSummary = summary ?? candidate.summary;
    const saved = this.update({
      scope: targetScope,
      action: 'set',
      key: targetKey,
      value: targetValue,
      summary: targetSummary,
      evidence: candidate.evidence,
    });
    candidate.status = 'promoted';
    candidate.key = targetKey;
    candidate.value = targetValue;
    candidate.updated_at = now;
    atomicJson(this.candidatesFile, data);
    return { candidate, saved };
  }
  distillFromHistory() {
    if (typeof this.core.completedHistory !== 'function') return 0;
    const data = this.readCandidates();
    const lastSeq = Number(data.last_distilled_seq ?? 0);
    const completed = this.core.completedHistory();
    let maxSeq = lastSeq;
    let created = 0;
    for (const msg of completed) {
      if (msg.seq <= lastSeq) continue;
      if (msg.seq > maxSeq) maxSeq = msg.seq;
      if (msg.role !== 'user') continue;
      const text = String(msg.content ?? '').trim();
      if (text.length < 6 || text.length > 600) continue;
      if (!PREFERENCE_SIGNAL_RE.test(text)) continue;
      this.proposeCandidate({
        scope: 'account',
        value: text,
        summary: text.slice(0, 120),
        evidence: [`seq:${msg.seq}`, `event:${msg.event_id}`],
      });
      created += 1;
    }
    if (maxSeq > lastSeq) {
      const fresh = this.readCandidates();
      fresh.last_distilled_seq = maxSeq;
      atomicJson(this.candidatesFile, fresh);
    }
    return created;
  }
  search({ query, limit = 10 } = {}) {
    const q = String(query ?? '').toLowerCase();
    const hits = [];
    for (const [key, entry] of Object.entries(this.readAccount().topics)) {
      if (`${key}\n${entry.summary}\n${entry.value}`.toLowerCase().includes(q)) {
        hits.push({ scope: 'account', key, summary: entry.summary, value: entry.value, updated_at: entry.updated_at });
      }
    }
    for (const [key, entry] of Object.entries(this.readBot().notes)) {
      if (`${key}\n${entry.summary}\n${entry.value}`.toLowerCase().includes(q)) {
        hits.push({ scope: 'bot', key, summary: entry.summary, value: entry.value, updated_at: entry.updated_at });
      }
    }
    for (const r of this.readReported().items) {
      if (`${r.topic}\n${r.summary}`.toLowerCase().includes(q)) {
        hits.push({ scope: 'reported', key: r.topic, summary: r.summary, updated_at: r.reported_at });
      }
    }
    return hits.slice(0, limit);
  }
  dream({ maxAgeDays = 30, dryRun = false, now = new Date() } = {}) {
    const days = Math.max(1, Math.min(Number(maxAgeDays) || 30, 365));
    const nowDate = now instanceof Date ? now : new Date(now);
    const nowMs = nowDate.getTime();
    const cutoffMs = nowMs - days * 86_400_000;

    if (!dryRun) {
      try { this.distillFromHistory(); } catch {}
    }

    const accountTopics = this.readAccount().topics;
    const botNotes = this.readBot().notes;
    const existingNorms = [];
    for (const [key, entry] of Object.entries(accountTopics)) {
      const n = normalizeMemoryText(`${entry.summary ?? ''} ${entry.value ?? ''}`);
      if (n.length >= 4) existingNorms.push({ ref: `account:${key}`, norm: n });
    }
    for (const [key, entry] of Object.entries(botNotes)) {
      const n = normalizeMemoryText(`${entry.summary ?? ''} ${entry.value ?? ''}`);
      if (n.length >= 4) existingNorms.push({ ref: `bot:${key}`, norm: n });
    }

    const candData = this.readCandidates();
    const dismissedDuplicates = [];
    const seenPending = new Map();
    const nowIso = nowDate.toISOString();

    for (const c of candData.items) {
      if (c.status !== 'pending') continue;
      const norm = normalizeMemoryText(c.value || c.summary);
      if (!norm) continue;
      const existingHit = existingNorms.find(e => e.norm === norm || (norm.length >= 6 && e.norm.includes(norm)) || (e.norm.length >= 6 && norm.includes(e.norm)));
      if (existingHit) {
        dismissedDuplicates.push({ id: c.id, reason: `duplicate_of:${existingHit.ref}`, summary: c.summary });
        if (!dryRun) {
          c.status = 'dismissed';
          c.dismiss_reason = `duplicate_of:${existingHit.ref}`;
          c.updated_at = nowIso;
        }
        continue;
      }
      if (seenPending.has(norm)) {
        const prev = seenPending.get(norm);
        dismissedDuplicates.push({ id: prev.id, reason: `duplicate_of_candidate:${c.id}`, summary: prev.summary });
        if (!dryRun) {
          prev.status = 'dismissed';
          prev.dismiss_reason = `duplicate_of_candidate:${c.id}`;
          prev.updated_at = nowIso;
        }
      }
      seenPending.set(norm, c);
    }
    if (!dryRun && dismissedDuplicates.length) {
      atomicJson(this.candidatesFile, candData);
    }

    const reportedData = this.readReported();
    const keptReported = [];
    let prunedReported = 0;
    for (let i = 0; i < reportedData.items.length; i++) {
      const item = reportedData.items[i];
      const ts = Date.parse(item.reported_at ?? '');
      const isRecentKeep = i >= Math.max(0, reportedData.items.length - 20);
      if (!isRecentKeep && Number.isFinite(ts) && ts < cutoffMs) {
        prunedReported += 1;
      } else {
        keptReported.push(item);
      }
    }
    if (!dryRun && prunedReported > 0) {
      reportedData.items = keptReported;
      atomicJson(this.reportedFile, reportedData);
    }

    const staleNotes = [];
    for (const [key, entry] of Object.entries(botNotes)) {
      const ts = Date.parse(entry.updated_at ?? '');
      if (Number.isFinite(ts) && ts < cutoffMs) {
        staleNotes.push({ key, summary: entry.summary, updated_at: entry.updated_at });
      }
    }

    const remainingPending = candData.items.filter(c => c.status === 'pending').length - (dryRun ? dismissedDuplicates.length : 0);
    const report = {
      dry_run: Boolean(dryRun),
      dismissed_duplicates: dismissedDuplicates,
      pruned_reported: prunedReported,
      remaining_pending: Math.max(0, remainingPending),
      stale_notes: staleNotes,
      last_dream_at: nowIso,
    };
    if (!dryRun) {
      atomicJson(this.dreamFile, { version: 1, last_dream_at: nowIso, last_summary: { dismissed: dismissedDuplicates.length, pruned_reported: prunedReported, stale_notes: staleNotes.length } });
    }
    return report;
  }
  contextSummary() {
    // Tiered memory baseline: inject lightweight index + recent reported items.
    // Full values are pulled on demand via memory_read(scope, key) to keep prompt prefix lean.
    const accountIndex = Object.entries(this.readAccount().topics).slice(0, 30);
    const botIndex = Object.entries(this.readBot().notes).slice(0, 20);
    const reported = this.listReported({ limit: 6 });
    const wikiEntities = this.listEntities().slice(0, 15);
    if (!accountIndex.length && !botIndex.length && !reported.length && !wikiEntities.length) return '';
    const lines = ['## Personal Memory Index (call memory_read or memory_wiki_read for full details)'];
    if (accountIndex.length) {
      lines.push('About the user (account memory, objective third-person facts & standing preferences):');
      for (const [k, v] of accountIndex) lines.push(`- ${k}: ${v.summary}`);
    }
    if (wikiEntities.length) {
      lines.push('Structured knowledge wiki (call memory_wiki_read(slug) for full page):');
      for (const e of wikiEntities) lines.push(`- [${e.slug}] ${e.title}: ${e.summary}`);
    }
    if (botIndex.length) {
      lines.push('Bot working notes (first-person task context, project pointers & collaboration notes):');
      for (const [k, v] of botIndex) lines.push(`- ${k}: ${v.summary}`);
    }
    if (reported.length) {
      lines.push('Recently reported:');
      for (const r of reported) lines.push(`- ${r.topic}: ${r.summary}`);
    }
    return lines.join('\n');
  }
  accountBackgroundSummary(limit = 20) {
    const accountIndex = Object.entries(this.readAccount().topics).slice(0, Math.max(1, Math.min(Number(limit) || 20, 30)));
    if (!accountIndex.length) return '';
    const lines = [
      '## User Background Context (Read-Only Reference)',
      'Standing facts and preferences about the user (apply only where relevant to this task):',
    ];
    for (const [k, v] of accountIndex) lines.push(`- ${k}: ${v.summary}`);
    return lines.join('\n');
  }
}

export function attachMemory(core, gateway, { dreamIntervalMs = 6 * 3600_000 } = {}) {
  const store = new MemoryStore(core);
  const unsubscribeDistill = typeof core.subscribe === 'function'
    ? core.subscribe(() => {
      try { store.distillFromHistory(); } catch (err) { console.error(JSON.stringify({ event: 'memory.distill_failed', code: err?.code ?? err?.message })); }
    })
    : null;
  const dreamTimer = dreamIntervalMs > 0 ? setInterval(() => {
    try { store.dream(); } catch (err) { console.error(JSON.stringify({ event: 'memory.dream_failed', code: err?.code ?? err?.message })); }
  }, dreamIntervalMs) : null;
  dreamTimer?.unref?.();
  const cleanups = [
    () => { if (dreamTimer) clearInterval(dreamTimer); },
    () => unsubscribeDistill?.(),
    core.registerContext('memory', () => store.contextSummary()),
    ...(typeof core.registerSearchProvider === 'function' ? [core.registerSearchProvider('memory', args => store.search(args))] : []),
    core.registerTool({
      name: 'memory_read',
      description: 'Read full long-term memory entries on demand from account global memory or bot-scoped memory.',
      parameters: {
        type: 'object',
        properties: {
          scope: { type: 'string', enum: ['all', 'account', 'bot'] },
          key: { type: 'string', description: 'Optional topic/note key to inspect full value and revisions.' },
        },
        additionalProperties: false,
      },
      execute: args => store.read(args),
    }),
    core.registerTool({
      name: 'memory_update',
      description: 'Save or delete a durable memory entry (preserves recent revisions). Be selective: only call this when a durable fact, standing preference, or key working pointer has settled—do not repeatedly rewrite the same key turn-by-turn during an ongoing discussion, and do not log one-time event narratives. Choose scope strictly by ownership and perspective: use scope="account" in objective third-person voice ONLY for cross-assistant durable user facts and standing preferences (e.g. timezone, schedule habits, communication style); use scope="bot" in first-person assistant voice for this bot\'s working notes, project pointers, and stage-specific collaboration context that may expire over time.',
      parameters: {
        type: 'object',
        properties: {
          scope: { type: 'string', enum: ['account', 'bot'], description: '"account": objective third-person user profile & standing preferences shared across bots; "bot": first-person working notes & task pointers private to this bot.' },
          action: { type: 'string', enum: ['set', 'delete'] },
          key: { type: 'string', description: 'Short identifier key for the memory topic/note.' },
          value: { type: 'string', description: 'Memory content (required when action="set"). Write third-person facts for "account", or first-person working notes for "bot".' },
          summary: { type: 'string', description: 'Optional one-line summary for the lightweight memory index.' },
        },
        required: ['scope', 'key'],
        additionalProperties: false,
      },
      execute: args => store.update(args),
    }),
    core.registerTool({
      name: 'memory_record_reported',
      description: 'Record a proactive/scheduled update you just reported to the user so future runs do not repeat the same alert.',
      parameters: {
        type: 'object',
        properties: {
          topic: { type: 'string', description: 'Short topic identifier.' },
          summary: { type: 'string', description: 'Concise summary of what was reported.' },
          source_ref: { type: 'string', description: 'Optional pointer/ID of the underlying source.' },
        },
        required: ['topic', 'summary'],
        additionalProperties: false,
      },
      execute: args => store.recordReported(args),
    }),
    core.registerTool({
      name: 'memory_candidate',
      description: 'List, propose, promote, or dismiss auto-distilled memory candidates.',
      parameters: {
        type: 'object',
        properties: {
          action: { type: 'string', enum: ['list', 'propose', 'promote', 'dismiss'] },
          id: { type: 'string', description: 'Candidate id (required for promote/dismiss).' },
          scope: { type: 'string', enum: ['account', 'bot'] },
          key: { type: 'string' },
          value: { type: 'string' },
          summary: { type: 'string' },
          status: { type: 'string', enum: ['pending', 'promoted', 'dismissed', 'all'] },
        },
        required: ['action'],
        additionalProperties: false,
      },
      execute: args => {
        if (args.action === 'list') return { items: store.listCandidates({ status: args.status ?? 'pending' }) };
        if (args.action === 'propose') return store.proposeCandidate(args);
        return store.resolveCandidate(args.id, args);
      },
    }),
    core.registerTool({
      name: 'memory_wiki_read',
      description: 'Read a structured knowledge wiki entity page by slug, or list all wiki entity summaries when slug is omitted.',
      parameters: {
        type: 'object',
        properties: {
          slug: { type: 'string', description: 'Entity slug to read (omit to list all wiki entities).' },
        },
        additionalProperties: false,
      },
      execute: args => args?.slug ? { entity: store.readEntity(args.slug) } : { entities: store.listEntities().map(e => ({ slug: e.slug, title: e.title, kind: e.kind, summary: e.summary, links: e.links })) },
    }),
    core.registerTool({
      name: 'memory_dream',
      description: 'Run offline memory consolidation (Dreaming): deduplicate pending candidates against saved memory, prune stale reported alerts, and surface outdated bot working notes.',
      parameters: {
        type: 'object',
        properties: {
          max_age_days: { type: 'integer', minimum: 1, maximum: 365, description: 'Age threshold in days for pruning old reported alerts and flagging stale bot notes (default 30).' },
          dry_run: { type: 'boolean', description: 'When true, preview what would be cleaned without modifying files.' },
        },
        additionalProperties: false,
      },
      execute: args => store.dream({ maxAgeDays: args?.max_age_days, dryRun: Boolean(args?.dry_run) }),
    }),
  ];
  if (gateway?.registerRoute) {
    cleanups.push(
      gateway.registerRoute({ method: 'GET', path: '/api/v1/memory', handler: () => store.read({ scope: 'bot' }) }),
      gateway.registerRoute({ method: 'POST', path: '/api/v1/memory', handler: ({ body }) => store.update({ ...body, scope: 'bot' }) }),
      gateway.registerRoute({ method: 'GET', path: '/api/v1/account/memory', handler: () => store.read({ scope: 'account' }) }),
      gateway.registerRoute({ method: 'POST', path: '/api/v1/account/memory', handler: ({ body }) => store.update({ ...body, scope: 'account' }) }),
      gateway.registerRoute({ method: 'GET', path: '/api/v1/memory/candidates', handler: ({ url }) => ({ items: store.listCandidates({ status: url.searchParams.get('status') ?? 'pending' }) }) }),
      gateway.registerRoute({ method: 'POST', path: '/api/v1/memory/candidates', handler: ({ body }) => body?.id ? store.resolveCandidate(body.id, body) : store.proposeCandidate(body) }),
      gateway.registerRoute({ method: 'GET', path: '/api/v1/memory/dream', handler: () => store.readDreamState() }),
      gateway.registerRoute({ method: 'POST', path: '/api/v1/memory/dream', handler: ({ body }) => store.dream({ maxAgeDays: body?.max_age_days, dryRun: Boolean(body?.dry_run) }) }),
      gateway.registerRoute({ method: 'POST', path: '/api/v1/memory/revert', handler: ({ body }) => store.revertChange(body?.change_id) }),
      gateway.registerRoute({ method: 'GET', path: '/api/v1/memory/wiki', handler: ({ url }) => ({ entities: store.listEntities({ kind: url.searchParams.get('kind') ?? undefined }), broken_links: store.findBrokenLinks() }) }),
      gateway.registerRoute({ method: 'POST', path: '/api/v1/memory/wiki', handler: ({ body }) => store.upsertEntity(body) }),
    );
  }
  return { store, dispose() { for (const off of cleanups.reverse()) off?.(); } };
}
