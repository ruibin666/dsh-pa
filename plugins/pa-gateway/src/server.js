import { createServer } from 'node:http';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { readFileSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { once } from 'node:events';
import { CoreError, atomicJson } from '@personal-agent/core';

async function body(req, limit = 65536) {
  if (req.headers['content-type']?.split(';')[0] !== 'application/json') throw new CoreError('json_required', 415);
  const chunks = []; let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw new CoreError('body_too_large', 413);
    chunks.push(chunk);
  }
  let value;
  try { value = JSON.parse(Buffer.concat(chunks).toString()); }
  catch { throw new CoreError('invalid_json'); }
  if (!value || Array.isArray(value) || typeof value !== 'object') throw new CoreError('invalid_json_object');
  return value;
}
export async function startGateway(core, { port = 0, health = () => ({ ready: true }) } = {}) {
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new CoreError('invalid_port');
  const token = randomBytes(32).toString('base64url');
  const streams = new Set(); let closing = false;
  const extraRoutes = [];
  const server = createServer(async (req, res) => {
    const json = (status, value) => { res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(value)); };
    try {
      const supplied = (req.headers.authorization ?? '').replace(/^Bearer /, '');
      if (Buffer.byteLength(supplied) !== Buffer.byteLength(token) || !timingSafeEqual(Buffer.from(supplied), Buffer.from(token))) return json(401, { error: 'unauthenticated' });
      const url = new URL(req.url, 'http://127.0.0.1');
      if (req.method === 'GET' && url.pathname === '/health') {
        const status = health();
        return json(status.ready && !closing ? 200 : 503, {
          ...status,
          session_id: core.sessionId,
          pid: process.pid,
          ...(process.env.PA_BUNDLE_VERSION ? { bundle_version: process.env.PA_BUNDLE_VERSION } : {}),
          ...(process.env.PA_BUNDLE_ROOT ? { bundle_root: process.env.PA_BUNDLE_ROOT } : {}),
        });
      }
      if (req.method === 'GET' && url.pathname === '/api/v1/profile') return json(200, core.desktopProfile());
      if (req.method === 'GET' && url.pathname === '/api/v1/preferences') return json(200, core.runtimePreferences());
      if (closing) return json(503, { error: 'shutting_down' });
      if (req.method === 'POST' && url.pathname === '/api/v1/profile') return json(200, core.updateDesktopProfile(await body(req, 2 * 1024 * 1024)));
      if (req.method === 'POST' && url.pathname === '/api/v1/preferences') return json(200, core.updateRuntimePreferences(await body(req, 8192)));
      if (req.method === 'POST' && url.pathname === '/api/v1/bot/pause') return json(200, core.setPaused(true));
      if (req.method === 'POST' && url.pathname === '/api/v1/bot/resume') return json(200, core.setPaused(false));
      if (req.method === 'POST' && url.pathname === '/api/v1/chat/messages') return json(202, core.submit(await body(req)));
      if (req.method === 'GET' && url.pathname === '/api/v1/chat/messages') return json(200, { session_id: core.sessionId, items: core.history() });
      if (req.method === 'GET' && url.pathname === '/api/v1/chat/typing') return json(200, core.typingState());
      if (req.method === 'POST' && url.pathname === '/api/v1/chat/reactions') return json(200, core.toggleReaction(await body(req, 4096)));
      if (req.method === 'GET' && url.pathname === '/api/v1/search') {
        const q = url.searchParams.get('q') ?? '';
        const kindsParam = url.searchParams.get('kinds');
        const kinds = kindsParam ? kindsParam.split(',').map(s => s.trim()).filter(Boolean) : undefined;
        const limitParam = url.searchParams.get('limit');
        const limit = limitParam ? Number(limitParam) : 10;
        return json(200, core.unifiedSearch({ query: q, kinds, limit: Number.isInteger(limit) ? limit : 10 }));
      }
      if (req.method === 'GET' && url.pathname.startsWith('/api/v1/chat/submissions/')) return json(200, core.submission(decodeURIComponent(url.pathname.slice('/api/v1/chat/submissions/'.length))));
      if (req.method === 'POST' && url.pathname === '/api/v1/attachments') {
        const data = await body(req, 14 * 1024 * 1024);
        if (typeof data.base64 !== 'string' || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(data.base64)) throw new CoreError('invalid_base64');
        return json(201, core.storeAttachment(data.name, data.media_type, Buffer.from(data.base64, 'base64')));
      }
      if (req.method === 'GET' && url.pathname.startsWith('/api/v1/attachments/')) {
        const { meta, bytes } = core.attachmentBytes(url.pathname.slice('/api/v1/attachments/'.length));
        res.writeHead(200, { 'content-type': 'application/octet-stream', 'content-length': bytes.length, 'content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent(meta.name)}`, 'x-content-type-options': 'nosniff' });
        return res.end(bytes);
      }
      if (req.method === 'GET' && url.pathname === '/api/v1/events/stream') {
        const rawCursor = req.headers['last-event-id'] ?? url.searchParams.get('after') ?? '0';
        let cursor = 0;
        if (rawCursor === 'latest') {
          cursor = Number(core.db.prepare('SELECT coalesce(max(seq), 0) AS seq FROM events').get()?.seq ?? 0);
        } else {
          cursor = Number(rawCursor);
          if (!Number.isSafeInteger(cursor) || cursor < 0) throw new CoreError('invalid_event_cursor');
        }
        res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive' });
        streams.add(res);
        let initial = true;
        let lastTypingKey = null;
        const flush = () => {
          if (res.writableEnded || res.destroyed) return;
          try {
            let chunk = '';
            const typing = core.typingState();
            const typingKey = `${typing.active}:${typing.run_id ?? ''}`;
            if (initial) {
              initial = false;
              lastTypingKey = typingKey;
              chunk += cursor > 0 ? `: connected\nid: ${cursor}\n\n` : ': connected\n\n';
              if (cursor === 0 || rawCursor === 'latest' || typing.active) {
                chunk += `event: typing\ndata: ${JSON.stringify(typing)}\n\n`;
              }
            } else if (typingKey !== lastTypingKey) {
              lastTypingKey = typingKey;
              chunk += `event: typing\ndata: ${JSON.stringify(typing)}\n\n`;
            }
            for (const event of core.events(cursor)) {
              cursor = event.seq;
              chunk += `id: ${event.seq}\nevent: ${event.type}\ndata: ${JSON.stringify(event.data)}\n\n`;
            }
            if (chunk) res.write(chunk);
          } catch (error) { console.error(JSON.stringify({ event: 'sse.failed', code: error.code ?? 'event_read_failed' })); res.destroy(); }
        };
        const off = core.subscribe(flush);
        const heartbeat = setInterval(() => { if (!res.writableEnded && !res.destroyed) res.write(': keepalive\n\n'); }, 15000); heartbeat.unref();
        res.once('close', () => { clearInterval(heartbeat); off(); streams.delete(res); });
        flush(); return;
      }
      for (const route of extraRoutes) {
        if (route.method !== req.method) continue;
        const match = typeof route.path === 'string'
          ? (url.pathname === route.path ? [] : null)
          : url.pathname.match(route.path);
        if (!match) continue;
        const payload = req.method === 'POST' || req.method === 'PATCH' ? await body(req, route.limit ?? 65536) : undefined;
        const out = await route.handler({ req, res, url, match, body: payload, json });
        if (out !== undefined && !res.headersSent) {
          const isWrapped = typeof out?.status === 'number' && Object.hasOwn(out, 'body');
          json(isWrapped ? out.status : 200, isWrapped ? out.body : out);
        }
        return;
      }
      json(404, { error: 'not_found' });
    } catch (error) {
      if (res.headersSent) res.destroy();
      else json(error.status ?? 500, { error: error instanceof CoreError ? error.code : 'internal_error' });
      if (!(error instanceof CoreError)) console.error(JSON.stringify({ event: 'gateway.request_failed', code: error.code ?? 'internal_error' }));
    }
  });
  server.listen(port, '127.0.0.1');
  await once(server, 'listening');
  const discovery = { version: 1, url: `http://127.0.0.1:${server.address().port}`, token, pid: process.pid, account_id: core.accountId, bot_id: core.botId, session_id: core.sessionId };
  // Discovery is Bot-scoped, so different Bots cannot overwrite one another's endpoint.
  const discoveryPath = join(core.botDir, 'gateway.json');
  try { atomicJson(discoveryPath, discovery); }
  catch (error) { server.close(); throw error; }
  return {
    discovery, discoveryPath,
    registerRoute(route) {
      extraRoutes.push(route);
      return () => { const idx = extraRoutes.indexOf(route); if (idx >= 0) extraRoutes.splice(idx, 1); };
    },
    broadcast(event, data) {
      if (closing || !streams.size) return 0;
      const chunk = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
      let sent = 0;
      for (const stream of streams) {
        if (stream.writableEnded || stream.destroyed) continue;
        try { stream.write(chunk); sent += 1; } catch {}
      }
      return sent;
    },
    quiesce() { closing = true; },
    async close() {
      closing = true;
      for (const stream of streams) stream.end();
      await new Promise((resolve, reject) => { server.close(error => error ? reject(error) : resolve()); server.closeIdleConnections(); });
      try {
        if (JSON.parse(readFileSync(discoveryPath, 'utf8')).token === token) unlinkSync(discoveryPath);
      } catch (error) { if (error.code !== 'ENOENT') throw error; }
    },
  };
}
