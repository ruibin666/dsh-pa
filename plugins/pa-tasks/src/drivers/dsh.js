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

async function runOnLocalDshAgent(task, { signal, core, ctx, db, workspaceDir }) {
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
      text: 'You are the background task execution engine of Dot on DeepSeek Harness. Work thoroughly in the workspace using native tools. When finished or blocked waiting for user input, call report_task_progress with your verified findings.',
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
    if (exec?.agent === agent && replayingCallId && exec.callId === replayingCallId) {
      replayResult = {
        isError: Boolean(result?.isError),
        output: extractText(result?.content),
      };
    }
  });
  const offSession = agentCtx.on?.('session/event', (session, event) => {
    if (session !== agent.session) return;
    if (event.type === 'assistant/message') {
      const text = extractText(event.data?.message?.content);
      if (text) finalText = text;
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
    const promptBody = task.followup_input
      ? `Task Subject: ${task.subject}\n\nPrevious Progress:\n${task.progress_text || '(none)'}\n\nNew User Input / Additional Instruction:\n${task.followup_input}${approvalReceiptBlock}`
      : `Task Subject: ${task.subject}\n\nInstruction:\n${task.instruction}${bgContext ? `\n\n${bgContext}` : ''}`;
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
    return { status: 'completed', summary: finalText };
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
    async run(task, { signal, core, ctx, db, updateMeta }) {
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
        const effectiveInstruction = bgContext
          ? `${task.instruction}\n\n${bgContext}`
          : task.instruction;
        const result = await executorHub.dispatch('dsh', {
          task_id: task.id,
          session_id: task.external_session_id || task.session_id,
          subject: task.subject,
          instruction: effectiveInstruction,
          followup_input: task.followup_input || '',
          progress_text: task.progress_text || '',
          cwd: workspaceDir,
          workspace_title: workspaceTitle,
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
      return runOnLocalDshAgent(task, { signal, core, ctx, db, workspaceDir });
    },
  };
}
