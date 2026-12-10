import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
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

export function defaultBotWorkspaceDir(core) {
  return join(core.botDir, 'workspace');
}

export function resolveBotWorkspaceTitle(core) {
  try {
    const profile = core.desktopProfile?.();
    const name = profile?.botName ?? profile?.display_name;
    if (typeof name === 'string' && name.trim()) return name.trim();
  } catch {}
  return core.botId || 'Personal Agent';
}

function pickBackgroundEffort(efforts = [], env = process.env, profileEffort = '') {
  const ids = Array.isArray(efforts)
    ? efforts.map(e => (typeof e === 'string' ? e : e?.id)).filter(Boolean)
    : [];
  if (!ids.length) return undefined;
  const override = typeof env?.PA_TASK_REASONING_EFFORT === 'string' ? env.PA_TASK_REASONING_EFFORT.trim().toLowerCase() : '';
  if (override && ids.includes(override)) return override;
  const pref = typeof profileEffort === 'string' ? profileEffort.trim().toLowerCase() : '';
  if (pref && ids.includes(pref)) return pref;
  // Default background tasks to medium/balanced reasoning:
  // prefer explicit "medium", otherwise "low" on 4-tier [off, low, high, max] models.
  return ['medium', 'low', 'high'].find(id => ids.includes(id)) ?? ids[0];
}

async function resolveTaskModelSelection(ctx, core) {
  const agents = getOptionalService(ctx, 'agents');
  const base =
    agents?.get?.(core.sessionId)?.model?.current?.() ??
    getOptionalService(ctx, 'agentDefaultModel')?.currentSelection?.();
  if (!base?.provider || !base?.model) return undefined;
  let reasoningEffort = base.reasoningEffort;
  const llm = getOptionalService(ctx, 'llm');
  if (llm && typeof llm.resolveModelInfo === 'function') {
    try {
      const info = await llm.resolveModelInfo(base.provider, base.model);
      const picked = pickBackgroundEffort(info?.reasoning?.efforts, process.env, core.runtimePreferences?.()?.taskReasoningEffort);
      if (picked) reasoningEffort = picked;
    } catch {}
  }
  return {
    provider: base.provider,
    model: base.model,
    ...(reasoningEffort ? { reasoningEffort } : {}),
  };
}

export function buildBackgroundAccountContext(ctx) {
  try {
    const memory = getOptionalService(ctx, 'paMemory');
    const summary = memory?.accountBackgroundSummary?.();
    return typeof summary === 'string' && summary.trim() ? summary.trim() : '';
  } catch {
    return '';
  }
}

export function formatTaskAttachmentsBlock(core, task) {
  let ids = [];
  try { ids = JSON.parse(task?.attachment_ids || '[]'); } catch { ids = []; }
  if (!Array.isArray(ids) || !ids.length) return '';
  const lines = ['## Handed-Over Conversation Attachments'];
  for (const id of ids) {
    try {
      const meta = core.attachment(id);
      const localPath = join(core.attachmentDir, `${id}.bin`);
      lines.push(`- [${id}] ${meta.name} (${meta.media_type}, ${meta.size} bytes) path=${localPath}`);
    } catch {
      lines.push(`- [${id}] (missing)`);
    }
  }
  return lines.join('\n');
}

async function runOnLocalDshAgent(task, { signal, core, ctx, db, workspaceDir, reportProgress }) {
  const agents = getOptionalService(ctx, 'agents');
  if (!agents || typeof agents.create !== 'function') {
    throw new Error('dsh_agents_unavailable');
  }
  const cwd = workspaceDir || defaultBotWorkspaceDir(core);
  mkdirSync(cwd, { recursive: true, mode: 0o700 });
  const selection = await resolveTaskModelSelection(ctx, core);
  let reported = null;
  let finalText = '';
  let failure = null;

  const modelOpts = selection?.provider && selection?.model
    ? { provider: selection.provider, model: selection.model, ...(selection.reasoningEffort ? { reasoningEffort: selection.reasoningEffort } : {}) }
    : {};
  const setup = agentCtx => {
    agentCtx.systemPrompt?.section?.({
      name: 'pa-background-task-protocol',
      order: 900,
      interpolate: false,
      text: 'You are the background task execution engine of Dot on DeepSeek Harness. Work thoroughly in the workspace using native tools. You can use read_foreground_history, list_foreground_attachments, read_bot_profile, and search_account_memory whenever you need conversation context, files, or user preferences. When finished or blocked waiting for user input, call report_task_progress with your verified findings.',
    });
    agentCtx.tools?.register?.({
      name: 'read_foreground_history',
      description: 'Read recent public foreground conversation messages (optionally filtered by a keyword query).',
      parameters: {
        type: 'object',
        properties: {
          limit: { type: 'integer', description: 'Max number of recent messages to return (default 20, max 50).' },
          query: { type: 'string', description: 'Optional keyword to filter messages.' },
        },
        additionalProperties: false,
      },
      output: { schema: { type: 'string' }, render: (_args, v) => [{ type: 'text', text: String(v) }] },
      async execute(args = {}) {
        const limit = Math.max(1, Math.min(50, Number(args.limit) || 20));
        const q = typeof args.query === 'string' ? args.query.trim().toLowerCase() : '';
        const history = typeof core.completedHistory === 'function' ? core.completedHistory() : (core.history?.() ?? []);
        const filtered = q
          ? history.filter(m => String(m.content ?? '').toLowerCase().includes(q))
          : history;
        const slice = filtered.slice(-limit).map(m => ({
          seq: m.seq,
          role: m.role,
          kind: m.kind,
          content: String(m.content ?? '').slice(0, 1200),
          created_at: m.created_at,
          ...(Array.isArray(m.attachments) && m.attachments.length ? { attachments: m.attachments.map(a => ({ id: a.id, name: a.name, media_type: a.media_type })) } : {}),
        }));
        return JSON.stringify({ count: slice.length, items: slice });
      },
    });
    agentCtx.tools?.register?.({
      name: 'list_foreground_attachments',
      description: 'List recent attachments from the foreground conversation along with their local file paths.',
      parameters: {
        type: 'object',
        properties: {
          limit: { type: 'integer', description: 'Max number of attachments to return (default 15, max 50).' },
        },
        additionalProperties: false,
      },
      output: { schema: { type: 'string' }, render: (_args, v) => [{ type: 'text', text: String(v) }] },
      async execute(args = {}) {
        const limit = Math.max(1, Math.min(50, Number(args.limit) || 15));
        const rows = core.db?.prepare?.(
          'SELECT id, name, media_type, size, created_at FROM attachments ORDER BY created_at DESC LIMIT ?',
        )?.all(limit) ?? [];
        const items = rows.map(r => ({
          id: r.id,
          name: r.name,
          media_type: r.media_type,
          size: Number(r.size ?? 0),
          path: join(core.attachmentDir, `${r.id}.bin`),
          created_at: r.created_at,
        }));
        return JSON.stringify({ count: items.length, items });
      },
    });
    agentCtx.tools?.register?.({
      name: 'read_bot_profile',
      description: 'Read the current Bot profile, workspace directory, and identity metadata.',
      parameters: { type: 'object', properties: {}, additionalProperties: false },
      output: { schema: { type: 'string' }, render: (_args, v) => [{ type: 'text', text: String(v) }] },
      async execute() {
        return JSON.stringify({
          bot_id: core.botId,
          workspace_dir: workspaceDir,
          profile: core.desktopProfile?.() ?? {},
        });
      },
    });
    agentCtx.tools?.register?.({
      name: 'search_account_memory',
      description: 'Read or search account-level background memory and preferences.',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Optional keyword to filter memory lines.' },
        },
        additionalProperties: false,
      },
      output: { schema: { type: 'string' }, render: (_args, v) => [{ type: 'text', text: String(v) }] },
      async execute(args = {}) {
        const summary = buildBackgroundAccountContext(ctx);
        const q = typeof args.query === 'string' ? args.query.trim().toLowerCase() : '';
        if (!q) return summary || '(no account memory recorded)';
        const matched = summary.split('\n').filter(line => line.toLowerCase().includes(q));
        return matched.length ? matched.join('\n') : '(no matching memory entries)';
      },
    });
    agentCtx.tools?.register?.({
      name: 'report_task_progress',
      description: 'Report final completion or user-input blocker for this background task.',
      parameters: {
        type: 'object',
        properties: {
          summary: { type: 'string', description: 'Verified result or blocking question.' },
          done: { type: 'boolean', description: 'True when the task is complete.' },
          needs_user_input: { type: 'boolean', description: 'True when user input is required before continuing.' },
          next_step: { type: 'string', description: 'Optional next step if waiting for user.' },
        },
        required: ['summary'],
        additionalProperties: false,
      },
      output: { schema: { type: 'string' }, render: (_args, v) => [{ type: 'text', text: String(v) }] },
      async execute(args, exec) {
        reported = {
          status: args.needs_user_input ? 'waiting_user' : (args.done === false ? 'waiting_user' : 'completed'),
          summary: String(args.summary ?? ''),
          next_step: String(args.next_step ?? ''),
        };
        exec?.concludeTurn?.();
        return 'Task progress recorded.';
      },
    });
  };
  let handle = null;
  if (task.followup_input && typeof agents.resume === 'function') {
    try {
      handle = await agents.resume({ resumeSessionId: task.session_id, setup });
    } catch (err) {
      if (err?.name !== 'SessionPersistenceNotFoundError') throw err;
    }
  }
  if (!handle) {
    handle = await agents.create({
      sessionId: task.session_id,
      ...(Object.keys(modelOpts).length ? { agentOptions: modelOpts } : {}),
      meta: { cwd, parentSession: core.sessionId, origin: 'subagent' },
      setup,
    });
  }
  const agent = handle?.agent ?? handle;
  if (selection?.provider && selection?.model && typeof agent.model?.current === 'function' && !agent.model.current()) {
    await agent.model?.select?.(selection);
  }
  const agentCtx = agent.ctx ?? ctx;
  const approvals = getOptionalService(ctx, 'paApprovals');
  let parkedApproval = null;
  let replayingCallId = null;
  let replayResult = null;
  const offPreExecute = agentCtx.on?.('tools/pre-execute', (exec, next) => {
    if (exec?.agent !== agent) return next();
    if (parkedApproval) return { kind: 'deny', reason: 'Task parked for user approval' };
    if (approvals && exec.callId !== replayingCallId) {
      const decision = approvals.check(exec.name, exec.arguments ?? {});
      if (decision.kind === 'deny') return decision;
      if (decision.kind === 'approval') {
        const approval = approvals.request({
          task_id: task.id,
          tool: exec.name,
          args: exec.arguments ?? {},
          cwd,
          summary: decision.risk.summary,
          snapshot: {
            callId: exec.callId,
            tool: exec.name,
            args: exec.arguments ?? {},
            cwd,
            original_text: task.instruction,
          },
        });
        parkedApproval = {
          approval,
          promptText: approvals.formatPrompt(decision.risk, { tool: exec.name, cwd }),
        };
        reported = {
          status: 'waiting_user',
          summary: parkedApproval.promptText,
          next_step: `Waiting for user approval (${approval.id})`,
        };
        try { agent.cancel?.({ kind: 'hook', reason: 'Waiting for user approval' }); } catch {}
        return { kind: 'deny', reason: 'Suspended for approval' };
      }
    }
    return next();
  });
  const offToolResult = agentCtx.on?.('tools/result', (exec, result) => {
    if (exec?.agent !== agent) return;
    if (replayingCallId && exec.callId === replayingCallId) {
      replayResult = {
        isError: Boolean(result?.isError),
        output: extractText(result?.content),
      };
    }
    reportProgress?.({
      step: {
        kind: 'tool',
        tool: exec.name,
        isError: Boolean(result?.isError),
        summary: extractText(result?.content).slice(0, 300),
      },
    });
  });
  const offSession = agentCtx.on?.('session/event', (session, event) => {
    if (session !== agent.session) return;
    if (event.type === 'assistant/message') {
      const text = extractText(event.data?.message?.content);
      if (text) {
        finalText = text;
        reportProgress?.({ progress_text: text.slice(0, 1200) });
      }
    }
    if (event.type === 'turn/end' && event.data?.reason?.kind === 'error' && !parkedApproval) {
      failure = event.data.reason.error ?? new Error('task_turn_error');
    }
  });
  const offError = agentCtx.on?.('agent/error', evt => {
    if ((!evt?.agent || evt.agent === agent) && !parkedApproval) failure = evt?.error ?? new Error('task_agent_error');
  });
  const onAbort = () => { try { agent.cancel?.({ kind: 'hook', reason: 'PA task cancelled' }); } catch {} };
  signal.addEventListener('abort', onAbort, { once: true });
  try {
    signal.throwIfAborted();
    let approvalReceiptBlock = '';
    if (task.pending_approval_json && approvals) {
      let pendingApproval = null;
      try { pendingApproval = JSON.parse(task.pending_approval_json); } catch {}
      db.prepare("UPDATE tasks SET pending_approval_json='' WHERE id=?").run(task.id);
      if (pendingApproval?.approval_id) {
        let record = null;
        try { record = approvals.get(pendingApproval.approval_id); } catch {}
        if (record && record.status === 'approved') {
          approvals.consume(record.id, record.args_hash);
          const toolsService = getOptionalService(ctx, 'tools');
          if (toolsService?.resolve && toolsService?.execute) {
            const replayId = `approval-replay-${record.id}`;
            const call = { type: 'tool-call', id: replayId, name: record.tool, arguments: JSON.stringify(record.args) };
            const admitted = await toolsService.resolve({ agent, modelSelection: selection, signal });
            replayingCallId = replayId;
            try {
              const runReplay = () => toolsService.execute({ agent, toolSet: admitted, calls: [call], signal });
              if (typeof agent.runMaintenance === 'function') await agent.runMaintenance(runReplay);
              else await runReplay();
            } finally {
              replayingCallId = null;
              admitted?.dispose?.();
            }
            approvalReceiptBlock =
              `\n\nApproved Action Execution Receipt:\n` +
              `- tool: ${record.tool}\n` +
              `- args: ${JSON.stringify(record.args)}\n` +
              `- isError: ${Boolean(replayResult?.isError)}\n` +
              `- output: ${String(replayResult?.output ?? '').slice(0, 4000)}\n` +
              `The approved action has already been executed above. Continue the remaining steps without repeating this call.`;
          }
        }
      }
    }
    const bgContext = !task.followup_input ? buildBackgroundAccountContext(ctx) : '';
    const attachmentsBlock = !task.followup_input ? formatTaskAttachmentsBlock(core, task) : '';
    const extraBlocks = [attachmentsBlock, bgContext].filter(Boolean).join('\n\n');
    const promptBody = task.followup_input
      ? `Task Subject: ${task.subject}\n\nPrevious Progress:\n${task.progress_text || '(none)'}\n\nNew User Input / Additional Instruction:\n${task.followup_input}${approvalReceiptBlock}`
      : `Task Subject: ${task.subject}\n\nInstruction:\n${task.instruction}${extraBlocks ? `\n\n${extraBlocks}` : ''}`;
    await agent.followup({
      id: randomUUID(),
      role: 'user',
      content: [{ type: 'text', text: promptBody }],
      source: { kind: 'user' },
    });
    if (typeof agent.whenIdle === 'function') await agent.whenIdle();
    else if (typeof agent.waitForIdle === 'function') await agent.waitForIdle();
    if (parkedApproval && reported) return reported;
    if (failure) throw failure instanceof Error ? failure : new Error(String(failure?.message ?? failure));
    if (reported) return reported;
    if (!finalText.trim()) {
      return { status: 'failed', summary: 'background_task_no_output' };
    }
    const trimmedFinal = finalText.trim();
    const waitingPrefixMatch = trimmedFinal.match(/^\[WAITING_USER\]\s*/i);
    if (waitingPrefixMatch) {
      const cleaned = trimmedFinal.slice(waitingPrefixMatch[0].length).trim() || 'Background task is waiting for user input.';
      return { status: 'waiting_user', summary: cleaned, next_step: cleaned.slice(0, 1000) };
    }
    return { status: 'completed', summary: trimmedFinal };
  } finally {
    signal.removeEventListener('abort', onAbort);
    try { offPreExecute?.(); } catch {}
    try { offToolResult?.(); } catch {}
    try { offSession?.(); } catch {}
    try { offError?.(); } catch {}
    await handle?.dispose?.();
  }
}

export function createDshDriver({ executorHub } = {}) {
  return {
    id: 'dsh',
    label: 'DeepSeek Harness',
    description: 'Standard DSH Session attached to the Bot workspace in Desktop (with local kernel fallback when Desktop is offline).',
    status() {
      return {
        native_connected: Boolean(executorHub?.hasExecutor('dsh')),
        mode: executorHub?.hasExecutor('dsh') ? 'desktop_native' : 'local_fallback',
      };
    },
    async run(task, { signal, core, ctx, db, updateMeta, reportProgress }) {
      const workspaceDir = task.cwd || defaultBotWorkspaceDir(core);
      const workspaceTitle = task.workspace_title || resolveBotWorkspaceTitle(core);
      mkdirSync(workspaceDir, { recursive: true, mode: 0o700 });

      const selection = await resolveTaskModelSelection(ctx, core);

      // Use Desktop standard Session mode whenever Desktop Executor is connected,
      // unless this task is resuming a locally-parked approval replay.
      const canUseDesktop = Boolean(executorHub?.hasExecutor('dsh')) && !task.pending_approval_json;
      if (canUseDesktop) {
        updateMeta({
          execution_mode: 'desktop_native',
          cwd: workspaceDir,
          workspace_title: workspaceTitle,
        });
        const bgContext = !task.followup_input ? buildBackgroundAccountContext(ctx) : '';
        const attachmentsBlock = !task.followup_input ? formatTaskAttachmentsBlock(core, task) : '';
        const extraBlocks = [attachmentsBlock, bgContext].filter(Boolean).join('\n\n');
        const effectiveInstruction = extraBlocks
          ? `${task.instruction}\n\n${extraBlocks}`
          : task.instruction;
        const approvals = getOptionalService(ctx, 'paApprovals');
        const permissionMode = typeof approvals?.permissionMode === 'function' ? approvals.permissionMode() : '';
        const result = await executorHub.dispatch('dsh', {
          task_id: task.id,
          session_id: task.external_session_id || task.session_id,
          subject: task.subject,
          instruction: effectiveInstruction,
          followup_input: task.followup_input || '',
          progress_text: task.progress_text || '',
          cwd: workspaceDir,
          workspace_title: workspaceTitle,
          ...(permissionMode ? { permission_mode: permissionMode } : {}),
          ...(selection?.provider && selection?.model ? {
            model: {
              provider: selection.provider,
              model: selection.model,
              ...(selection.reasoningEffort ? { reasoningEffort: selection.reasoningEffort } : {}),
            },
          } : {}),
        }, {
          signal,
          onMeta: meta => updateMeta({
            ...(meta.external_session_id ? { external_session_id: meta.external_session_id } : {}),
            ...(meta.workspace_id ? { workspace_id: meta.workspace_id } : {}),
            ...(meta.workspace_title ? { workspace_title: meta.workspace_title } : {}),
            ...(meta.cwd ? { cwd: meta.cwd } : {}),
          }),
          onProgress: progress => reportProgress?.(progress),
        });
        if (result?.external_session_id || result?.workspace_id) {
          updateMeta({
            ...(result.external_session_id ? { external_session_id: result.external_session_id } : {}),
            ...(result.workspace_id ? { workspace_id: result.workspace_id } : {}),
            ...(result.workspace_title ? { workspace_title: result.workspace_title } : {}),
            ...(result.cwd ? { cwd: result.cwd } : {}),
          });
        }
        return result;
      }

      updateMeta({
        execution_mode: 'local_fallback',
        cwd: workspaceDir,
        workspace_title: workspaceTitle,
        external_session_id: task.session_id,
      });
      return runOnLocalDshAgent(task, { signal, core, ctx, db, workspaceDir, reportProgress });
    },
  };
}
