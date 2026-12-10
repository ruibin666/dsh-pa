import { CoreError, atomicJson } from '@personal-agent/core';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildForegroundSystemPrompt, currentLocalTimeLine, formatLocalTimestamp } from './foreground.js';
import { QuickResponse, composeQuickHoldingReply, resolveQuickResponseTimeoutMs } from './quick-response.js';
import { modelFromEnvironment } from './model.js';
import { AUTO_EFFORT_ID, AUTO_EFFORT_OPTION, resolveEffortFromTier, resolveForegroundAutoEffort } from './effort-router.js';

function getOptionalService(ctx, name) {
  if (!ctx || typeof ctx !== 'object') return undefined;
  if (typeof ctx.get === 'function') {
    try { return ctx.get(name); } catch { return undefined; }
  }
  try { return ctx[name]; } catch { return undefined; }
}

const IMAGE_MEDIA_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);
export const DEFAULT_AUTO_HANDOFF_MS = 30_000;

export function resolveAutoHandoffMs(explicit, env = process.env, profileValue) {
  if (explicit !== undefined && explicit !== null && explicit !== '') {
    const n = Number(explicit);
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  }
  if (env?.PA_FOREGROUND_AUTO_HANDOFF_MS !== undefined && env.PA_FOREGROUND_AUTO_HANDOFF_MS !== '') {
    const n = Number(env.PA_FOREGROUND_AUTO_HANDOFF_MS);
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  }
  if (profileValue !== undefined && profileValue !== null && profileValue !== '') {
    const n = Number(profileValue);
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  }
  return DEFAULT_AUTO_HANDOFF_MS;
}

export function resolveAutoHandoffMaxSteps(explicit, env = process.env) {
  if (explicit !== undefined && explicit !== null && explicit !== '') {
    const n = Number(explicit);
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  }
  if (env?.PA_FOREGROUND_AUTO_HANDOFF_MAX_STEPS !== undefined && env.PA_FOREGROUND_AUTO_HANDOFF_MAX_STEPS !== '') {
    const n = Number(env.PA_FOREGROUND_AUTO_HANDOFF_MAX_STEPS);
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  }
  return 0;
}

function extractReasoning(content) {
  if (!Array.isArray(content)) return '';
  return content
    .flatMap(b => (b?.type === 'reasoning' || b?.type === 'thinking') && typeof b.text === 'string' ? [b.text] : [])
    .join('\n')
    .trim();
}

function buildAutoHandoffTask({ batched, handoffSteps, reasoningNotes, draftText, elapsedMs, reason }) {
  const userTexts = batched
    .map(ev => typeof ev?.payload?.content === 'string' ? ev.payload.content.trim() : '')
    .filter(Boolean);
  const rawRequest = userTexts.join('\n\n') || 'Continue foreground user request';
  const quoted = batched
    .map(ev => ev?.payload?.quote?.text ? String(ev.payload.quote.text).trim() : '')
    .filter(Boolean);
  const firstLine = rawRequest.replace(/\s+/g, ' ').trim();
  const subject = (firstLine.length > 48 ? `${firstLine.slice(0, 48)}…` : firstLine) || '后台继续处理';

  const sections = [];
  sections.push(`Original User Request:\n${rawRequest}`);
  if (quoted.length) {
    sections.push(`Referenced Quoted Context:\n${quoted.join('\n---\n').slice(0, 1500)}`);
  }
  const elapsedSec = Math.max(1, Math.round((elapsedMs || 0) / 1000));
  const triggerLabel = reason === 'max_steps'
    ? `reached step threshold (${handoffSteps.length} tool steps, ~${elapsedSec}s)`
    : `exceeded foreground time budget (~${elapsedSec}s, ${handoffSteps.length} tool steps)`;
  if (handoffSteps.length) {
    const lines = handoffSteps.slice(-6).map((s, idx) => {
      const status = s.isError ? 'ERROR' : 'OK';
      const args = s.args ? ` ${String(s.args).replace(/\s+/g, ' ').slice(0, 80)}` : '';
      const excerpt = s.excerpt ? ` -> ${String(s.excerpt).replace(/\s+/g, ' ').slice(0, 80)}` : '';
      return `${idx + 1}. [${status}] ${s.tool}${args}${excerpt}`;
    });
    sections.push(`Foreground Steps Already Run (${triggerLabel}):\n${lines.join('\n')}`);
  } else {
    sections.push(`Auto-Handoff Context:\nForeground ${triggerLabel} before finishing.`);
  }
  if (reasoningNotes.length) {
    sections.push(`Latest Clue:\n${String(reasoningNotes.at(-1) ?? '').replace(/\s+/g, ' ').slice(0, 300)}`);
  }
  if (draftText) {
    sections.push(`Partial Draft:\n${String(draftText).replace(/\s+/g, ' ').slice(0, 300)}`);
  }
  sections.push(
    'Continuation:\n' +
    'Continue directly from the goal above without repeating already-succeeded steps. ' +
    'Use read_foreground_history, list_foreground_attachments, or workspace files if you need fuller context.',
  );
  const instruction = sections.join('\n\n').slice(0, 2000);
  return { subject, instruction };
}

function formatAutoHandoffReply({ subject, workspaceTitle, holdingPublished }) {
  const wsHint = workspaceTitle ? `（可在左侧「${workspaceTitle}」工作区里随时查看进度或直接接管）` : '';
  if (holdingPublished) {
    return `这件事查得比预想的深一点，我先把前面翻到的线索转成后台任务「${subject}」继续处理了${wsHint}，查完第一时间回来告诉你。`;
  }
  return `这件事需要多步深入处理，我已把刚才的进展转成后台任务「${subject}」继续推进${wsHint}，完成后我第一时间同步给你。`;
}

function hostUserMessage(content, source = {}) {
  const blocks = typeof content === 'string'
    ? [{ type: 'text', text: content }]
    : Array.isArray(content) ? content : [{ type: 'text', text: String(content ?? '') }];
  return {
    id: randomUUID(),
    role: 'user',
    content: blocks,
    source: { kind: 'user', ...Object.fromEntries(Object.entries(source).filter(([, v]) => v !== undefined)) },
  };
}

async function buildDshAttachmentBlocks(ctx, core, attachmentIds) {
  if (!attachmentIds.length) return [];
  const store = getOptionalService(ctx, 'attachments');
  if (!store) return [];
  const blocks = [];
  for (const id of attachmentIds) {
    const { meta, bytes } = core.attachmentBytes(id);
    if (IMAGE_MEDIA_TYPES.has(meta.media_type) && typeof store.saveImage === 'function') {
      try {
        const imageRef = await store.saveImage({ name: meta.name, mediaType: meta.media_type, data: bytes });
        blocks.push({ type: 'image', attachment: imageRef });
        continue;
      } catch {
        // Fall through to file handle if image normalization rejects the bytes.
      }
    }
    if (typeof store.saveFile === 'function') {
      try {
        const fileRef = await store.saveFile({ name: meta.name, data: bytes });
        blocks.push({ type: 'file', attachment: fileRef });
      } catch {}
    }
  }
  return blocks;
}

function replaceSessionSurface(agent) {
  const session = agent?.session;
  if (!session || !Array.isArray(session.surface?.nodes) || typeof session.append !== 'function') return false;
  const allNodes = session.surface.nodes;
  const firstIdx = allNodes.findIndex(seq => {
    const ev = typeof session.eventAt === 'function' ? session.eventAt(seq) : null;
    return ev?.type !== 'system/message';
  });
  const nodes = firstIdx >= 0 ? allNodes.slice(firstIdx) : [];
  if (nodes.length === 0) return false;
  session.append(
    'user/message',
    hostUserMessage('[Context reset for next turn]'),
    {
      surfaceOp: { op: 'replace', startSeq: nodes[0], endSeq: nodes[nodes.length - 1] },
      sourceEventSeqs: nodes,
    },
  );
  return true;
}

function extractText(content) {
  if (typeof content === 'string') return content.trim();
  if (!Array.isArray(content)) return '';
  return content.flatMap(block => block?.type === 'text' && typeof block.text === 'string' ? [block.text] : []).join('').trim();
}

const DSH_HISTORY_BUDGET = 8192;

function formatHistoryTurn(messages, budget = DSH_HISTORY_BUDGET) {
  const turns = [];
  for (const m of messages) {
    if (m.role === 'assistant' && m.kind === 'holding') continue;
    if (m.role === 'user') {
      const ts = m.created_at ? `[${formatLocalTimestamp(m.created_at, { includeDate: false })}] ` : '';
      const quote = m.quote?.content
        ? `\n  > Quoted (${m.quote.role || 'message'}): ${String(m.quote.content).replace(/\s+/g, ' ').trim().slice(0, 200)}`
        : '';
      turns.push([`${ts}User: ${m.content}${quote}`]);
    } else {
      turns.at(-1)?.push(`Assistant: ${m.content}`);
    }
  }
  for (const turn of turns) {
    if (turn.length === 1) turn.push('Assistant: [silent]');
  }
  const kept = [];
  let used = 0;
  for (const turn of turns.reverse()) {
    const cost = turn.reduce((n, line) => n + Buffer.byteLength(line) + 2, 0);
    if (used + cost > budget) break;
    kept.unshift(...turn);
    used += cost;
  }
  return kept;
}

function formatPayloadLines(payload) {
  if (!payload || typeof payload !== 'object') return [String(payload ?? '')];
  const lines = [];
  for (const [k, v] of Object.entries(payload)) {
    if (v === undefined || v === null || v === '') continue;
    if (typeof v === 'object') lines.push(`- ${k}: ${JSON.stringify(v)}`);
    else lines.push(`- ${k}: ${v}`);
  }
  return lines;
}

export function formatRunPrompt(completedMessages, currentInput, now = new Date()) {
  const parts = [currentLocalTimeLine(now)];
  const historyLines = formatHistoryTurn(completedMessages);
  if (historyLines.length) {
    parts.push('## Recent Conversation\n' + historyLines.join('\n'));
  }

  const events = Array.isArray(currentInput.current_events) ? currentInput.current_events : [];
  const allChat = events.length > 0 && events.every(ev => !ev.source || ev.source === 'chat');
  if (allChat && events.length === 1) {
    const ev = events[0];
    const ts = ev.received_at ? ` (${formatLocalTimestamp(ev.received_at)})` : '';
    const body = [];
    if (ev.quoted_message?.content) {
      body.push(`> Quoted (${ev.quoted_message.role || 'message'}): ${String(ev.quoted_message.content).replace(/\s+/g, ' ').trim().slice(0, 300)}`);
    }
    body.push(String(ev.text ?? ''));
    parts.push(`## Current Message${ts}\n${body.join('\n')}`);
  } else {
    const evBlocks = events.map((ev, idx) => {
      const ts = ev.received_at ? ` (${formatLocalTimestamp(ev.received_at)})` : '';
      const src = ev.source ?? 'chat';
      if (src === 'chat') {
        const quote = ev.quoted_message?.content
          ? `\n> Quoted (${ev.quoted_message.role || 'message'}): ${String(ev.quoted_message.content).replace(/\s+/g, ' ').trim().slice(0, 300)}`
          : '';
        return `${idx + 1}. [chat${ts}]${quote}\n${ev.text ?? ''}`;
      }
      return `${idx + 1}. [${src}${ts}]\n${formatPayloadLines(ev.payload).join('\n')}`;
    });
    parts.push(`## Current Events\n${evBlocks.join('\n\n')}`);
  }

  if (Array.isArray(currentInput.attachments) && currentInput.attachments.length) {
    const attLines = currentInput.attachments.map(a => `- ${a.name} (${a.media_type}, ${a.size} B)`);
    parts.push('## Attachments\n' + attLines.join('\n'));
  }
  if (currentInput.proactive_check_guidance) {
    parts.push('## Proactive Check Guidance\n' + currentInput.proactive_check_guidance);
  }
  if (currentInput.approval_execution_receipt) {
    parts.push('## Approved Action Result\n' + formatPayloadLines(currentInput.approval_execution_receipt).join('\n'));
  }
  if (currentInput.approval_decision) {
    parts.push('## User Approval Decision\n' + formatPayloadLines(currentInput.approval_decision).join('\n'));
  }
  if (currentInput.background_task_approval_handoff) {
    parts.push('## Background Task Approval Resumed\n' + formatPayloadLines(currentInput.background_task_approval_handoff).join('\n'));
  }
  if (currentInput.background_task_watchdog) {
    parts.push('## Background Task Watchdog Review\n' + formatPayloadLines(currentInput.background_task_watchdog).join('\n'));
  }
  return parts.join('\n\n');
}

function createQuickModelAdapter(ctx, getSelection) {
  const llm = getOptionalService(ctx, 'llm');
  if (llm && typeof llm.stream === 'function') {
    return {
      async complete(messages, _tools, signal, options = {}) {
        const selection = getSelection();
        if (!selection?.provider || !selection?.model) return { role: 'assistant', content: '' };
        const system = messages.find(m => m.role === 'system')?.content ?? '';
        const llmMessages = messages.filter(m => m.role !== 'system').map(m => ({
          role: m.role,
          content: [{ type: 'text', text: String(m.content ?? '') }],
        }));
        const stream = llm.stream({
          provider: selection.provider,
          model: selection.model,
          system,
          messages: llmMessages,
          maxTokens: options.maxTokens ?? 160,
          ...(options.thinking === false ? { reasoningEffort: 'off' } : {}),
        }, { signal });
        let text = '';
        for await (const chunk of stream) {
          if (chunk?.type === 'text-delta' && typeof chunk.text === 'string') text += chunk.text;
          else if (chunk?.type === 'text' && typeof chunk.text === 'string') text += chunk.text;
        }
        return { role: 'assistant', content: text.trim() };
      },
    };
  }
  return null;
}

/**
 * Native DSH Base foreground runner: runs the Bot foreground conversation on a real
 * DSH AgentLoop inside the isolated `pa-kernel` profile so foreground Harness == background Harness == normal DSH.
 */
export function createDshForegroundRunner(ctx, core, options = {}) {
  const workspaceDir = options.workspaceDir ?? join(core.accountDir, 'workspaces', 'default-workspace');
  mkdirSync(workspaceDir, { recursive: true, mode: 0o700 });

  let handle = null;
  let agent = null;
  let opening = null;
  let fallbackQuickModelPromise = null;
  let activeTurn = null;
  const offPhaseProvider = core.registerStateProvider?.('foreground_phase', () => {
    if (!activeTurn) return null;
    return {
      run_id: activeTurn.run.id,
      phase: activeTurn.phase || 'unknown',
      active_tool_count: activeTurn.activeCallIds ? activeTurn.activeCallIds.size : 0,
    };
  });
  let dynamicContextText = '';
  let currentBotProfile = null;

  const getSelection = () =>
    agent?.model?.current?.() ??
    getOptionalService(ctx, 'agentDefaultModel')?.currentSelection?.();

  async function ensureAgent() {
    if (agent) return agent;
    if (opening) return opening;
    opening = (async () => {
      const selection = getSelection();
      const presets = getOptionalService(ctx, 'agentPresets');
      const setup = async (agentCtx, createdAgent) => {
        if (presets) {
          await presets.mount(agentCtx, presets.presetForSession(createdAgent.session) ?? undefined);
        }
        agentCtx.systemPrompt?.section?.({
          name: 'pa-foreground-protocol',
          order: 900,
          interpolate: false,
          text: () => buildForegroundSystemPrompt({ botProfile: currentBotProfile, dynamicContextText, mode: 'dsh' }),
        });
        const scopedTools = agentCtx.tools;
        if (scopedTools && typeof scopedTools.register === 'function') {
          scopedTools.register({
            name: 'finish_quietly',
            description: 'Call when the user requests silence or no reply, or this turn needs no public message. Complete the turn normally without publishing any reply.',
            parameters: {
              type: 'object',
              properties: { reason: { type: 'string', description: 'Optional private reason; never shown to the user.' } },
              additionalProperties: false,
            },
            output: { schema: { type: 'string' }, render: (_args, value) => [{ type: 'text', text: String(value) }] },
            async execute(args, exec) {
              const reason = typeof args?.reason === 'string' ? args.reason : '';
              if (activeTurn) activeTurn.quiet = { reason };
              exec?.concludeTurn?.();
              return 'Turn completed quietly.';
            },
          });
          scopedTools.register({
            name: 'send_message',
            description: 'Publish the final user-facing reply through Outbox and end the turn. Prefer this for all normal replies so drafts or internal thoughts never leak.',
            parameters: {
              type: 'object',
              properties: { text: { type: 'string', description: 'The complete public reply.' } },
              required: ['text'],
              additionalProperties: false,
            },
            output: { schema: { type: 'string' }, render: (_args, value) => [{ type: 'text', text: String(value) }] },
            async execute(args, exec) {
              if (typeof args?.text !== 'string' || !args.text.trim()) throw new Error('invalid_send_message');
              if (activeTurn) activeTurn.explicitText = args.text;
              exec?.concludeTurn?.();
              return 'Reply published.';
            },
          });
          scopedTools.register({
            name: 'present',
            description: 'Deliver finished files from the account workspace as downloadable attachments in your reply. Use when the user asks to receive or download generated files.',
            parameters: {
              type: 'object',
              properties: {
                files: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: { path: { type: 'string', description: 'Absolute or relative path inside the workspace.' } },
                    required: ['path'],
                    additionalProperties: false,
                  },
                },
              },
              required: ['files'],
              additionalProperties: false,
            },
            output: { schema: { type: 'string' }, render: (_args, value) => [{ type: 'text', text: String(value) }] },
            async execute(args) {
              const files = Array.isArray(args?.files) ? args.files : [];
              if (files.length < 1 || files.length > 8) throw new Error('Present 1 to 8 workspace files.');
              const delivered = [];
              for (const item of files) {
                const meta = core.publishWorkspaceFile(workspaceDir, item?.path);
                delivered.push(meta);
                activeTurn?.presented?.set(meta.id, meta);
              }
              return 'Delivered: ' + delivered.map(f => f.name).join(', ');
            },
          });
          scopedTools.register({
            name: 'continue_followup',
            description: 'Keep an ongoing proactive check or follow-up active. Choose delivery="notify" to message the user and schedule the next check, or delivery="silent" to wait quietly until the next check.',
            parameters: {
              type: 'object',
              properties: {
                delivery: { type: 'string', enum: ['notify', 'silent'] },
                reason: { type: 'string', description: 'Basis for checking again.' },
                after_seconds: { type: 'integer', minimum: 1, description: 'Seconds until the next check.' },
                message: { type: 'string', description: 'Required when delivery is "notify".' },
                tracking_id: { type: 'string', description: 'Optional tracked item id; defaults to current proactive check tracking_id.' },
              },
              required: ['delivery', 'reason', 'after_seconds'],
              additionalProperties: false,
            },
            output: { schema: { type: 'string' }, render: (_args, value) => [{ type: 'text', text: String(value) }] },
            async execute(args, exec) {
              const delivery = args?.delivery;
              const reason = typeof args?.reason === 'string' ? args.reason.trim() : '';
              const afterSeconds = args?.after_seconds;
              const msg = typeof args?.message === 'string' ? args.message.trim() : '';
              if (!['notify', 'silent'].includes(delivery) || !reason || !Number.isSafeInteger(afterSeconds) || afterSeconds < 1 || (delivery === 'notify' && !msg) || (delivery === 'silent' && msg)) {
                throw new Error('invalid_continuation');
              }
              const trackingId = (typeof args?.tracking_id === 'string' && args.tracking_id.trim()) || activeTurn?.run?.payload?.tracking_id || null;
              const proactive = options.proactive ?? getOptionalService(ctx, 'paProactive');
              const timers = options.timers ?? getOptionalService(ctx, 'paTimers');
              if (trackingId && proactive?.updateItem) {
                proactive.updateItem({
                  id: trackingId,
                  next_check_at: new Date(Date.now() + afterSeconds * 1000).toISOString(),
                  ...(msg ? { last_reported_summary: msg.slice(0, 1000) } : {}),
                });
              } else if (timers?.create) {
                timers.create({ title: reason.slice(0, 120), prompt: reason, delay_seconds: afterSeconds });
              }
              if (activeTurn) {
                if (delivery === 'notify') activeTurn.explicitText = msg;
                else activeTurn.quiet = { reason: reason.slice(0, 3000) };
              }
              exec?.concludeTurn?.();
              return 'Follow-up decision recorded.';
            },
          });
          scopedTools.register({
            name: 'finish_followup',
            description: 'End an ongoing proactive check or follow-up. Choose delivery="notify" to publish the final result, or delivery="silent" to close quietly.',
            parameters: {
              type: 'object',
              properties: {
                delivery: { type: 'string', enum: ['notify', 'silent'] },
                text: { type: 'string', description: 'Final result text for notify, or closing reason for silent.' },
                tracking_id: { type: 'string', description: 'Optional tracked item id to mark resolved.' },
              },
              required: ['delivery', 'text'],
              additionalProperties: false,
            },
            output: { schema: { type: 'string' }, render: (_args, value) => [{ type: 'text', text: String(value) }] },
            async execute(args, exec) {
              const delivery = args?.delivery;
              const text = typeof args?.text === 'string' ? args.text.trim() : '';
              if (!['notify', 'silent'].includes(delivery) || !text) throw new Error('invalid_finish_followup');
              const trackingId = (typeof args?.tracking_id === 'string' && args.tracking_id.trim()) || activeTurn?.run?.payload?.tracking_id || null;
              const proactive = options.proactive ?? getOptionalService(ctx, 'paProactive');
              if (trackingId && proactive?.updateItem) {
                proactive.updateItem({
                  id: trackingId,
                  status: 'resolved',
                  next_check_at: null,
                  ...(delivery === 'notify' ? { last_reported_summary: text.slice(0, 1000) } : {}),
                });
              }
              if (activeTurn) {
                if (delivery === 'notify') activeTurn.explicitText = text;
                else activeTurn.quiet = { reason: text.slice(0, 3000) };
              }
              exec?.concludeTurn?.();
              return 'Follow-up finished.';
            },
          });
          for (const tool of core.tools.values()) {
            scopedTools.register({
              name: tool.name,
              description: tool.description,
              parameters: tool.parameters,
              output: { schema: { type: 'string' }, render: (_args, value) => [{ type: 'text', text: String(value) }] },
              async execute(args) {
                const res = await tool.execute(args, { run: activeTurn?.run, signal: activeTurn?.signal });
                return JSON.stringify(res) ?? 'null';
              },
            });
          }
        }
      };

      const sessionId = core.sessionId;
      let resolved = ctx.agents.get?.(sessionId);
      if (!resolved && typeof ctx.agents.resume === 'function') {
        try {
          resolved = await ctx.agents.resume({ resumeSessionId: sessionId, setup });
        } catch (error) {
          if (error?.name !== 'SessionPersistenceNotFoundError') throw error;
        }
      }
      if (!resolved) {
        const agentPreset = presets ? (await presets.resolve())?.id : undefined;
        const modelOpts = selection?.provider && selection?.model
          ? {
              provider: selection.provider,
              model: selection.model,
              ...(selection.reasoningEffort ? { reasoningEffort: selection.reasoningEffort } : {}),
            }
          : {};
        resolved = await ctx.agents.create({
          sessionId,
          ...modelOpts,
          meta: { cwd: workspaceDir, ...(agentPreset ? { agentPreset } : {}) },
          setup,
        });
      }
      handle = resolved;
      agent = resolved?.agent ?? resolved;
      if (selection?.provider && selection?.model && typeof agent.model?.current === 'function' && !agent.model.current()) {
        await agent.model?.select?.(selection);
      }
      return agent;
    })().finally(() => { opening = null; });
    return opening;
  }

  async function resolveQuickModel() {
    if (options.quickModel) return options.quickModel;
    const llmAdapter = createQuickModelAdapter(ctx, getSelection);
    if (llmAdapter) return llmAdapter;
    fallbackQuickModelPromise ??= modelFromEnvironment().catch(() => null);
    return fallbackQuickModelPromise;
  }

  const modelPolicyPath = join(core.botDir, 'model-policy.json');
  const readModelPolicy = () => {
    try {
      if (!existsSync(modelPolicyPath)) return null;
      const parsed = JSON.parse(readFileSync(modelPolicyPath, 'utf8'));
      return parsed && typeof parsed === 'object' ? parsed : null;
    } catch {
      return null;
    }
  };
  const writeModelPolicy = policy => {
    try { atomicJson(modelPolicyPath, policy); } catch {}
  };
  const effortsCache = new Map();
  const resolveModelEfforts = async (provider, model) => {
    const key = `${provider}/${model}`;
    if (effortsCache.has(key)) return effortsCache.get(key);
    const llm = getOptionalService(ctx, 'llm');
    if (!llm || typeof llm.resolveModelInfo !== 'function') return [];
    try {
      const info = await llm.resolveModelInfo(provider, model);
      const efforts = Array.isArray(info?.reasoning?.efforts) ? info.reasoning.efforts : [];
      effortsCache.set(key, efforts);
      return efforts;
    } catch {
      return [];
    }
  };

  return {
    get name() {
      const sel = getSelection();
      return sel?.model ? `${sel.provider}/${sel.model}` : 'dsh-base';
    },
    async modelCatalog() {
      const liveAgent = await ensureAgent();
      const llm = getOptionalService(ctx, 'llm');
      const groups = [], failures = [];
      for (const provider of llm.listProviders()) {
        try {
          const models = await Promise.all((await llm.listModels(provider.id)).map(async model => {
            const resolved = await llm.resolveModelInfo(provider.id, model.id);
            const hasReasoning = Boolean(resolved.reasoning?.efforts?.length);
            const reasoning = hasReasoning
              ? {
                ...resolved.reasoning,
                efforts: [AUTO_EFFORT_OPTION, ...resolved.reasoning.efforts.filter(e => e.id !== AUTO_EFFORT_ID)],
              }
              : undefined;
            if (hasReasoning) effortsCache.set(`${provider.id}/${model.id}`, resolved.reasoning.efforts);
            return { id: model.id, name: model.name, ...(model.badge ? { badge: model.badge } : {}),
              ...(reasoning ? { reasoning } : {}) };
          }));
          groups.push({ id: provider.id, name: provider.name, models });
        }
        catch { failures.push({ id: provider.id, name: provider.name, message: '模型目录暂不可用' }); }
      }
      const liveCurrent = liveAgent.model.current() ?? null;
      const policy = readModelPolicy();
      const current = liveCurrent && policy?.mode === AUTO_EFFORT_ID
        && (!policy.provider || policy.provider === liveCurrent.provider)
        && (!policy.model || policy.model === liveCurrent.model)
        ? { ...liveCurrent, reasoningEffort: AUTO_EFFORT_ID }
        : liveCurrent;
      return { current, groups, failures };
    },
    async selectModel(selection) {
      if (!selection || typeof selection.provider !== 'string' || typeof selection.model !== 'string'
        || (selection.reasoningEffort !== undefined && typeof selection.reasoningEffort !== 'string')) throw new CoreError('invalid_model_selection');
      const liveAgent = await ensureAgent();
      if (activeTurn || core.db.prepare("SELECT 1 FROM runs WHERE status = 'running' LIMIT 1").get()) throw new CoreError('model_busy', 409);
      const llm = getOptionalService(ctx, 'llm');
      if (!llm.listProviders().some(provider => provider.id === selection.provider)) throw new CoreError('invalid_model_selection');
      const models = await llm.listModels(selection.provider);
      if (!models.some(model => model.id === selection.model)) throw new CoreError('invalid_model_selection');
      const resolved = await llm.resolveModelInfo(selection.provider, selection.model);
      const nativeEfforts = Array.isArray(resolved.reasoning?.efforts) ? resolved.reasoning.efforts : [];
      if (nativeEfforts.length) effortsCache.set(`${selection.provider}/${selection.model}`, nativeEfforts);
      const isAuto = selection.reasoningEffort === AUTO_EFFORT_ID;
      if (isAuto && !nativeEfforts.length) throw new CoreError('invalid_model_selection');
      if (selection.reasoningEffort !== undefined && !isAuto && !nativeEfforts.some(effort => effort.id === selection.reasoningEffort)) throw new CoreError('invalid_model_selection');
      if (activeTurn || core.db.prepare("SELECT 1 FROM runs WHERE status = 'running' LIMIT 1").get()) throw new CoreError('model_busy', 409);
      // Native selection appends to the PA session, not the Desktop host session.

      if (isAuto) {
        const baselineEffort = resolveEffortFromTier(nativeEfforts, 'low');
        await liveAgent.model.select({
          provider: selection.provider,
          model: selection.model,
          ...(baselineEffort ? { reasoningEffort: baselineEffort } : {}),
        });
        writeModelPolicy({
          mode: AUTO_EFFORT_ID,
          provider: selection.provider,
          model: selection.model,
          reasoningEffort: AUTO_EFFORT_ID,
        });
        return {
          current: {
            ...(liveAgent.model.current() ?? { provider: selection.provider, model: selection.model }),
            reasoningEffort: AUTO_EFFORT_ID,
          },
        };
      }

      await liveAgent.model.select({ provider: selection.provider, model: selection.model,
        ...(selection.reasoningEffort === undefined ? {} : { reasoningEffort: selection.reasoningEffort }) });
      writeModelPolicy({
        mode: 'manual',
        provider: selection.provider,
        model: selection.model,
        ...(selection.reasoningEffort === undefined ? {} : { reasoningEffort: selection.reasoningEffort }),
      });
      return { current: liveAgent.model.current() };
    },
    async execute(run, signal) {
      const liveAgent = await ensureAgent();
      currentBotProfile = typeof core.desktopProfile === 'function' ? core.desktopProfile() : null;
      const contextParts = [];
      for (const [key, fn] of core.contexts.entries()) {
        if (key === 'desktop-profile') continue;
        contextParts.push(await fn({ run, signal }));
      }
      dynamicContextText = contextParts.filter(Boolean).join('\n\n');

      const completed = core.completedHistory({ excludeRunId: run.id, maxInboxSeq: run.max_inbox_seq });
      const isChat = !run.source || run.source === 'chat';
      const attachmentIds = Array.isArray(run.payload?.attachment_ids) ? run.payload.attachment_ids : [];
      const batched = Array.isArray(run.batched_events) && run.batched_events.length ? run.batched_events : [run];
      const currentInput = {
        current_events: batched.map(ev => {
          const evIsChat = !ev.source || ev.source === 'chat';
          return {
            event_id: ev.event_id,
            source: ev.source ?? 'chat',
            ...(evIsChat ? { text: ev.payload.content } : { payload: ev.payload }),
            ...(evIsChat && ev.payload.quote ? { quoted_message: ev.payload.quote } : {}),
            ...(ev.created_at ? { received_at: ev.created_at } : {}),
          };
        }),
      };
      if (attachmentIds.length) {
        currentInput.attachments = attachmentIds.map(id => core.attachment(id));
      }
      if (run.source === 'proactive' && run.payload?.type === 'proactive.check') {
        currentInput.proactive_check_guidance = 'This is a scheduled proactive check. Only notify the user if there is a genuinely new, actionable update. Use continue_followup (notify or silent) to keep checking, finish_followup (notify or silent) to close this tracked item, or finish_quietly if nothing changed.';
      }

      const work = { step: 1, phase: 'generating', active_tools: [], recent_tools: [] };
      const workSnapshot = () => ({
        step: work.step,
        phase: work.phase,
        ...(work.active_tools.length ? { active_tools: [...work.active_tools] } : {}),
        ...(work.recent_tools.length ? { recent_tools: work.recent_tools.slice(-4) } : {}),
      });

      const turnStartedAt = Date.now();
      const tasksService = options.tasks ?? getOptionalService(ctx, 'paTasks');
      if (
        batched.length === 1 &&
        batched[0]?.source === 'tasks' &&
        batched[0]?.payload?.type === 'task.watchdog' &&
        tasksService &&
        typeof tasksService.get === 'function'
      ) {
        const wdPayload = batched[0].payload;
        let currentTask = null;
        try { currentTask = tasksService.get(wdPayload.task_id); } catch { currentTask = null; }
        if (!currentTask || !['queued', 'running', 'waiting_user'].includes(currentTask.status)) {
          core.journal(run.id, 'task_watchdog.settled', {
            task_id: wdPayload.task_id,
            status: currentTask?.status ?? 'missing',
          });
          core.completeQuietly(run.id, 'task_watchdog_already_settled');
          return;
        }
        const nextCheckIndex = Math.max(1, Math.trunc(Number(wdPayload.check_index ?? 1))) + 1;
        tasksService.scheduleWatchdog?.(currentTask.id, { checkIndex: nextCheckIndex });
        currentInput.background_task_watchdog = {
          task_id: currentTask.id,
          subject: currentTask.subject,
          status: currentTask.status,
          check_index: Number(wdPayload.check_index ?? 1),
          updated_at: currentTask.updated_at,
          ...(currentTask.next_step ? { next_step: currentTask.next_step } : {}),
          ...(currentTask.progress_text ? { progress_text: String(currentTask.progress_text).slice(0, 1200) } : {}),
          guidance: 'Scheduled watchdog check for an active background task. If it is waiting_user or appears stuck/needs attention, proactively update or ask the user; if it is progressing normally with nothing new to report, call finish_quietly without disturbing the user.',
        };
      }
      const canAutoHandoff = Boolean(isChat && tasksService && typeof tasksService.start === 'function');
      const autoHandoffMs = canAutoHandoff ? resolveAutoHandoffMs(options.autoHandoffMs, process.env, core.runtimePreferences?.()?.autoHandoffMs) : 0;
      const autoHandoffMaxSteps = canAutoHandoff ? resolveAutoHandoffMaxSteps(options.autoHandoffMaxSteps, process.env) : 0;

      const turn = {
        run,
        signal,
        phase: 'preparing',
        activeCallIds: new Set(),
        quiet: null,
        explicitText: null,
        finalText: '',
        failure: null,
        presented: new Map(),
        parkedApproval: null,
        replayingCallId: null,
        replayResult: null,
        autoHandoff: null,
        delegatedBackgroundTask: false,
        softHandoff: null,
        holdingPublished: false,
        completedToolSteps: 0,
        handoffSteps: [],
        reasoningNotes: [],
      };
      activeTurn = turn;
      const setPhase = (nextPhase, extra = {}) => {
        if (turn.phase === nextPhase && !extra.force) return;
        turn.phase = nextPhase;
        core.emitStateFact?.('run.phase_changed', {
          run_id: run.id,
          phase: nextPhase,
          active_tool_count: turn.activeCallIds.size,
          ...(extra.call_id ? { call_id: extra.call_id } : {}),
        });
      };
      core.emitStateFact?.('run.phase_changed', {
        run_id: run.id,
        phase: 'preparing',
        active_tool_count: 0,
      });
      const cleanups = [];
      const agentCtx = liveAgent.ctx ?? ctx;
      const approvals = options.approvals ?? getOptionalService(ctx, 'paApprovals');

      const softHandoffGraceMs = Number.isFinite(Number(options.softHandoffGraceMs))
        ? Math.max(0, Math.trunc(Number(options.softHandoffGraceMs)))
        : 10_000;
      let hardHandoffTimer = null;

      const executeHardHandoff = reason => {
        if (!canAutoHandoff || turn.autoHandoff || turn.parkedApproval || turn.quiet || turn.explicitText || turn.delegatedBackgroundTask) return false;
        turn.autoHandoff = { reason, elapsed_ms: Date.now() - turnStartedAt };
        core.journal(run.id, 'auto_handoff.triggered', {
          reason,
          elapsed_ms: turn.autoHandoff.elapsed_ms,
          tool_steps: turn.completedToolSteps,
        });
        try { liveAgent.cancel?.({ kind: 'hook', reason: 'PA foreground auto-handoff to background task' }); } catch {}
        return true;
      };

      const triggerAutoHandoff = reason => {
        if (!canAutoHandoff || turn.autoHandoff || turn.softHandoff || turn.parkedApproval || turn.quiet || turn.explicitText || turn.delegatedBackgroundTask) return false;
        if (softHandoffGraceMs > 0) {
          turn.softHandoff = { reason, elapsed_ms: Date.now() - turnStartedAt };
          core.journal(run.id, 'auto_handoff.soft_requested', {
            reason,
            elapsed_ms: turn.softHandoff.elapsed_ms,
            tool_steps: turn.completedToolSteps,
            grace_ms: softHandoffGraceMs,
          });
          if (typeof liveAgent.steer === 'function') {
            try {
              void liveAgent.steer(hostUserMessage(
                '[System] Foreground time budget reached. Call start_background_task now with a concise, self-contained brief (goal, key clues, deliverables, and attachment_ids if needed), then call finish_quietly without sending a handoff notice.',
                { kind: 'pa-soft-handoff' },
              ));
            } catch {}
          }
          hardHandoffTimer = setTimeout(() => {
            executeHardHandoff(reason);
          }, softHandoffGraceMs);
          hardHandoffTimer.unref?.();
          cleanups.push(() => { if (hardHandoffTimer) { clearTimeout(hardHandoffTimer); hardHandoffTimer = null; } });
          return true;
        }
        return executeHardHandoff(reason);
      };

      let autoHandoffTimer = null;
      if (autoHandoffMs > 0) {
        autoHandoffTimer = setTimeout(() => {
          triggerAutoHandoff('timeout');
        }, autoHandoffMs);
        cleanups.push(() => { if (autoHandoffTimer) { clearTimeout(autoHandoffTimer); autoHandoffTimer = null; } });
      }

      const onSession = agentCtx.on?.('session/event', (session, event) => {
        if (session !== liveAgent.session) return;
        if (event.type === 'assistant/message') {
          const text = extractText(event.data?.message?.content);
          if (text) turn.finalText = text;
          const reasoning = extractReasoning(event.data?.message?.content);
          if (reasoning) {
            turn.reasoningNotes.push(reasoning.slice(0, 800));
            if (turn.reasoningNotes.length > 4) turn.reasoningNotes.shift();
          }
          core.journal(run.id, 'model', { content: text, blocks: event.data?.message?.content?.length ?? 0 });
        }
        if (event.type === 'turn/end' && event.data?.reason?.kind === 'error' && !turn.parkedApproval && !turn.autoHandoff) {
          turn.failure = event.data.reason.error ?? new Error('dsh_turn_error');
        }
      });
      if (typeof onSession === 'function') cleanups.push(onSession);

      const onError = agentCtx.on?.('agent/error', event => {
        if ((!event?.agent || event.agent === liveAgent) && !turn.parkedApproval && !turn.autoHandoff) {
          turn.failure = event?.error ?? new Error('dsh_agent_error');
        }
      });
      if (typeof onError === 'function') cleanups.push(onError);

      const onPreExecute = agentCtx.on?.('tools/pre-execute', (exec, next) => {
        if (exec?.agent !== liveAgent) return next();
        if (turn.parkedApproval) return { kind: 'deny', reason: 'Run parked for user approval' };
        if (turn.autoHandoff) return { kind: 'deny', reason: 'Run handed off to background task' };
        if (turn.softHandoff && !['start_background_task', 'finish_quietly', 'send_message'].includes(exec.name)) {
          return {
            kind: 'deny',
            reason: 'Foreground time budget reached. Call start_background_task now with your own self-contained brief (goal, clues found so far, deliverables, and attachment_ids if needed), then call finish_quietly without sending a robotic handoff notice.',
          };
        }
        if (approvals && exec.callId !== turn.replayingCallId) {
          const decision = approvals.check(exec.name, exec.arguments ?? {});
          if (decision.kind === 'deny') return decision;
          if (decision.kind === 'approval') {
            const approval = approvals.request({
              run_id: run.id,
              tool: exec.name,
              args: exec.arguments ?? {},
              cwd: workspaceDir,
              summary: decision.risk.summary,
              snapshot: {
                callId: exec.callId,
                tool: exec.name,
                args: exec.arguments ?? {},
                cwd: workspaceDir,
                original_text: isChat ? run.payload.content : '',
              },
            });
            turn.parkedApproval = {
              approval,
              promptText: approvals.formatPrompt(decision.risk, { tool: exec.name, cwd: workspaceDir }),
            };
            core.journal(run.id, 'approval.parked', { approval_id: approval.id, tool: exec.name, summary: decision.risk.summary });
            try { liveAgent.cancel?.({ kind: 'hook', reason: 'Waiting for user approval' }); } catch {}
            return { kind: 'deny', reason: 'Suspended for approval' };
          }
        }
        return next();
      });
      if (typeof onPreExecute === 'function') cleanups.push(onPreExecute);

      const callArgs = new Map();
      const onToolStart = agentCtx.on?.('tools/execute', (exec, next) => {
        if (exec?.agent === liveAgent) {
          work.phase = 'running_tools';
          const callId = exec.callId ?? `${exec.name}-${randomUUID()}`;
          turn.activeCallIds.add(callId);
          setPhase('running_tools', { call_id: callId, force: true });
          const argsSummary = JSON.stringify(exec.arguments ?? {}).slice(0, 160);
          callArgs.set(exec.callId, argsSummary);
          work.active_tools.push({ id: callId, name: exec.name, args: argsSummary });
          core.journal(run.id, 'tool.start', { id: exec.callId, name: exec.name, args: exec.arguments });
        }
        return next();
      });
      if (typeof onToolStart === 'function') cleanups.push(onToolStart);

      const onToolEnd = agentCtx.on?.('tools/result', (exec, result) => {
        if (exec?.agent === liveAgent) {
          if (exec.callId) turn.activeCallIds.delete(exec.callId);
          work.active_tools = exec.callId
            ? work.active_tools.filter(item => item.id !== exec.callId)
            : work.active_tools.filter(item => item.name !== exec.name);
          work.recent_tools.push({ name: exec.name, ok: !result?.isError });
          work.step += 1;
          if (turn.activeCallIds.size === 0) {
            work.phase = 'generating';
            setPhase('generating', { call_id: exec.callId });
          } else {
            core.emitStateFact?.('run.phase_changed', {
              run_id: run.id,
              phase: 'running_tools',
              active_tool_count: turn.activeCallIds.size,
              ...(exec.callId ? { call_id: exec.callId } : {}),
            });
          }
          const outputText = extractText(result?.content);
          if (exec.name === 'start_background_task' && !result?.isError) {
            turn.delegatedBackgroundTask = true;
          }
          turn.completedToolSteps += 1;
          turn.handoffSteps.push({
            tool: exec.name,
            args: callArgs.get(exec.callId) ?? '',
            isError: Boolean(result?.isError),
            excerpt: outputText.slice(0, 1200),
          });
          if (turn.handoffSteps.length > 12) turn.handoffSteps.shift();
          if (exec.callId === turn.replayingCallId) {
            turn.replayResult = {
              isError: Boolean(result?.isError),
              output: outputText,
            };
          }
          try {
            core.recordWorkObservation?.(run.id, {
              callId: exec.callId,
              tool: exec.name,
              argsSummary: callArgs.get(exec.callId) ?? '',
              excerpt: outputText,
              isError: Boolean(result?.isError),
            });
          } catch {}
          callArgs.delete(exec.callId);
          core.journal(run.id, 'tool.end', { id: exec.callId, name: exec.name, isError: Boolean(result?.isError) });
          if (autoHandoffMaxSteps > 0 && turn.completedToolSteps >= autoHandoffMaxSteps) {
            triggerAutoHandoff('max_steps');
          }
        }
        return undefined;
      });
      if (typeof onToolEnd === 'function') cleanups.push(onToolEnd);

      const quickTimeoutMs = isChat ? resolveQuickResponseTimeoutMs(options.quickResponseTimeoutMs, process.env, core.quickResponseTimeoutMs?.()) : 0;
      const quick = quickTimeoutMs > 0 ? new QuickResponse(quickTimeoutMs, async quickSignal => {
        const quickModel = await resolveQuickModel();
        if (!quickModel) return undefined;
        const merged = AbortSignal.any([signal, quickSignal]);
        const startedAt = Date.now();
        const slice = workSnapshot();
        core.journal(run.id, 'holding.start', { timeout_ms: quickTimeoutMs, work: slice });
        const text = await composeQuickHoldingReply(quickModel, { recentHistory: completed, currentText: run.payload.content, workSlice: slice, botProfile: core.desktopProfile?.() }, merged);
        if (!text || merged.aborted) {
          core.journal(run.id, 'holding.skipped', { reason: merged.aborted ? 'aborted' : 'invalid_text', elapsed_ms: Date.now() - startedAt });
          return undefined;
        }
        if (!core.publishHolding(run.id, text)) {
          core.journal(run.id, 'holding.skipped', { reason: 'run_not_running', elapsed_ms: Date.now() - startedAt });
          return undefined;
        }
        turn.holdingPublished = true;
        core.journal(run.id, 'holding.published', { text, elapsed_ms: Date.now() - startedAt });
        return text;
      }) : null;

      const onAbort = () => {
        try { liveAgent.cancel?.({ kind: 'hook', reason: 'PA foreground run aborted' }); } catch {}
      };
      signal.addEventListener('abort', onAbort, { once: true });

      try {
        signal.throwIfAborted();
        // If this run was woken by an approved high-risk action, atomically consume and replay the exact parked tool call first.
        if (run.source === 'approvals' && run.payload?.type === 'approval.decided' && approvals) {
          const approvalId = run.payload.approval_id;
          let record = null;
          try { record = approvals.get(approvalId); } catch {}
          if (record?.task_id) {
            const tasks = getOptionalService(ctx, 'paTasks');
            const handoff = tasks?.resumeFromApproval?.(record, {
              decision: run.payload.decision,
              note: run.payload.note ?? '',
            });
            currentInput.background_task_approval_handoff = {
              task_id: record.task_id,
              approval_id: record.id,
              decision: run.payload.decision,
              note: run.payload.note ?? '',
              tool: record.tool,
              summary: record.summary,
              resumed: Boolean(handoff?.resumed),
              task_subject: handoff?.task?.subject ?? '',
              instruction: handoff?.resumed
                ? 'The background task has been resumed with the user\'s approval decision and will report back when finished. If you already acknowledged the user\'s approval in the previous turn, stay silent (`stay_silent`); otherwise send a brief one-line confirmation that the background task is continuing.'
                : 'The background task was no longer active when the approval arrived. Inform the user briefly if needed.',
            };
          } else if (record && run.payload.decision === 'approved' && record.status === 'approved' && record.snapshot?.tool) {
            approvals.consume(record.id, record.args_hash);
            const toolsService = getOptionalService(ctx, 'tools');
            if (toolsService?.resolve && toolsService?.execute) {
              const replayId = `approval-replay-${record.id}`;
              const call = { type: 'tool-call', id: replayId, name: record.tool, arguments: JSON.stringify(record.args) };
              const admitted = await toolsService.resolve({ agent: liveAgent, modelSelection: getSelection(), signal });
              turn.replayingCallId = replayId;
              try {
                const runReplay = () => toolsService.execute({ agent: liveAgent, toolSet: admitted, calls: [call], signal });
                if (typeof liveAgent.runMaintenance === 'function') await liveAgent.runMaintenance(runReplay);
                else await runReplay();
              } finally {
                turn.replayingCallId = null;
                admitted?.dispose?.();
              }
              currentInput.approval_execution_receipt = {
                approval_id: record.id,
                tool: record.tool,
                args: record.args,
                original_request: record.snapshot.original_text ?? '',
                isError: Boolean(turn.replayResult?.isError),
                output: turn.replayResult?.output ?? '',
                instruction: 'The approved action has already been executed above. Report the actual verified outcome concisely and continue any remaining steps of the original request without repeating this call.',
              };
            }
          } else if (record && run.payload.decision === 'denied') {
            currentInput.approval_decision = {
              approval_id: record.id,
              decision: 'denied',
              note: run.payload.note ?? '',
              tool: record.tool,
              summary: record.summary,
              original_request: record.snapshot?.original_text ?? '',
              instruction: 'The user denied or modified the pending action. Respect their decision and do not execute the rejected command.',
            };
          }
        }

        // If Bot model policy is Auto, dynamically select per-turn reasoningEffort before step preparation.
        const activePolicy = readModelPolicy();
        if (activePolicy?.mode === AUTO_EFFORT_ID && typeof liveAgent.model?.select === 'function') {
          const baseSel = liveAgent.model.current?.() ?? getSelection();
          const targetProvider = activePolicy.provider || baseSel?.provider;
          const targetModel = activePolicy.model || baseSel?.model;
          if (targetProvider && targetModel) {
            const efforts = await resolveModelEfforts(targetProvider, targetModel);
            const routed = resolveForegroundAutoEffort({ run, batched, attachmentIds, efforts });
            if (routed.effort) {
              try {
                await liveAgent.model.select({
                  provider: targetProvider,
                  model: targetModel,
                  reasoningEffort: routed.effort,
                });
                core.journal(run.id, 'model.auto_effort', {
                  provider: targetProvider,
                  model: targetModel,
                  tier: routed.tier,
                  effort: routed.effort,
                  reason: routed.reason,
                });
              } catch {}
            }
          }
        }

        const promptText = formatRunPrompt(completed, currentInput);
        const attachmentBlocks = await buildDshAttachmentBlocks(ctx, core, attachmentIds);
        core.journal(run.id, 'start', { session_id: core.sessionId, runner: 'dsh-base', cwd: workspaceDir, input: currentInput, attachment_blocks: attachmentBlocks.length });

        replaceSessionSurface(liveAgent);
        setPhase('generating');
        const userContent = attachmentBlocks.length
          ? [{ type: 'text', text: promptText }, ...attachmentBlocks]
          : promptText;
        await liveAgent.followup(hostUserMessage(userContent, { kind: 'pa-foreground' }));
        if (typeof liveAgent.whenIdle === 'function') await liveAgent.whenIdle();
        else if (typeof liveAgent.waitForIdle === 'function') await liveAgent.waitForIdle();
        else throw new Error('unsupported_agent_idle_contract');
        signal.throwIfAborted();
        if (turn.parkedApproval) {
          core.publish(run.id, turn.parkedApproval.promptText);
          return;
        }
        if (turn.autoHandoff && tasksService) {
          quick?.close();
          const spec = buildAutoHandoffTask({
            batched,
            handoffSteps: turn.handoffSteps,
            reasoningNotes: turn.reasoningNotes,
            draftText: turn.finalText,
            elapsedMs: turn.autoHandoff.elapsed_ms,
            reason: turn.autoHandoff.reason,
          });
          const createdTask = tasksService.start({
            subject: spec.subject,
            instruction: spec.instruction,
            engine: 'dsh',
          });
          core.journal(run.id, 'auto_handoff.started', {
            task_id: createdTask.id,
            engine: createdTask.engine || 'dsh',
            reason: turn.autoHandoff.reason,
            elapsed_ms: turn.autoHandoff.elapsed_ms,
            tool_steps: turn.completedToolSteps,
          });
          core.completeQuietly(run.id, 'auto_handoff_to_background_task');
          return;
        }
        if (turn.failure) {
          if (turn.failure instanceof Error) throw turn.failure;
          const err = new Error(String(turn.failure?.message ?? turn.failure));
          if (typeof turn.failure?.code === 'string') err.code = turn.failure.code;
          throw err;
        }
        if (turn.quiet) {
          core.journal(run.id, 'quiet', turn.quiet);
          core.completeQuietly(run.id, turn.quiet.reason);
          return;
        }
        const replyText = (turn.explicitText ?? turn.finalText ?? '').trim();
        if (!replyText) throw new Error('terminal_action_required');
        core.publish(run.id, replyText, { attachments: [...turn.presented.values()] });
      } finally {
        quick?.close();
        turn.activeCallIds.clear();
        signal.removeEventListener('abort', onAbort);
        for (const off of cleanups) { try { off(); } catch {} }
        if (activeTurn === turn) activeTurn = null;
      }
    },
    async close() {
      try { offPhaseProvider?.(); } catch {}
      const current = handle;
      handle = null;
      agent = null;
      await current?.dispose?.();
    },
  };
}
