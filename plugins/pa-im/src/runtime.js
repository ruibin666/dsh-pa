import { createHash } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { WeixinClient, WeixinError, extractWeixinQuoteText } from './drivers/weixin.js';
import { ChannelError } from './store.js';

const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
const MAX_TOTAL_ATTACHMENT_BYTES = 40 * 1024 * 1024;

function errorCode(error) {
  if (error instanceof WeixinError || error instanceof ChannelError) return error.code;
  return error instanceof Error && error.name === 'AbortError' ? 'channel_interrupted' : 'channel_operation_failed';
}

export function weixinClientMessageId(connectionId, messageId) {
  return `wx_${createHash('sha256').update(`${connectionId}:${messageId}`).digest('hex').slice(0, 32)}`;
}

export function splitTextChunks(text, maxBytes = 3500) {
  const chunks = [];
  let chunk = '';
  let size = 0;
  for (const char of String(text ?? '')) {
    const bytes = Buffer.byteLength(char);
    if (size + bytes > maxBytes && chunk) {
      chunks.push(chunk);
      chunk = '';
      size = 0;
    }
    chunk += char;
    size += bytes;
  }
  if (chunk) chunks.push(chunk);
  return chunks;
}

function itemText(item) {
  return item?.type === 1 ? item.text_item?.text ?? '' : item?.type === 3 ? item.voice_item?.text ?? '' : '';
}

export class ImRuntime {
  constructor(core, store, options = {}) {
    this.core = core;
    this.store = store;
    this.options = options;
    this.receivers = new Map();
    this.timer = null;
    this.scanning = null;
    this.closed = false;
    this.failure = null;
  }

  start() {
    void this.scan();
    this.timer = setInterval(() => { void this.scan(); }, this.options.intervalMs ?? 1000);
    this.timer.unref();
  }

  health() {
    return { ready: this.failure === null, error: this.failure, receivers: this.receivers.size };
  }

  scan() {
    if (this.closed) return Promise.resolve();
    this.scanning ??= this._reconcile().then(
      () => { this.failure = null; },
      error => {
        this.failure = errorCode(error);
        console.error(JSON.stringify({ event: 'im.scan_failed', code: this.failure }));
      },
    ).finally(() => { this.scanning = null; });
    return this.scanning;
  }

  async _reconcile() {
    const desired = this.core.isPaused?.() ? [] : this.store.runnable();
    for (const [id, receiver] of this.receivers) {
      const next = desired.find(c => c.id === id);
      if (
        !next
        || next.credentialVersion !== receiver.connection.credentialVersion
        || next.verifyGeneration !== receiver.connection.verifyGeneration
      ) {
        receiver.controller.abort();
        await receiver.done;
        this.receivers.delete(id);
      } else {
        receiver.connection = next;
        this.store.heartbeat(next);
      }
    }
    for (const c of desired) {
      if (this.closed || this.receivers.has(c.id) || !this.store.isCurrent(c)) continue;
      if (c.platform !== 'weixin') continue;
      const controller = new AbortController();
      let client;
      try {
        const credentials = this.store.credentials(c.id);
        client = this.options.client?.(credentials, controller.signal, c) ?? new WeixinClient(credentials, { signal: controller.signal });
        this.store.recover(c.id);
        this.store.heartbeat(c);
        this.store.state(c, 'connecting');
      } catch (error) {
        this.store.state(c, 'offline', errorCode(error));
        throw error;
      }
      const entry = { connection: c, controller, done: null };
      entry.done = this._run(entry, client, controller).catch(error => {
        this.store.state(entry.connection, 'offline', errorCode(error));
        console.error(JSON.stringify({ event: 'im.channel_failed', connection_id: c.id, code: errorCode(error) }));
      }).finally(() => {
        this.receivers.delete(c.id);
      });
      this.receivers.set(c.id, entry);
    }
  }

  async _run(entry, client, controller) {
    const c = entry.connection;
    const { signal } = controller;
    try { await client.notifyStart(); }
    catch (error) { if (!signal.aborted) this.store.state(c, 'connecting', errorCode(error)); }
    const guarded = async work => {
      try { await work(); } finally { controller.abort(); }
    };
    const results = await Promise.allSettled([
      guarded(() => this._receiveLoop(entry, client, signal)),
      guarded(() => this._pumpLoop(entry, client, signal)),
    ]);
    this.store.state(entry.connection, 'offline');
    for (const result of results) {
      if (result.status === 'rejected' && !(result.reason instanceof Error && result.reason.name === 'AbortError')) {
        throw result.reason;
      }
    }
    try {
      if (this.store.isCurrent(entry.connection)) {
        const stopSignal = AbortSignal.timeout(2000);
        const credentials = this.store.credentials(c.id);
        const stopClient = this.options.client?.(credentials, stopSignal, entry.connection) ?? new WeixinClient(credentials, { signal: stopSignal });
        await stopClient.notifyStop();
      }
    } catch (error) {
      this.store.state(entry.connection, 'offline', errorCode(error));
    }
  }

  async _receiveLoop(entry, client, signal) {
    let failures = 0;
    while (!signal.aborted && this.store.isCurrent(entry.connection)) {
      const c = entry.connection;
      try {
        const update = await client.getUpdates(this.store.cursor(c.id));
        if (signal.aborted || !this.store.isCurrent(c)) return;
        this.store.receive(c, update.cursor, update.messages);
        this.store.state(c, 'online', null, 'verified');
        failures = 0;
      } catch (error) {
        if (signal.aborted) return;
        if (error instanceof WeixinError && error.authExpired) {
          this.store.state(c, 'offline', error.code, 'auth_required');
          return;
        }
        this.store.state(c, 'reconnecting', errorCode(error));
        await sleep(Math.min(30_000, 1000 * 2 ** Math.min(failures++, 5)), undefined, { signal });
      }
      await sleep(this.options.receivePauseMs ?? 100, undefined, { signal });
    }
  }

  async _pumpLoop(entry, client, signal) {
    while (!signal.aborted && this.store.isCurrent(entry.connection)) {
      const c = entry.connection;
      await this._admitPendingReceipts(c, client, signal);
      if (signal.aborted || !this.store.isCurrent(c)) return;
      this._enqueueOutbox(c);
      await this._deliverPending(c, client, signal);
      await sleep(this.options.pumpIntervalMs ?? 500, undefined, { signal });
    }
  }

  async _admitPendingReceipts(c, client, signal) {
    for (const receipt of this.store.pendingReceipts(c.id)) {
      if (signal.aborted || !this.store.isCurrent(c)) return;
      try {
        const clientMessageId = weixinClientMessageId(c.id, receipt.message.message_id);
        if (this.core.inboxEvent(clientMessageId)) {
          this.store.receiptResult(receipt.sequence);
          this.core.notify();
          continue;
        }
        const texts = [];
        const files = [];
        for (const item of receipt.message.item_list ?? []) {
          if (item.type === 1) {
            if (item.text_item?.text) texts.push(item.text_item.text);
            continue;
          }
          if (item.type === 3 && item.voice_item?.text) {
            texts.push(item.voice_item.text);
            continue;
          }
          const file = await client.downloadItem(item);
          if (!file) throw new ChannelError(422, 'unsupported_weixin_message');
          if (
            file.data.length > MAX_ATTACHMENT_BYTES
            || files.length >= 8
            || files.reduce((sum, f) => sum + f.size, 0) + file.data.length > MAX_TOTAL_ATTACHMENT_BYTES
          ) throw new ChannelError(413, 'attachments_too_large');
          files.push(this.core.storeAttachment(file.name, file.type, file.data));
        }
        const quote = await this._resolveQuote(c, receipt.message, client, files);
        if (signal.aborted || !this.store.isCurrent(c)) return;
        const content = texts.join('\n');
        if (!content.trim() && !files.length && !quote) throw new ChannelError(422, 'empty_weixin_message');

        const attachmentIds = files.map(f => f.id);
        if (quote?.attachments?.length) {
          for (const qa of quote.attachments) {
            if (attachmentIds.length < 8 && !attachmentIds.includes(qa.id)) attachmentIds.push(qa.id);
          }
        }
        const coreQuote = quote
          ? {
            message_id: quote.message_id,
            role: quote.role === 'assistant' ? 'assistant' : 'user',
            text: quote.text || (quote.attachment_error ? `[引用附件读取失败: ${quote.attachment_error}]` : '[引用消息]'),
          }
          : undefined;

        this.core.submit({
          content,
          client_message_id: clientMessageId,
          attachment_ids: attachmentIds,
          ...(coreQuote ? { quote: coreQuote } : {}),
          message_source: { client: 'weixin', connection_id: c.id },
          reply_target: { platform: 'weixin', connection_id: c.id, peer_id: c.ownerId },
        });
        this.store.receiptResult(receipt.sequence);
      } catch (error) {
        if (signal.aborted) return;
        this.store.receiptResult(receipt.sequence, errorCode(error));
        this.store.state(c, 'reconnecting', errorCode(error));
      }
    }
  }

  _enqueueOutbox(c) {
    const latestConn = this.store.get(c.id);
    const items = this.core.outboxSince(this.store.outboxSequence(c.id), 100);
    for (const item of items) {
      const directReply =
        item.reply_target?.platform === 'weixin'
        && item.reply_target?.connection_id === c.id
        && item.reply_target?.peer_id === c.ownerId;
      const proactiveForward =
        latestConn.forwardProactive
        && !item.reply_target
        && item.source !== 'chat';
      const parts = [];
      if (directReply || proactiveForward) {
        const messageId = item.message_seq ? `msg_${item.message_seq}` : item.run_id;
        for (const chunk of splitTextChunks(item.text, 3500)) {
          if (chunk.trim()) parts.push({ type: 'text', text: chunk, message_id: messageId });
        }
        for (const att of item.attachments ?? []) {
          if (att?.id) parts.push({ type: 'attachment', attachment: att, message_id: messageId });
        }
      }
      const groupId = item.kind === 'holding' ? `${item.run_id}:holding` : item.run_id;
      this.store.enqueue(c.id, item.seq, groupId, parts);
    }
  }

  async _deliverPending(c, client, signal) {
    for (let sent = 0; sent < 20 && !signal.aborted && this.store.isCurrent(c); sent++) {
      const delivery = this.store.nextDelivery(c.id);
      if (!delivery) break;
      const context = this.store.context(c.id);
      if (!context) {
        this.store.delivered(delivery.id, 'reply_expired', 'reply_context_missing');
        continue;
      }
      let file;
      try {
        if (delivery.part.type === 'attachment') {
          file = this.core.attachmentBytes(delivery.part.attachment.id);
        }
      } catch (error) {
        this.store.delivered(delivery.id, 'failed', errorCode(error));
        continue;
      }
      if (signal.aborted || !this.store.isCurrent(c)) return;
      this.store.sending(delivery.id);
      try {
        const receipt = delivery.part.type === 'text'
          ? await client.sendText(c.ownerId, context, delivery.part.text, delivery.id)
          : await client.sendFile(
            c.ownerId,
            context,
            { name: file.meta.name, type: file.meta.media_type, data: file.bytes },
            delivery.id,
          );
        this.store.delivered(delivery.id, 'sent', null, receipt);
      } catch (error) {
        const state = error instanceof WeixinError
          ? (error.replyExpired ? 'reply_expired' : error.outcome === 'unknown' ? 'unknown' : 'failed')
          : 'unknown';
        this.store.delivered(delivery.id, state, errorCode(error));
        if (error instanceof WeixinError && error.authExpired) {
          this.store.state(c, 'offline', error.code, 'auth_required');
          return;
        }
        if (error instanceof WeixinError && error.authCheckRequired) {
          this.store.requestVerify(c.id);
          return;
        }
      }
    }
  }

  async _resolveQuote(c, message, client, files) {
    const ref = message.item_list?.find(item => item.ref_msg)?.ref_msg;
    if (!ref) return undefined;
    const serverId = ref.svr_id || ref.message_item?.msg_id;
    const cached = serverId ? this.store.quotedMessage(c.id, serverId) : undefined;
    const quote = {
      message_id: `weixin:${c.id}:${serverId || `${message.message_id}:quote`}`,
      role: 'user',
      text: '',
      attachments: [],
    };
    let items = ref.message_item ? [ref.message_item] : [];
    if (cached?.role === 'user') {
      quote.role = 'user';
      const origEventId = weixinClientMessageId(c.id, cached.message.message_id);
      const original = this.core.inboxEvent(origEventId);
      if (original) {
        quote.message_id = original.id;
        quote.text = String(original.payload?.content ?? '');
      }
      items = cached.message.item_list ?? items;
    } else if (cached?.role === 'assistant') {
      quote.role = 'assistant';
      const part = cached.part;
      if (part?.message_id) quote.message_id = part.message_id;
      if (part?.type === 'text') quote.text = String(part.text ?? '');
      else if (part?.type === 'attachment' && part.attachment?.id) {
        quote.attachments = [part.attachment];
      }
    }
    if (!quote.text) {
      quote.text = items.map(itemText).filter(Boolean).join('\n') || ref.title || '';
    }
    quote.text = extractWeixinQuoteText(quote.text, ref.partial_text).slice(0, 600);

    // Inline quoted media can expire independently; degrade gracefully without dropping the user's message.
    const mediaDeadline = Date.now() + 10_000;
    try {
      if (!quote.attachments.length) {
        for (const item of items) {
          if (!item?.type || item.type === 1 || itemText(item)) continue;
          const remaining = mediaDeadline - Date.now();
          if (remaining <= 0) throw new WeixinError('WEIXIN_TIMEOUT');
          const file = await client.downloadItem(item, remaining);
          if (!file) throw new ChannelError(422, 'unsupported_weixin_quote');
          if (
            file.data.length > MAX_ATTACHMENT_BYTES
            || files.length + quote.attachments.length >= 8
            || [...files, ...quote.attachments].reduce((sum, f) => sum + f.size, 0) + file.data.length > MAX_TOTAL_ATTACHMENT_BYTES
          ) throw new ChannelError(413, 'attachments_too_large');
          quote.attachments.push(this.core.storeAttachment(file.name, file.type, file.data));
        }
      }
    } catch (error) {
      quote.attachment_error = errorCode(error);
    }
    return quote;
  }

  async close() {
    this.closed = true;
    if (this.timer) clearInterval(this.timer);
    await this.scanning;
    for (const receiver of this.receivers.values()) receiver.controller.abort();
    await Promise.all([...this.receivers.values()].map(receiver => receiver.done));
  }
}
