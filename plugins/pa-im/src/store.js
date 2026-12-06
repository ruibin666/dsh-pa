import { DatabaseSync } from 'node:sqlite';
import { createHash, randomUUID } from 'node:crypto';
import { chmodSync, closeSync, mkdirSync, openSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CoreError } from '@personal-agent/core';
import { validateWeixinBaseUrl } from './drivers/weixin.js';

export class ChannelError extends CoreError {
  constructor(status, code) {
    super(code, status);
    this.name = 'ChannelError';
  }
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS channel_connections (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  bot_id TEXT NOT NULL,
  platform TEXT NOT NULL,
  external_bot_id TEXT NOT NULL,
  owner_id TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  enabled INTEGER NOT NULL DEFAULT 1,
  forward_proactive INTEGER NOT NULL DEFAULT 1,
  credential_version INTEGER NOT NULL,
  credential_file TEXT NOT NULL,
  verify_generation INTEGER NOT NULL DEFAULT 0,
  auth_state TEXT NOT NULL DEFAULT 'unverified',
  transport_state TEXT NOT NULL DEFAULT 'offline',
  last_verified_at TEXT,
  last_seen_at TEXT,
  last_error TEXT,
  cursor TEXT NOT NULL DEFAULT '',
  context_token TEXT NOT NULL DEFAULT '',
  outbox_sequence INTEGER NOT NULL DEFAULT 0
) STRICT;
CREATE UNIQUE INDEX IF NOT EXISTS channel_bot_platform ON channel_connections(bot_id, platform) WHERE active=1;
CREATE UNIQUE INDEX IF NOT EXISTS channel_external_bot ON channel_connections(platform, external_bot_id) WHERE active=1;
CREATE TABLE IF NOT EXISTS channel_receipts (
  sequence INTEGER PRIMARY KEY,
  connection_id TEXT NOT NULL REFERENCES channel_connections(id),
  message_id TEXT NOT NULL,
  raw_json TEXT NOT NULL,
  state TEXT NOT NULL,
  error TEXT,
  attempts INTEGER NOT NULL DEFAULT 0,
  next_attempt INTEGER NOT NULL DEFAULT 0,
  received_at TEXT NOT NULL,
  UNIQUE(connection_id, message_id)
) STRICT;
CREATE TABLE IF NOT EXISTS channel_deliveries (
  sequence INTEGER PRIMARY KEY,
  id TEXT NOT NULL UNIQUE,
  connection_id TEXT NOT NULL REFERENCES channel_connections(id),
  group_id TEXT NOT NULL,
  part_json TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'pending',
  error TEXT,
  attempts INTEGER NOT NULL DEFAULT 0,
  provider_receipt TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS channel_delivery_attempts (
  delivery_id TEXT NOT NULL REFERENCES channel_deliveries(id),
  attempt INTEGER NOT NULL,
  state TEXT NOT NULL,
  error TEXT,
  provider_receipt TEXT,
  updated_at TEXT NOT NULL,
  PRIMARY KEY(delivery_id, attempt)
) STRICT;
CREATE INDEX IF NOT EXISTS channel_receipts_pending ON channel_receipts(connection_id, state, next_attempt);
CREATE INDEX IF NOT EXISTS channel_deliveries_pending ON channel_deliveries(connection_id, state, sequence);
`;

function formatConnection(row) {
  let transport = String(row.transport_state);
  if (!row.enabled) transport = 'disabled';
  else if (!row.last_seen_at || Date.now() - Date.parse(String(row.last_seen_at)) > 75_000) transport = 'offline';
  return {
    id: String(row.id),
    accountId: String(row.account_id),
    botId: String(row.bot_id),
    platform: String(row.platform),
    externalBotId: String(row.external_bot_id),
    ownerId: String(row.owner_id),
    enabled: row.enabled === 1,
    forwardProactive: row.forward_proactive === 1,
    credentialVersion: Number(row.credential_version),
    verifyGeneration: Number(row.verify_generation),
    authState: String(row.auth_state),
    transportState: transport,
    lastVerifiedAt: row.last_verified_at ?? null,
    lastSeenAt: row.last_seen_at ?? null,
    lastError: row.last_error ?? null,
  };
}

export class ChannelStore {
  constructor(core) {
    this.core = core;
    this.secretDir = join(core.home, 'identity', 'channel-secrets');
    mkdirSync(this.secretDir, { recursive: true, mode: 0o700 });
    const dbPath = join(core.botDir, 'channels.sqlite3');
    closeSync(openSync(dbPath, 'a', 0o600));
    this.db = new DatabaseSync(dbPath);
    this.db.exec('PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;');
    this.db.exec(SCHEMA);
    const cols = this.db.prepare('PRAGMA table_info(channel_connections)').all().map(c => c.name);
    if (!cols.includes('forward_proactive')) {
      this.db.exec('ALTER TABLE channel_connections ADD COLUMN forward_proactive INTEGER NOT NULL DEFAULT 1;');
    }
  }

  close() { this.db.close(); }

  transaction(work) {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const value = work();
      this.db.exec('COMMIT');
      return value;
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }

  list(platform = null) {
    const rows = platform
      ? this.db.prepare('SELECT * FROM channel_connections WHERE active=1 AND platform=? ORDER BY id').all(platform)
      : this.db.prepare('SELECT * FROM channel_connections WHERE active=1 ORDER BY id').all();
    return rows.map(formatConnection);
  }

  _row(id) {
    const row = this.db.prepare('SELECT * FROM channel_connections WHERE id=? AND active=1').get(id);
    if (!row) throw new ChannelError(404, 'channel_not_found');
    return row;
  }

  get(id) { return formatConnection(this._row(id)); }

  findByPlatform(platform) {
    const row = this.db.prepare('SELECT * FROM channel_connections WHERE active=1 AND platform=? LIMIT 1').get(platform);
    return row ? formatConnection(row) : null;
  }

  runnable() {
    return this.db.prepare(
      "SELECT * FROM channel_connections WHERE active=1 AND enabled=1 AND auth_state<>'auth_required'",
    ).all().map(formatConnection);
  }

  credentials(id) {
    const row = this._row(id);
    return JSON.parse(readFileSync(join(this.secretDir, String(row.credential_file)), 'utf8'));
  }

  bind(platform, credentials, { initialOutboxSeq = 0 } = {}) {
    if (platform !== 'weixin') throw new ChannelError(400, 'unsupported_channel_platform');
    if (!credentials?.token || !credentials?.botId || !credentials?.ownerId) {
      throw new ChannelError(400, 'pairing_identity_missing');
    }
    const baseUrl = validateWeixinBaseUrl(credentials.baseUrl);
    const normalized = { ...credentials, baseUrl };
    mkdirSync(this.secretDir, { recursive: true, mode: 0o700 });
    if (process.platform !== 'win32') chmodSync(this.secretDir, 0o700);
    const file = `${randomUUID()}.json`;
    let oldFile;
    let id;
    try {
      id = this.transaction(() => {
        const old = this.db.prepare('SELECT * FROM channel_connections WHERE active=1 AND bot_id=? AND platform=?')
          .get(this.core.botId, platform);
        const same = old?.external_bot_id === normalized.botId && old?.owner_id === normalized.ownerId;
        const newId = same ? String(old.id) : randomUUID();
        writeFileSync(join(this.secretDir, file), JSON.stringify(normalized), { mode: 0o600, flag: 'wx', flush: true });
        if (old) oldFile = String(old.credential_file);
        if (same) {
          this.db.prepare(`
            UPDATE channel_connections
            SET credential_file=?, credential_version=credential_version+1, verify_generation=verify_generation+1,
                auth_state='unverified', transport_state='offline', last_verified_at=NULL, last_seen_at=NULL,
                last_error=NULL, enabled=1
            WHERE id=?
          `).run(file, newId);
        } else {
          if (old) {
            this.db.prepare(
              "UPDATE channel_connections SET active=0, enabled=0, transport_state='disabled', context_token='', credential_file='' WHERE id=?",
            ).run(old.id);
          }
          const safeSeq = Math.max(0, Number(initialOutboxSeq) || 0);
          this.db.prepare(`
            INSERT INTO channel_connections(
              id, account_id, bot_id, platform, external_bot_id, owner_id,
              credential_version, credential_file, outbox_sequence
            ) VALUES(?,?,?,?,?,?,1,?,?)
          `).run(newId, this.core.accountId, this.core.botId, platform, normalized.botId, normalized.ownerId, file, safeSeq);
        }
        return newId;
      });
    } catch (error) {
      rmSync(join(this.secretDir, file), { force: true });
      throw error;
    }
    if (oldFile) rmSync(join(this.secretDir, oldFile), { force: true });
    return this.get(id);
  }

  requestVerify(id) {
    const row = this._row(id);
    if (!row.enabled) throw new ChannelError(409, 'channel_disabled');
    this.transaction(() => {
      this.db.prepare(`
        UPDATE channel_connections
        SET verify_generation=verify_generation+1, auth_state='unverified', last_verified_at=NULL, last_error=NULL
        WHERE id=?
      `).run(id);
      this.db.prepare("UPDATE channel_receipts SET state='pending', attempts=0, next_attempt=0 WHERE connection_id=? AND state='failed'").run(id);
    });
    return this.get(id);
  }

  setEnabled(id, enabled) {
    this._row(id);
    this.db.prepare(
      'UPDATE channel_connections SET enabled=?, transport_state=?, verify_generation=verify_generation+1 WHERE id=?',
    ).run(enabled ? 1 : 0, enabled ? 'offline' : 'disabled', id);
    return this.get(id);
  }

  updateSettings(id, { forward_proactive } = {}) {
    this._row(id);
    if (typeof forward_proactive !== 'boolean') throw new ChannelError(400, 'invalid_channel_settings');
    this.db.prepare('UPDATE channel_connections SET forward_proactive=? WHERE id=?').run(forward_proactive ? 1 : 0, id);
    return this.get(id);
  }

  unbind(id) {
    const file = this.transaction(() => {
      const row = this._row(id);
      this.db.prepare(
        "UPDATE channel_connections SET active=0, enabled=0, transport_state='disabled', context_token='', credential_file='' WHERE id=?",
      ).run(id);
      return String(row.credential_file);
    });
    if (file) rmSync(join(this.secretDir, file), { force: true });
  }

  isCurrent(c) {
    return Boolean(this.db.prepare(`
      SELECT 1 FROM channel_connections
      WHERE id=? AND active=1 AND enabled=1 AND credential_version=? AND verify_generation=?
    `).get(c.id, c.credentialVersion, c.verifyGeneration));
  }

  heartbeat(c) {
    this.db.prepare(
      'UPDATE channel_connections SET last_seen_at=? WHERE id=? AND credential_version=? AND verify_generation=?',
    ).run(new Date().toISOString(), c.id, c.credentialVersion, c.verifyGeneration);
  }

  state(c, transport, error, auth) {
    this.db.prepare(`
      UPDATE channel_connections
      SET transport_state=?,
          last_error=CASE WHEN ? THEN ? ELSE last_error END,
          auth_state=coalesce(?, auth_state),
          last_verified_at=CASE WHEN ?='verified' THEN ? ELSE last_verified_at END
      WHERE id=? AND active=1 AND credential_version=? AND verify_generation=?
    `).run(
      transport,
      error === undefined ? 0 : 1,
      error ?? null,
      auth ?? null,
      auth ?? null,
      new Date().toISOString(),
      c.id,
      c.credentialVersion,
      c.verifyGeneration,
    );
  }

  cursor(id) { return String(this._row(id).cursor); }
  context(id) { return String(this._row(id).context_token); }
  outboxSequence(id) { return Number(this._row(id).outbox_sequence); }

  receive(c, cursor, messages) {
    this.transaction(() => {
      if (!this.isCurrent(c)) return;
      const insert = this.db.prepare(
        'INSERT OR IGNORE INTO channel_receipts(connection_id, message_id, raw_json, state, error, received_at) VALUES(?,?,?,?,?,?)',
      );
      for (const msg of messages) {
        if (!msg?.message_id) throw new ChannelError(502, 'weixin_message_id_missing');
        const allowed = msg.from_user_id === c.ownerId && !msg.group_id && msg.message_type === 1;
        const saved = insert.run(
          c.id,
          msg.message_id,
          JSON.stringify(msg),
          allowed ? 'pending' : 'ignored',
          allowed ? null : 'sender_not_owner',
          new Date().toISOString(),
        );
        if (allowed && saved.changes && msg.context_token) {
          this.db.prepare('UPDATE channel_connections SET context_token=? WHERE id=?').run(msg.context_token, c.id);
          this.db.prepare("UPDATE channel_deliveries SET state='pending', error=NULL WHERE connection_id=? AND state='reply_expired'").run(c.id);
        }
      }
      // Advance cursor only after every raw receipt is durable in this transaction.
      this.db.prepare('UPDATE channel_connections SET cursor=? WHERE id=?').run(cursor, c.id);
    });
  }

  pendingReceipts(id) {
    return this.db.prepare(
      "SELECT * FROM channel_receipts WHERE connection_id=? AND state='pending' AND next_attempt<=? ORDER BY sequence LIMIT 20",
    ).all(id, Date.now()).map(r => ({
      sequence: Number(r.sequence),
      message: JSON.parse(String(r.raw_json)),
      attempts: Number(r.attempts),
    }));
  }

  receiptResult(sequence, error) {
    this.db.prepare(`
      UPDATE channel_receipts
      SET state=CASE WHEN ? IS NULL THEN 'admitted' WHEN attempts>=4 THEN 'failed' ELSE 'pending' END,
          error=?, attempts=attempts+1, next_attempt=?
      WHERE sequence=?
    `).run(error ?? null, error ?? null, Date.now() + 5000, sequence);
  }

  quotedMessage(connectionId, messageId) {
    const incoming = this.db.prepare(
      "SELECT raw_json FROM channel_receipts WHERE connection_id=? AND message_id=? AND state<>'ignored'",
    ).get(connectionId, messageId);
    if (incoming) return { role: 'user', message: JSON.parse(String(incoming.raw_json)) };

    const outgoing = this.db.prepare(`
      SELECT d.id, d.group_id, d.part_json FROM channel_deliveries d
      WHERE d.connection_id=? AND (
        (d.state='sent' AND json_extract(d.provider_receipt, '$.messageId')=?) OR
        EXISTS(
          SELECT 1 FROM channel_delivery_attempts a
          WHERE a.delivery_id=d.id AND a.state='sent' AND json_extract(a.provider_receipt, '$.messageId')=?
        )
      ) LIMIT 2
    `).all(connectionId, messageId, messageId);
    if (outgoing.length !== 1) return undefined;
    const sent = outgoing[0];
    return {
      role: 'assistant',
      deliveryId: String(sent.id),
      groupId: String(sent.group_id),
      part: JSON.parse(String(sent.part_json)),
    };
  }

  enqueue(id, sequence, groupId, parts) {
    this.transaction(() => {
      for (const [position, part] of parts.entries()) {
        const key = createHash('sha256').update(JSON.stringify([id, groupId, position])).digest('hex');
        const now = new Date().toISOString();
        this.db.prepare(
          'INSERT OR IGNORE INTO channel_deliveries(id, connection_id, group_id, part_json, created_at, updated_at) VALUES(?,?,?,?,?,?)',
        ).run(key, id, groupId, JSON.stringify(part), now, now);
      }
      this.db.prepare('UPDATE channel_connections SET outbox_sequence=max(outbox_sequence, ?) WHERE id=?').run(sequence, id);
    });
  }

  recover(id) {
    this.transaction(() => {
      this.db.prepare(`
        UPDATE channel_delivery_attempts
        SET state='unknown', error='sender_interrupted', updated_at=?
        WHERE state='sending' AND delivery_id IN (SELECT id FROM channel_deliveries WHERE connection_id=?)
      `).run(new Date().toISOString(), id);
      this.db.prepare("UPDATE channel_deliveries SET state='unknown', error='sender_interrupted' WHERE connection_id=? AND state='sending'").run(id);
    });
  }

  nextDelivery(id) {
    const row = this.db.prepare(`
      SELECT d.* FROM channel_deliveries d
      WHERE connection_id=? AND state='pending'
        AND NOT EXISTS(
          SELECT 1 FROM channel_deliveries p
          WHERE p.connection_id=d.connection_id AND p.group_id=d.group_id AND p.sequence<d.sequence AND p.state<>'sent'
        )
      ORDER BY sequence LIMIT 1
    `).get(id);
    return row ? { id: String(row.id), part: JSON.parse(String(row.part_json)) } : undefined;
  }

  sending(id) {
    this.transaction(() => {
      this.db.prepare(
        "UPDATE channel_deliveries SET state='sending', attempts=attempts+1, updated_at=? WHERE id=? AND state='pending'",
      ).run(new Date().toISOString(), id);
      this.db.prepare(`
        INSERT INTO channel_delivery_attempts(delivery_id, attempt, state, updated_at)
        SELECT id, attempts, state, updated_at FROM channel_deliveries WHERE id=?
      `).run(id);
    });
  }

  delivered(id, state, error = null, receipt) {
    this.transaction(() => {
      const now = new Date().toISOString();
      const evidence = receipt === undefined ? null : JSON.stringify(receipt);
      this.db.prepare(
        'UPDATE channel_deliveries SET state=?, error=?, provider_receipt=?, updated_at=? WHERE id=?',
      ).run(state, error, evidence, now, id);
      this.db.prepare(`
        UPDATE channel_delivery_attempts
        SET state=?, error=?, provider_receipt=?, updated_at=?
        WHERE delivery_id=? AND state='sending' AND attempt=(SELECT attempts FROM channel_deliveries WHERE id=?)
      `).run(state, error, evidence, now, id, id);
    });
  }

  deliveries(id, limit = 30) {
    return this.db.prepare(
      'SELECT id, state, error, created_at, attempts FROM channel_deliveries WHERE connection_id=? ORDER BY sequence DESC LIMIT ?',
    ).all(id, Math.max(1, Math.min(100, limit))).map(r => ({
      id: String(r.id),
      state: String(r.state),
      error: r.error ?? null,
      createdAt: String(r.created_at),
      attempts: Number(r.attempts),
    }));
  }

  receiptSummary(id) {
    return this.db.prepare('SELECT state, count(*) AS count FROM channel_receipts WHERE connection_id=? GROUP BY state').all(id);
  }

  retryDelivery(connectionId, deliveryId, allowDuplicate = false) {
    this._row(connectionId);
    const row = this.db.prepare('SELECT state FROM channel_deliveries WHERE id=? AND connection_id=?').get(deliveryId, connectionId);
    if (!row) throw new ChannelError(404, 'delivery_not_found');
    if (row.state === 'unknown' && !allowDuplicate) throw new ChannelError(409, 'delivery_outcome_unknown');
    if (row.state !== 'failed' && row.state !== 'unknown') throw new ChannelError(409, 'delivery_not_retryable');
    this.db.prepare("UPDATE channel_deliveries SET state='pending', error=NULL WHERE id=?").run(deliveryId);
  }

  acknowledgeDelivery(connectionId, deliveryId) {
    this._row(connectionId);
    const changed = this.db.prepare(`
      UPDATE channel_deliveries
      SET state='sent', error=NULL, provider_receipt=?, updated_at=?
      WHERE connection_id=? AND id=? AND state='unknown'
    `).run(JSON.stringify({ confirmation: 'operator' }), new Date().toISOString(), connectionId, deliveryId);
    if (!changed.changes) throw new ChannelError(409, 'delivery_not_unknown');
  }
}
