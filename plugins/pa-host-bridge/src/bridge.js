import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { spawn } from 'node:child_process';
import { discover } from '@personal-agent/client/discovery';

const allowed = (method, path) => {
  const pathname = path.split('?')[0];
  if (method === 'GET' && ['/health', '/api/v1/state', '/api/v1/activity', '/api/v1/profile', '/api/v1/preferences', '/api/v1/chat/messages', '/api/v1/chat/typing', '/api/v1/search', '/api/v1/memory', '/api/v1/account/memory', '/api/v1/memory/candidates', '/api/v1/memory/dream', '/api/v1/dreaming/status', '/api/v1/dreaming/runs', '/api/v1/timers', '/api/v1/approvals', '/api/v1/permission', '/api/v1/model', '/api/v1/tasks', '/api/v1/tasks/engines', '/api/v1/proactive', '/api/v1/proactive/rules', '/api/v1/channels'].includes(pathname)) return true;
  if (method === 'POST' && ['/api/v1/profile', '/api/v1/preferences', '/api/v1/bot/pause', '/api/v1/bot/resume', '/api/v1/chat/messages', '/api/v1/chat/reactions', '/api/v1/attachments', '/api/v1/memory', '/api/v1/account/memory', '/api/v1/memory/candidates', '/api/v1/memory/dream', '/api/v1/memory/revert', '/api/v1/dreaming/run', '/api/v1/timers', '/api/v1/permission', '/api/v1/model', '/api/v1/tasks', '/api/v1/proactive', '/api/v1/proactive/scan', '/api/v1/proactive/rules'].includes(pathname)) return true;
  if (method === 'POST' && /^\/api\/v1\/(?:activity\/[a-zA-Z0-9_%:-]{1,160}\/action|approvals\/[a-zA-Z0-9_-]{1,80}\/decide|dreaming\/runs\/[a-zA-Z0-9_-]{1,80}\/rollback|tasks\/[a-zA-Z0-9_-]{1,80}\/cancel|tasks\/[a-zA-Z0-9_-]{1,80}\/update|timers\/[a-zA-Z0-9_-]{1,80}|channels\/[a-z0-9_-]{1,32}\/(?:pairing\/start|pairing\/poll|verify|enable|disable|unbind|settings|deliveries\/[a-f0-9]{64}\/(?:retry|acknowledge)))$/.test(pathname)) return true;
  if (method === 'DELETE' && /^\/api\/v1\/timers\/[a-zA-Z0-9_-]{1,80}$/.test(pathname)) return true;
  return method === 'GET' && /^\/api\/v1\/(?:chat\/submissions\/[a-zA-Z0-9_-]{1,128}|attachments\/[a-zA-Z0-9_-]{1,128}|dreaming\/runs\/[a-zA-Z0-9_-]{1,80}|timers\/[a-zA-Z0-9_-]{1,80}\/versions|channels\/[a-z0-9_-]{1,32}(?:\/deliveries)?)$/.test(pathname);
};

function isRecoverableDiscoveryError(error) {
  if (!error) return false;
  if (['unsafe_discovery', 'invalid_discovery', 'invalid_owner'].includes(error.message)) return false;
  return error.code === 'ENOENT' || error.message === 'stale_discovery' || error.name === 'TimeoutError' || error.name === 'TypeError' || error.cause?.code === 'ECONNREFUSED';
}

export function resolveKernelScript(explicit) {
  if (explicit && existsSync(explicit)) return explicit;
  for (const rel of ['../../../../runtime/start-dsh-kernel.js', '../../../runtime/start-dsh-kernel.js', '../../../scripts/start-dsh-kernel.js']) {
    const candidate = resolve(import.meta.dirname, rel);
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

// Tokens and discovery stay in the Node host. The renderer gets only public API responses.
export class HostBridge {
  constructor(options = {}) {
    this.options = options;
    this.pending = new Set();
    this.starting = null;
  }
  async ensureClient(signal) {
    if (typeof this.options.waitForInit === 'function') {
      await this.options.waitForInit();
      signal?.throwIfAborted?.();
    }
    try {
      return await discover(this.options);
    } catch (error) {
      if (!this.options.autoStart || !isRecoverableDiscoveryError(error)) throw error;
      this.starting ??= this.startAndWait().finally(() => { this.starting = null; });
      await this.starting;
      signal?.throwIfAborted?.();
      return discover(this.options);
    }
  }
  async startAndWait() {
    if (typeof this.options.spawnKernel === 'function') {
      await this.options.spawnKernel(this.options);
    } else {
      const script = resolveKernelScript(this.options.kernelScript);
      if (!script) throw new Error('kernel_launcher_missing');
      const env = {
        ...process.env,
        ELECTRON_RUN_AS_NODE: '1',
        ...(this.options.home ? { DS_DOT_HOME: this.options.home } : {}),
        ...(this.options.accountId ? { PA_ACCOUNT_ID: this.options.accountId } : {}),
        ...(this.options.botId ? { PA_BOT_ID: this.options.botId } : {}),
        ...(this.options.dshCliBin ? { DSH_CLI_BIN: this.options.dshCliBin } : {}),
        ...(this.options.bundleVersion ? { PA_BUNDLE_VERSION: this.options.bundleVersion } : {}),
        ...(this.options.bundleRoot ? { PA_BUNDLE_ROOT: this.options.bundleRoot } : {}),
      };
      const child = spawn(process.execPath, [script], { detached: true, stdio: 'ignore', windowsHide: true, env });
      child.unref();
    }
    const deadline = Date.now() + (this.options.startTimeoutMs ?? 15000);
    while (Date.now() < deadline) {
      try { return await discover(this.options); } catch (error) {
        if (!isRecoverableDiscoveryError(error)) throw error;
      }
      await new Promise(r => setTimeout(r, 250));
    }
    throw new Error('kernel_start_timeout');
  }
  async forward(path, { method = 'GET', body, signal, cursor } = {}) {
    const stream = path === '/api/v1/events/stream' && method === 'GET';
    if (!stream && !allowed(method, path)) return Response.json({ error: 'route_not_allowed' }, { status: 403 });
    if (stream && !/^(?:\d{1,16}|latest)$/.test(String(cursor ?? 0))) return Response.json({ error: 'invalid_event_cursor' }, { status: 400 });
    const controller = new AbortController(); this.pending.add(controller);
    const combined = signal ? AbortSignal.any([signal, controller.signal]) : controller.signal;
    let handedOff = false;
    try {
      const client = await this.ensureClient(combined);
      const response = await fetch(client.url + path, {
        method, redirect: 'error', signal: combined,
        headers: { authorization: `Bearer ${client.token}`, ...(stream ? { 'last-event-id': String(cursor ?? 0) } : {}), ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      const headers = new Headers({ 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
      for (const key of ['content-type', 'content-disposition']) if (response.headers.has(key)) headers.set(key, response.headers.get(key));
      if (!response.body) return new Response(null, { status: response.status, headers });
      const reader = response.body.getReader(); const pending = this.pending;
      let finished = false;
      const finish = () => { if (finished) return; finished = true; pending.delete(controller); reader.releaseLock(); };
      const output = new ReadableStream({
        async pull(target) {
          try { const { value, done } = await reader.read(); if (done) { finish(); target.close(); } else target.enqueue(value); }
          catch (error) { finish(); target.error(error); }
        },
        async cancel(reason) { try { await reader.cancel(reason); } finally { controller.abort(); finish(); } },
      });
      handedOff = true;
      return new Response(output, { status: response.status, headers });
    } catch {
      return Response.json({ error: 'kernel_unavailable' }, { status: 503 });
    } finally { if (!handedOff) this.pending.delete(controller); }
  }
  close() { for (const controller of this.pending) controller.abort(); this.pending.clear(); }
}
