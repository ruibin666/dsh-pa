import { mkdirSync, realpathSync } from 'node:fs';
import { randomUUID } from 'node:crypto';

function getOptionalService(ctx, name) {
  if (!ctx || typeof ctx !== 'object') return undefined;
  if (typeof ctx.get === 'function') {
    try { return ctx.get(name); } catch { return undefined; }
  }
  try { return ctx[name]; } catch { return undefined; }
}

function extractText(content) {
  if (typeof content === 'string') return content.trim();
  if (!Array.isArray(content)) return '';
  return content.flatMap(b => b?.type === 'text' && typeof b.text === 'string' ? [b.text] : []).join('').trim();
}

function parseSseBlock(block) {
  let event = 'message';
  const dataLines = [];
  for (const rawLine of block.split(/\r?\n/)) {
    if (!rawLine || rawLine.startsWith(':')) continue;
    if (rawLine.startsWith('event:')) event = rawLine.slice(6).trim();
    else if (rawLine.startsWith('data:')) dataLines.push(rawLine.slice(5).trimStart());
  }
  if (!dataLines.length) return null;
  try {
    return { event, data: JSON.parse(dataLines.join('\n')) };
  } catch {
    return null;
  }
}

export class DesktopTaskExecutor {
  constructor(ctx, bridge, { reconnectDelayMs = 1500, maxReconnectDelayMs = 8000 } = {}) {
    this.ctx = ctx;
    this.bridge = bridge;
    this.reconnectDelayMs = reconnectDelayMs;
    this.maxReconnectDelayMs = maxReconnectDelayMs;
    this.closed = false;
    this.streamController = null;
    this.activeJobs = new Map();
    this.loopPromise = null;
  }
  start() {
    if (this.loopPromise || this.closed) return this.loopPromise;
    this.loopPromise = this._runLoop();
    return this.loopPromise;
  }
  async _runLoop() {
    let delay = this.reconnectDelayMs;
    while (!this.closed) {
      try {
        await this._connectOnce();
        delay = this.reconnectDelayMs;
      } catch (err) {
        if (this.closed) break;
        delay = Math.min(delay * 2, this.maxReconnectDelayMs);
      }
      if (this.closed) break;
      await new Promise(resolve => {
        const timer = setTimeout(resolve, delay);
        timer.unref?.();
      });
    }
  }
  async _connectOnce() {
    const controller = new AbortController();
    this.streamController = controller;
    try {
      const client = await this.bridge.ensureClient(controller.signal);
      const response = await fetch(`${client.url}/api/v1/tasks/executor/stream?engines=dsh`, {
        method: 'GET',
        redirect: 'error',
        signal: controller.signal,
        headers: { authorization: `Bearer ${client.token}` },
      });
      if (!response.ok || !response.body) {
        throw new Error(`executor_stream_http_${response.status}`);
      }
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      try {
        while (!this.closed) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          let idx;
          while ((idx = buffer.indexOf('\n\n')) !== -1) {
            const block = buffer.slice(0, idx);
            buffer = buffer.slice(idx + 2);
            const parsed = parseSseBlock(block);
            if (parsed) this._handleEvent(parsed.event, parsed.data, client);
          }
        }
      } finally {
        reader.releaseLock();
      }
    } finally {
      if (this.streamController === controller) this.streamController = null;
    }
  }
  _handleEvent(event, data, client) {
    if (event === 'workspace.sync') {
      void this.syncWorkspaceTitle(data).catch(() => {});
      return;
    }
    if (event === 'task.dispatch') {
      void this.executeDispatch(data, client).catch(() => {});
      return;
    }
    if (event === 'task.cancel') {
      const active = this.activeJobs.get(data?.job_id);
      if (active) {
        active.cancelled = true;
        try { active.agent?.cancel?.({ kind: 'hook', reason: 'PA task cancelled' }); } catch {}
      }
    }
  }
  async _getJson(client, path) {
    const response = await fetch(`${client.url}${path}`, {
      method: 'GET',
      redirect: 'error',
      headers: { authorization: `Bearer ${client.token}` },
    });
    if (!response.ok) throw new Error(`task_context_http_${response.status}`);
    return await response.json();
  }
  _registerContextTools(agentCtx, client) {
    if (!agentCtx?.tools?.register) return [];
    const defs = [
      {
        name: 'read_foreground_history',
        description: 'Read recent public foreground conversation messages (optionally filtered by a keyword query).',
        parameters: {
          type: 'object',
          properties: {
            limit: { type: 'integer', description: 'Max number of recent messages (default 20, max 50).' },
            query: { type: 'string', description: 'Optional keyword to filter messages.' },
          },
          additionalProperties: false,
        },
        execute: async (args = {}) => {
          const qs = new URLSearchParams();
          if (args.limit !== undefined) qs.set('limit', String(args.limit));
          if (args.query) qs.set('query', String(args.query));
          const data = await this._getJson(client, `/api/v1/tasks/context/history?${qs.toString()}`);
          return JSON.stringify(data);
        },
      },
      {
        name: 'list_foreground_attachments',
        description: 'List recent attachments from the foreground conversation along with their local file paths.',
        parameters: {
          type: 'object',
          properties: {
            limit: { type: 'integer', description: 'Max number of attachments (default 15, max 50).' },
          },
          additionalProperties: false,
        },
        execute: async (args = {}) => {
          const qs = new URLSearchParams();
          if (args.limit !== undefined) qs.set('limit', String(args.limit));
          const data = await this._getJson(client, `/api/v1/tasks/context/attachments?${qs.toString()}`);
          return JSON.stringify(data);
        },
      },
      {
        name: 'read_bot_profile',
        description: 'Read the current Bot profile, workspace directory, and identity metadata.',
        parameters: { type: 'object', properties: {}, additionalProperties: false },
        execute: async () => JSON.stringify(await this._getJson(client, '/api/v1/tasks/context/profile')),
      },
      {
        name: 'search_account_memory',
        description: 'Read or search account-level background memory and preferences.',
        parameters: {
          type: 'object',
          properties: {
            query: { type: 'string', description: 'Optional keyword to filter memory lines.' },
          },
          additionalProperties: false,
        },
        execute: async (args = {}) => {
          const qs = new URLSearchParams();
          if (args.query) qs.set('query', String(args.query));
          const data = await this._getJson(client, `/api/v1/tasks/context/memory?${qs.toString()}`);
          return String(data?.text ?? '');
        },
      },
    ];
    const cleanups = [];
    for (const def of defs) {
      try {
        const off = agentCtx.tools.register({
          ...def,
          output: { schema: { type: 'string' }, render: (_args, v) => [{ type: 'text', text: String(v) }] },
        });
        if (typeof off === 'function') cleanups.push(off);
      } catch {}
    }
    return cleanups;
  }
  async _postJson(client, path, payload) {
    try {
      await fetch(`${client.url}${path}`, {
        method: 'POST',
        redirect: 'error',
        headers: {
          authorization: `Bearer ${client.token}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify(payload),
      });
    } catch {}
  }
  async syncWorkspaceTitle({ cwd, workspace_title } = {}) {
    if (!cwd || !workspace_title) return false;
    const registry = getOptionalService(this.ctx, 'workspaceRegistry');
    if (!registry || typeof registry.resolveByPath !== 'function') return false;
    let canonicalCwd;
    try {
      mkdirSync(cwd, { recursive: true, mode: 0o700 });
      canonicalCwd = realpathSync(cwd);
    } catch {
      return false;
    }
    const workspace = await registry.resolveByPath(canonicalCwd);
    if (!workspace) return false;
    if (workspace.title !== workspace_title && typeof workspace.setTitle === 'function') {
      await workspace.setTitle(workspace_title);
      return true;
    }
    return false;
  }
  async _ensureWorkspace(canonicalCwd, workspaceTitle) {
    const registry = getOptionalService(this.ctx, 'workspaceRegistry');
    if (!registry || typeof registry.create !== 'function') return null;
    const workspace = await registry.create(canonicalCwd, workspaceTitle || undefined);
    if (workspace && workspaceTitle && workspace.title !== workspaceTitle && typeof workspace.setTitle === 'function') {
      await workspace.setTitle(workspaceTitle);
    }
    return workspace;
  }
  async _ensureNativeAgent({ sessionId, canonicalCwd, workspace, followupInput }) {
    const agents = getOptionalService(this.ctx, 'agents');
    const sessionController = getOptionalService(this.ctx, 'sessionController');

    let agent = agents?.get?.(sessionId) ?? null;
    let createdHandle = null;

    if (!agent && followupInput && typeof agents?.resume === 'function') {
      try {
        createdHandle = await agents.resume({ resumeSessionId: sessionId });
        agent = createdHandle?.agent ?? createdHandle;
      } catch (err) {
        if (err?.name !== 'SessionPersistenceNotFoundError') throw err;
      }
    }
    if (!agent && typeof sessionController?.create === 'function') {
      const created = await sessionController.create({
        sessionId,
        ...(workspace ? { workspaceId: workspace.id } : { cwd: canonicalCwd }),
      });
      const resolvedId = created?.sessionId ?? sessionId;
      agent = agents?.get?.(resolvedId) ?? null;
      if (!agent && typeof agents?.resume === 'function') {
        createdHandle = await agents.resume({ resumeSessionId: resolvedId });
        agent = createdHandle?.agent ?? createdHandle;
      }
    }
    if (!agent && typeof agents?.create === 'function') {
      createdHandle = await agents.create({
        sessionId,
        meta: { cwd: canonicalCwd },
      });
      agent = createdHandle?.agent ?? createdHandle;
    }
    if (!agent) {
      throw new Error('desktop_native_agent_unavailable');
    }
    const actualSessionId = agent.id ?? sessionId;
    if (workspace && typeof workspace.attachSession === 'function') {
      try {
        await workspace.attachSession(actualSessionId);
      } catch {}
    }
    return { agent, sessionId: actualSessionId };
  }
  async executeDispatch(job, client) {
    const jobId = job?.job_id;
    if (!jobId) return;
    const rawCwd = job.cwd;
    const workspaceTitle = job.workspace_title || 'Personal Agent';
    let canonicalCwd = rawCwd;
    try {
      mkdirSync(rawCwd, { recursive: true, mode: 0o700 });
      canonicalCwd = realpathSync(rawCwd);
    } catch (err) {
      await this._postJson(client, `/api/v1/tasks/executor/jobs/${encodeURIComponent(jobId)}/complete`, {
        status: 'failed',
        summary: `workspace_dir_error: ${err?.message ?? err}`,
      });
      return;
    }

    const activeEntry = { agent: null, cancelled: false };
    this.activeJobs.set(jobId, activeEntry);
    let offSession = null;
    let offToolResult = null;
    let offApproval = null;
    let offError = null;
    let contextToolCleanups = [];
    try {
      const workspace = await this._ensureWorkspace(canonicalCwd, workspaceTitle);
      const { agent, sessionId } = await this._ensureNativeAgent({
        sessionId: job.session_id,
        canonicalCwd,
        workspace,
        followupInput: job.followup_input,
      });
      activeEntry.agent = agent;

      if (job.model?.provider && job.model?.model && typeof agent.model?.select === 'function') {
        if (!job.followup_input || !agent.model?.current?.()) {
          try { await agent.model.select(job.model); } catch {}
        }
      }

      const titles = getOptionalService(this.ctx, 'sessionTitle');
      if (titles && typeof titles.rename === 'function' && job.subject && !job.followup_input) {
        try {
          if (!titles.get?.(agent.session)) {
            titles.rename(agent.session, job.subject);
          }
        } catch {}
      }

      const meta = {
        external_session_id: sessionId,
        workspace_id: workspace?.id ?? '',
        workspace_title: workspace?.title ?? workspaceTitle,
        cwd: canonicalCwd,
      };
      await this._postJson(client, `/api/v1/tasks/executor/jobs/${encodeURIComponent(jobId)}/meta`, meta);

      let finalText = '';
      let failure = null;
      let waitingUserReason = '';
      const agentCtx = agent.ctx ?? this.ctx;
      const permissionMode = typeof job.permission_mode === 'string' ? job.permission_mode.trim() : '';
      const targetSandboxMode = permissionMode === 'danger-full-access'
        ? 'danger-full-access'
        : permissionMode === 'read-only'
          ? 'read-only'
          : permissionMode
            ? 'workspace-write'
            : '';
      if (targetSandboxMode && agent.session && typeof agent.session.append === 'function') {
        try {
          const sandboxPolicy = getOptionalService(agentCtx, 'sandboxPolicy') ?? getOptionalService(this.ctx, 'sandboxPolicy');
          const currentOverride = sandboxPolicy?.overrideOf?.(agent.session);
          if (currentOverride !== targetSandboxMode) {
            agent.session.append({ type: 'sandbox/mode', data: { mode: targetSandboxMode } });
          }
        } catch {}
      }
      contextToolCleanups = this._registerContextTools(agentCtx, client);
      const approvalBus = agentCtx?.on ? agentCtx : this.ctx;
      offApproval = approvalBus?.on?.('approval/request', async (req, next) => {
        const reqSid = req?.sessionId ?? req?.session?.id ?? req?.agent?.id ?? '';
        const matches = req?.agent === agent || (reqSid && reqSid === sessionId);
        if (!matches) return next();
        if (permissionMode === 'danger-full-access') {
          return { outcome: 'allowed-once' };
        }
        const reason = String(req?.reason ?? req?.message ?? `需要审批操作：${req?.toolName ?? 'unknown'}`).slice(0, 1000);
        void this._postJson(client, `/api/v1/tasks/executor/jobs/${encodeURIComponent(jobId)}/progress`, {
          blocked_approval: {
            tool: String(req?.toolName ?? req?.tool ?? ''),
            reason,
          },
        });
        return next();
      });
      offToolResult = agentCtx?.on?.('tools/result', (exec, result) => {
        if (exec?.agent !== agent) return;
        void this._postJson(client, `/api/v1/tasks/executor/jobs/${encodeURIComponent(jobId)}/progress`, {
          step: {
            kind: 'tool',
            tool: exec.name,
            isError: Boolean(result?.isError),
            summary: extractText(result?.content).slice(0, 300),
          },
        });
      });
      offSession = agentCtx?.on?.('session/event', (session, event) => {
        if (session !== agent.session) return;
        if (event.type === 'assistant/message') {
          const text = extractText(event.data?.message?.content);
          if (text) {
            finalText = text;
            void this._postJson(client, `/api/v1/tasks/executor/jobs/${encodeURIComponent(jobId)}/progress`, {
              progress_text: text.slice(0, 1200),
            });
          }
        }
        if (event.type === 'turn/end') {
          const kind = event.data?.reason?.kind;
          if (kind === 'error') {
            failure = event.data.reason.error ?? new Error('desktop_task_turn_error');
          } else if (['waiting_user', 'paused', 'suspended', 'approval', 'input_required'].includes(kind)) {
            waitingUserReason = String(event.data?.reason?.reason ?? event.data?.reason?.message ?? kind);
          }
        }
      });
      offError = agentCtx?.on?.('agent/error', evt => {
        if (!evt?.agent || evt.agent === agent) {
          failure = evt?.error ?? new Error('desktop_task_agent_error');
        }
      });

      const waitingProtocolHint = '\n\n[Background Task Protocol: You may call read_foreground_history, list_foreground_attachments, read_bot_profile, or search_account_memory if you need conversation context, files, or user preferences. If you hit a blocker, need user confirmation, or must ask the user a follow-up question before continuing, start your final reply with `[WAITING_USER]` followed by the exact question or blocker.]';
      const promptBody = job.followup_input
        ? `Task Subject: ${job.subject}\n\nPrevious Progress:\n${job.progress_text || '(none)'}\n\nNew User Input / Additional Instruction:\n${job.followup_input}${waitingProtocolHint}`
        : `Task Subject: ${job.subject}\n\nInstruction:\n${job.instruction}${waitingProtocolHint}`;

      await agent.followup({
        id: randomUUID(),
        role: 'user',
        content: [{ type: 'text', text: promptBody }],
        source: { kind: 'user' },
      });
      if (typeof agent.whenIdle === 'function') await agent.whenIdle();
      else if (typeof agent.waitForIdle === 'function') await agent.waitForIdle();

      if (activeEntry.cancelled) return;
      if (failure) {
        const failureSummary = failure instanceof Error
          ? failure.message
          : (failure && typeof failure === 'object'
            ? (typeof failure.message === 'string' ? failure.message
              : typeof failure.code === 'string' ? failure.code
              : JSON.stringify(failure))
            : String(failure));
        await this._postJson(client, `/api/v1/tasks/executor/jobs/${encodeURIComponent(jobId)}/complete`, {
          ...meta,
          status: 'failed',
          summary: String(failureSummary || 'desktop_task_failed').slice(0, 1000),
        });
        return;
      }
      const trimmedFinal = finalText.trim();
      const waitingPrefixMatch = trimmedFinal.match(/^\[WAITING_USER\]\s*/i);
      const isWaitingUser = Boolean(waitingUserReason || waitingPrefixMatch);
      const cleanedSummary = waitingPrefixMatch ? trimmedFinal.slice(waitingPrefixMatch[0].length).trim() : trimmedFinal;
      if (isWaitingUser) {
        const summary = cleanedSummary || waitingUserReason || 'Background task is waiting for user input.';
        await this._postJson(client, `/api/v1/tasks/executor/jobs/${encodeURIComponent(jobId)}/complete`, {
          ...meta,
          status: 'waiting_user',
          summary,
          next_step: (waitingUserReason || summary).slice(0, 1000),
        });
        return;
      }
      await this._postJson(client, `/api/v1/tasks/executor/jobs/${encodeURIComponent(jobId)}/complete`, {
        ...meta,
        status: trimmedFinal ? 'completed' : 'failed',
        summary: trimmedFinal || 'background_task_no_output',
      });
    } catch (err) {
      if (!activeEntry.cancelled) {
        await this._postJson(client, `/api/v1/tasks/executor/jobs/${encodeURIComponent(jobId)}/complete`, {
          status: 'failed',
          summary: String(err?.message ?? err ?? 'desktop_task_failed'),
        });
      }
    } finally {
      for (const off of contextToolCleanups) { try { off(); } catch {} }
      try { offApproval?.(); } catch {}
      try { offSession?.(); } catch {}
      try { offToolResult?.(); } catch {}
      try { offError?.(); } catch {}
      this.activeJobs.delete(jobId);
    }
  }
  close() {
    this.closed = true;
    try { this.streamController?.abort(); } catch {}
    for (const active of this.activeJobs.values()) {
      active.cancelled = true;
      try { active.agent?.cancel?.({ kind: 'hook', reason: 'Desktop host shutting down' }); } catch {}
    }
    this.activeJobs.clear();
  }
}
