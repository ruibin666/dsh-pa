const TERMINAL_TASK_STATUSES = new Set(['completed', 'failed', 'cancelled']);

export function deriveBotState({
  coreFacts = {},
  foregroundPhase = null,
  tasksFact = null,
  approvalsFact = null,
  runtimeState = { status: 'running', capabilities: {} },
  instanceId = '',
  accountId = 'default',
  botId = 'main',
  revision = 1,
  updatedAt = new Date().toISOString(),
} = {}) {
  const runningRun = coreFacts.running ?? null;
  const eligiblePendingCount = Number(coreFacts.eligible_pending_count ?? 0);
  const nextEligibleAt = coreFacts.next_eligible_at ?? null;
  const unconfirmed = Array.isArray(coreFacts.unconfirmed) ? coreFacts.unconfirmed : [];
  const runOutcomes = Array.isArray(coreFacts.recent_outcomes) ? coreFacts.recent_outcomes : [];

  const activeTasks = Array.isArray(tasksFact?.active) ? tasksFact.active : [];
  const taskOutcomes = Array.isArray(tasksFact?.recent_outcomes) ? tasksFact.recent_outcomes : [];
  const taskStatusById = tasksFact?.status_by_id && typeof tasksFact.status_by_id === 'object'
    ? tasksFact.status_by_id
    : {};

  const rawPendingApprovals = Array.isArray(approvalsFact?.pending) ? approvalsFact.pending : [];
  const validApprovals = rawPendingApprovals.filter(a => {
    if (!a?.task_id) return true;
    const taskStatus = taskStatusById[a.task_id];
    if (taskStatus && TERMINAL_TASK_STATUSES.has(taskStatus)) return false;
    return true;
  });
  const taskIdsWithApproval = new Set(validApprovals.map(a => a.task_id).filter(Boolean));

  const blockers = [];
  for (const a of validApprovals) {
    blockers.push({
      kind: 'approval',
      id: a.id,
      run_id: a.run_id ?? null,
      task_id: a.task_id ?? null,
      tool: a.tool,
      summary: a.summary,
      created_at: a.created_at,
    });
  }
  for (const t of activeTasks) {
    if (t.status === 'waiting_user' && !taskIdsWithApproval.has(t.id)) {
      blockers.push({
        kind: 'task_input',
        id: t.id,
        task_id: t.id,
        subject: t.subject,
        next_step: t.next_step || '',
        version: Number(t.version ?? 1),
        updated_at: t.updated_at,
      });
    }
  }

  let runningTaskCount = 0;
  let queuedTaskCount = 0;
  let waitingTaskCount = 0;
  for (const t of activeTasks) {
    if (t.status === 'running') runningTaskCount += 1;
    else if (t.status === 'queued') queuedTaskCount += 1;
    else if (t.status === 'waiting_user') waitingTaskCount += 1;
  }

  // Overall Bot work status priority (§3): working > queued > waiting_user > idle
  let work = 'idle';
  if (runningRun || runningTaskCount > 0) {
    work = 'working';
  } else if (eligiblePendingCount > 0 || queuedTaskCount > 0) {
    work = 'queued';
  } else if (blockers.length > 0) {
    work = 'waiting_user';
  }

  const fgActive = runningRun
    ? {
      run_id: runningRun.run_id,
      event_id: runningRun.event_id,
      source: runningRun.source,
      phase: foregroundPhase && foregroundPhase.run_id === runningRun.run_id
        ? (foregroundPhase.phase || 'unknown')
        : 'unknown',
      active_tool_count: foregroundPhase && foregroundPhase.run_id === runningRun.run_id
        ? Number(foregroundPhase.active_tool_count ?? 0)
        : 0,
      created_at: runningRun.created_at,
    }
    : null;

  const foreground = {
    status: runningRun ? 'running' : (eligiblePendingCount > 0 ? 'queued' : 'idle'),
    active: fgActive,
    queued_count: eligiblePendingCount,
    next_eligible_at: nextEligibleAt,
  };

  const background = {
    active: activeTasks.map(t => ({
      id: t.id,
      subject: t.subject,
      engine: t.engine || 'dsh',
      status: t.status,
      version: Number(t.version ?? 1),
      phase: 'unknown',
      execution_mode: t.execution_mode || '',
      workspace_title: t.workspace_title || '',
      external_session_id: t.external_session_id || '',
      next_step: t.next_step || '',
      created_at: t.created_at,
      updated_at: t.updated_at,
    })),
    running_count: runningTaskCount,
    queued_count: queuedTaskCount,
    waiting_user_count: waitingTaskCount,
  };

  const attention = {
    blockers,
    blocker_count: blockers.length,
    unconfirmed: unconfirmed.map(u => ({
      kind: 'run',
      run_id: u.run_id,
      event_id: u.event_id,
      source: u.source,
      error_code: u.error_code ?? null,
      finished_at: u.finished_at ?? null,
    })),
    unconfirmed_count: unconfirmed.length,
  };

  const outcomes = [
    ...runOutcomes.map(r => ({
      kind: 'run',
      id: r.run_id,
      event_id: r.event_id,
      source: r.source,
      status: r.status,
      error_code: r.error_code ?? null,
      finished_at: r.finished_at ?? null,
    })),
    ...taskOutcomes.map(t => ({
      kind: 'task',
      id: t.id,
      subject: t.subject,
      engine: t.engine || 'dsh',
      version: Number(t.version ?? 1),
      status: t.status,
      ...(t.reason ? { reason: t.reason } : {}),
      finished_at: t.finished_at ?? null,
    })),
  ]
    .sort((a, b) => String(b.finished_at ?? '').localeCompare(String(a.finished_at ?? '')))
    .slice(0, 16);

  return {
    schema_version: 1,
    instance_id: instanceId,
    account_id: accountId,
    bot_id: botId,
    revision,
    updated_at: updatedAt,
    runtime: {
      status: runtimeState?.status || 'running',
      paused: Boolean(runtimeState?.paused),
      capabilities: runtimeState?.capabilities || {},
      ...(runtimeState?.fault ? { fault: runtimeState.fault } : {}),
    },
    work,
    foreground,
    background,
    attention,
    outcomes,
  };
}

function semanticFingerprint(state) {
  return JSON.stringify({
    runtime: state.runtime,
    work: state.work,
    foreground: state.foreground,
    background: state.background,
    attention: state.attention,
    outcomes: state.outcomes,
  });
}

export class BotStateService {
  constructor(core, { ctx, gateway, now = () => new Date() } = {}) {
    this.core = core;
    this.ctx = ctx;
    this.gateway = gateway;
    this.now = now;
    this.revision = 0;
    this.runtimeState = { status: 'starting', capabilities: {} };
    this.subscribers = new Set();
    this.eligibleTimer = null;
    this.closed = false;
    this.lastFingerprint = '';
    this.current = null;

    this.unsubCore = core.subscribe(() => this.recompute('core.notify'));
    this.unsubFacts = core.onStateFact?.(fact => {
      if (fact?.instance_id && fact.instance_id !== this.core.instanceId) return;
      this.recompute(fact?.type || 'fact');
    });
    this.recompute('init');
  }
  _readProvider(name) {
    const fn = this.core.stateProviders?.get?.(name);
    if (typeof fn !== 'function') return null;
    try { return fn(); } catch { return null; }
  }
  _inspectCapabilities() {
    const caps = { ...this.runtimeState.capabilities };
    if (this.ctx) {
      const fg = typeof this.ctx.get === 'function' ? this.ctx.get('paForeground') : this.ctx.paForeground;
      if (fg) {
        caps.foreground = fg.error
          ? { ok: false, error: fg.error.code ?? fg.error.message ?? 'foreground_failed' }
          : { ok: true };
      }
      const tasks = typeof this.ctx.get === 'function' ? this.ctx.get('paTasks') : this.ctx.paTasks;
      if (tasks?.executorHub) {
        caps.desktop_executor = { connected: Boolean(tasks.executorHub.hasExecutor?.('dsh')) };
      }
    }
    return caps;
  }
  _scheduleEligibleRecompute(nextEligibleAt) {
    if (this.eligibleTimer) {
      clearTimeout(this.eligibleTimer);
      this.eligibleTimer = null;
    }
    if (this.closed || !nextEligibleAt) return;
    const delay = Date.parse(nextEligibleAt) - this.now().getTime();
    const waitMs = Math.max(20, Math.min(Number.isFinite(delay) ? delay + 10 : 60_000, 60_000));
    this.eligibleTimer = setTimeout(() => {
      this.eligibleTimer = null;
      this.recompute('eligible_at.reached');
    }, waitMs);
    this.eligibleTimer.unref?.();
  }
  setRuntime(status, { fault = null, capabilities = null } = {}) {
    this.runtimeState = {
      status,
      capabilities: capabilities ? { ...this.runtimeState.capabilities, ...capabilities } : this.runtimeState.capabilities,
      ...(fault ? { fault: String(fault) } : {}),
    };
    return this.recompute(`runtime.${status}`);
  }
  recompute(reason = 'recompute') {
    if (this.closed) return this.current;
    const nowIso = this.now().toISOString();
    const coreFacts = this.core.foregroundRunsFact(nowIso);
    const foregroundPhase = this._readProvider('foreground_phase');
    const tasksFact = this._readProvider('tasks');
    const approvalsFact = this._readProvider('approvals');
    const runtimeState = {
      ...this.runtimeState,
      paused: Boolean(this.core.isPaused?.()),
      capabilities: this._inspectCapabilities(),
    };
    const next = deriveBotState({
      coreFacts,
      foregroundPhase,
      tasksFact,
      approvalsFact,
      runtimeState,
      instanceId: this.core.instanceId,
      accountId: this.core.accountId,
      botId: this.core.botId,
      revision: this.revision + 1,
      updatedAt: nowIso,
    });
    this._scheduleEligibleRecompute(next.foreground.next_eligible_at);
    const fp = semanticFingerprint(next);
    if (this.current && fp === this.lastFingerprint) {
      return this.current;
    }
    this.revision += 1;
    next.revision = this.revision;
    this.lastFingerprint = fp;
    this.current = next;
    for (const fn of this.subscribers) {
      try { fn(next, reason); } catch {}
    }
    this.gateway?.broadcast?.('bot.state_changed', next);
    return next;
  }
  snapshot() {
    return this.recompute('snapshot');
  }
  subscribe(fn) {
    if (typeof fn !== 'function') return () => {};
    this.subscribers.add(fn);
    return () => this.subscribers.delete(fn);
  }
  close() {
    if (this.closed) return;
    this.setRuntime('stopping');
    this.setRuntime('stopped');
    this.closed = true;
    if (this.eligibleTimer) { clearTimeout(this.eligibleTimer); this.eligibleTimer = null; }
    try { this.unsubCore?.(); } catch {}
    try { this.unsubFacts?.(); } catch {}
    this.subscribers.clear();
  }
}

export function attachState(core, gateway, options = {}) {
  const service = new BotStateService(core, { ...options, gateway });
  service.setRuntime('running');
  const cleanups = [() => service.close()];
  if (gateway?.registerRoute) {
    cleanups.push(
      gateway.registerRoute({
        method: 'GET',
        path: '/api/v1/state',
        handler: () => service.snapshot(),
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
