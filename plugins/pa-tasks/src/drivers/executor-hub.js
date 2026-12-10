import { randomUUID } from 'node:crypto';
import { CoreError } from '@personal-agent/core';

export class TaskExecutorHub {
  constructor() {
    this.clients = new Set();
    this.jobs = new Map();
  }
  attachStream(res, { engines = ['dsh'], clientId = randomUUID() } = {}) {
    const normalized = new Set(
      (Array.isArray(engines) ? engines : String(engines).split(','))
        .map(s => String(s).trim().toLowerCase())
        .filter(Boolean),
    );
    if (normalized.size === 0) normalized.add('dsh');
    const client = { id: clientId, res, engines: normalized };
    this.clients.add(client);

    res.writeHead(200, {
      'content-type': 'text/event-stream',
      'cache-control': 'no-cache',
      connection: 'keep-alive',
    });
    this._writeEvent(client, 'executor.ready', {
      client_id: client.id,
      engines: [...client.engines],
    });
    const heartbeat = setInterval(() => {
      if (!res.writableEnded && !res.destroyed) res.write(': keepalive\n\n');
    }, 15000);
    heartbeat.unref?.();

    const cleanup = () => {
      clearInterval(heartbeat);
      this.clients.delete(client);
      for (const [jobId, job] of this.jobs.entries()) {
        if (job.clientId !== client.id) continue;
        this.jobs.delete(jobId);
        job.reject(new Error('desktop_executor_disconnected'));
      }
    };
    res.once('close', cleanup);
    return { clientId: client.id, cleanup };
  }
  _writeEvent(client, event, data) {
    if (!client?.res || client.res.writableEnded || client.res.destroyed) return false;
    try {
      client.res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      return true;
    } catch {
      return false;
    }
  }
  _pickClient(engine) {
    const id = String(engine ?? 'dsh').trim().toLowerCase();
    for (const client of this.clients) {
      if (client.engines.has(id) && !client.res.writableEnded && !client.res.destroyed) return client;
    }
    return null;
  }
  hasExecutor(engine = 'dsh') {
    return Boolean(this._pickClient(engine));
  }
  connectedEngines() {
    const out = new Set();
    for (const client of this.clients) {
      if (client.res.writableEnded || client.res.destroyed) continue;
      for (const e of client.engines) out.add(e);
    }
    return [...out];
  }
  notifyWorkspaceSync({ cwd, workspace_title }) {
    if (!cwd || !workspace_title) return 0;
    let sent = 0;
    for (const client of this.clients) {
      if (this._writeEvent(client, 'workspace.sync', { cwd, workspace_title })) sent += 1;
    }
    return sent;
  }
  dispatch(engine, payload, { signal, onMeta, onProgress } = {}) {
    const client = this._pickClient(engine);
    if (!client) return Promise.reject(new Error('desktop_executor_unavailable'));
    const jobId = randomUUID();
    return new Promise((resolve, reject) => {
      if (signal?.aborted) return reject(signal.reason ?? new Error('aborted'));
      const onAbort = () => {
        const job = this.jobs.get(jobId);
        if (!job) return;
        this.jobs.delete(jobId);
        this._writeEvent(client, 'task.cancel', {
          job_id: jobId,
          task_id: payload.task_id,
          session_id: payload.session_id,
        });
        reject(signal.reason ?? new Error('aborted'));
      };
      signal?.addEventListener('abort', onAbort, { once: true });
      this.jobs.set(jobId, {
        clientId: client.id,
        onMeta,
        onProgress,
        resolve: result => {
          signal?.removeEventListener('abort', onAbort);
          resolve(result);
        },
        reject: err => {
          signal?.removeEventListener('abort', onAbort);
          reject(err);
        },
      });
      const ok = this._writeEvent(client, 'task.dispatch', {
        job_id: jobId,
        engine,
        ...payload,
      });
      if (!ok) {
        this.jobs.delete(jobId);
        signal?.removeEventListener('abort', onAbort);
        reject(new Error('desktop_executor_write_failed'));
      }
    });
  }
  reportMeta(jobId, meta = {}) {
    const job = this.jobs.get(jobId);
    if (!job) throw new CoreError('executor_job_not_found', 404);
    job.onMeta?.(meta);
    return { ok: true, job_id: jobId };
  }
  reportProgress(jobId, progress = {}) {
    const job = this.jobs.get(jobId);
    if (!job) throw new CoreError('executor_job_not_found', 404);
    job.onProgress?.(progress);
    return { ok: true, job_id: jobId };
  }
  complete(jobId, result = {}) {
    const job = this.jobs.get(jobId);
    if (!job) throw new CoreError('executor_job_not_found', 404);
    this.jobs.delete(jobId);
    job.resolve(result);
    return { ok: true, job_id: jobId };
  }
  close() {
    for (const [jobId, job] of this.jobs.entries()) {
      this.jobs.delete(jobId);
      job.reject(new Error('executor_hub_closed'));
    }
    for (const client of this.clients) {
      try { client.res.end(); } catch {}
    }
    this.clients.clear();
  }
}
