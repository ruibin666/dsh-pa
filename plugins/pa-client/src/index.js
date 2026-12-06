export class PAClient {
  constructor({ url, token }) { this.url = url.replace(/\/$/, ''); this.token = token; }
  async request(path, { method = 'GET', body, signal } = {}) {
    const response = await fetch(this.url + path, { method, signal, redirect: 'error', headers: { authorization: `Bearer ${this.token}`, ...(body === undefined ? {} : { 'content-type': 'application/json' }) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    const data = await response.json();
    if (!response.ok) throw Object.assign(new Error(data.error ?? 'request_failed'), { status: response.status });
    return data;
  }
  health(options) { return this.request('/health', options); }
  history(options) { return this.request('/api/v1/chat/messages', options); }
  search(query, { kinds, limit = 10, signal } = {}) {
    const params = new URLSearchParams({ q: query, limit: String(limit) });
    if (Array.isArray(kinds) && kinds.length) params.set('kinds', kinds.join(','));
    return this.request('/api/v1/search?' + params.toString(), { signal });
  }
  typing(options) { return this.request('/api/v1/chat/typing', options); }
  toggleReaction(messageId, emoji, { sender = 'user', signal } = {}) { return this.request('/api/v1/chat/reactions', { method: 'POST', body: { message_id: messageId, emoji, sender }, signal }); }
  send(content, { id = crypto.randomUUID(), attachmentIds = [], quote, signal } = {}) { return this.request('/api/v1/chat/messages', { method: 'POST', body: { content, client_message_id: id, attachment_ids: attachmentIds, ...(quote ? { quote } : {}) }, signal }); }
  submission(id, options) { return this.request('/api/v1/chat/submissions/' + encodeURIComponent(id), options); }
  upload({ name, mediaType, base64 }, options = {}) { return this.request('/api/v1/attachments', { ...options, method: 'POST', body: { name, media_type: mediaType, base64 } }); }
  async download(id, { signal } = {}) {
    const response = await fetch(this.url + '/api/v1/attachments/' + encodeURIComponent(id), { signal, headers: { authorization: `Bearer ${this.token}` } });
    if (!response.ok) throw new Error(`attachment_http_${response.status}`);
    return new Uint8Array(await response.arrayBuffer());
  }
  async *events({ after = 0, signal } = {}) {
    const response = await fetch(this.url + '/api/v1/events/stream?after=' + after, { signal, headers: { authorization: `Bearer ${this.token}` } });
    if (!response.ok) throw new Error(`events_http_${response.status}`);
    const reader = response.body.getReader(), decoder = new TextDecoder(); let buffer = '';
    try {
      for (;;) {
        const { value, done } = await reader.read(); if (done) return;
        buffer += decoder.decode(value, { stream: true });
        let boundary;
        while ((boundary = buffer.indexOf('\n\n')) >= 0) {
          const frame = buffer.slice(0, boundary); buffer = buffer.slice(boundary + 2);
          const lines = frame.split('\n'), data = lines.find(l => l.startsWith('data: '));
          if (!data) continue;
          yield { id: Number(lines.find(l => l.startsWith('id: '))?.slice(4)), type: lines.find(l => l.startsWith('event: '))?.slice(7), data: JSON.parse(data.slice(6)) };
        }
      }
    } finally { await reader.cancel(); reader.releaseLock(); }
  }
  async sendAndWait(content, { id = crypto.randomUUID(), timeoutMs = 120000, signal, attachmentIds = [], quote } = {}) {
    const combined = signal ? AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]) : AbortSignal.timeout(timeoutMs);
    const accepted = await this.send(content, { id, attachmentIds, quote, signal: combined });
    if (accepted.status === 'completed' && !accepted.error_code) return accepted;
    if (['failed', 'unconfirmed'].includes(accepted.status)) throw new Error(accepted.error_code);
    for await (const event of this.events({ signal: combined })) {
      if (event.data.run_id !== accepted.run_id) continue;
      if ((event.type === 'message.published' && event.data.kind !== 'holding') || event.type === 'run.completed_quietly') return this.submission(id, { signal: combined });
      if (event.type === 'run.failed') throw new Error(event.data.error);
    }
    throw new Error('event_stream_closed');
  }
}
