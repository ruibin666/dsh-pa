export const DEFAULT_QUICK_RESPONSE_TIMEOUT_MS = 8000;
export const DEFAULT_QUICK_RESPONSE_MAX_TOKENS = 160;
const QUICK_HISTORY_MAX_BYTES = 2000;
const QUICK_HISTORY_MAX_TURNS = 3;
const QUICK_MESSAGE_EXCERPT = 240;

export const DEFAULT_QUICK_RESPONSE_PROMPT =
  'You are giving a brief, natural opening while the main assistant works on the current request. Reply with ONE plain-text sentence in the user\'s language.\n' +
  'Show understanding through a concrete next action plus the most useful focus, using only specifics present in the current request or recent dialogue; never invent findings, access, or capabilities, and never start writing the full answer.\n' +
  'Describe intended or in-progress work in plain language—never mention internal tool names, shell commands, IDs, or system fields. Avoid generic customer-service phrases ("right now", "just a moment"), markdown, lists, and emoji. Usually 25-65 Chinese characters or 12-25 English words; single line, at most 160 characters.';

export function resolveQuickResponseTimeoutMs(explicit, env = process.env, profileValue) {
  const parse = value => {
    if (value === undefined || value === null || value === '') return undefined;
    const n = Number(value);
    return Number.isFinite(n) && n >= 0 ? Math.floor(n) : undefined;
  };
  return parse(explicit) ?? parse(env?.PA_QUICK_RESPONSE_TIMEOUT_MS) ?? parse(profileValue) ?? DEFAULT_QUICK_RESPONSE_TIMEOUT_MS;
}

/** Keep at most the newest 3 answered turns within 2000 bytes, flattened as reference text so the quick model never continues a long assistant draft. */
export function quickChatHistory(history, maxBytes = QUICK_HISTORY_MAX_BYTES, maxTurns = QUICK_HISTORY_MAX_TURNS) {
  const turns = [];
  for (const m of history) {
    if (m.role === 'assistant' && m.kind === 'holding') continue;
    if (m.role === 'user') turns.push([]);
    turns.at(-1)?.push(m);
  }
  if (turns.at(-1)?.every(m => m.role === 'user')) turns.pop();
  const excerpt = text => {
    const clean = String(text ?? '').replace(/\s+/g, ' ').trim();
    return clean.length > QUICK_MESSAGE_EXCERPT ? clean.slice(0, QUICK_MESSAGE_EXCERPT) + '…' : clean;
  };
  const recent = turns.slice(-maxTurns);
  const kept = []; let used = 0;
  for (const turn of recent.reverse()) {
    const formatted = turn.map(m => ({ role: 'user', content: `${m.role}: ${excerpt(m.content)}` }));
    const cost = formatted.reduce((n, m) => n + Buffer.byteLength(m.content) + 4, 0);
    if (used + cost > maxBytes) break;
    kept.unshift(...formatted); used += cost;
  }
  return kept;
}

export function formatQuickProfileInstruction(botProfile) {
  if (!botProfile || typeof botProfile !== 'object') return '';
  const parts = [];
  const name = typeof botProfile.botName === 'string' ? botProfile.botName.trim() : '';
  const desc = typeof botProfile.botDescription === 'string' ? botProfile.botDescription.trim() : '';
  const inst = typeof botProfile.customInstructions === 'string' ? botProfile.customInstructions.trim() : '';
  if (name) parts.push(`Assistant name: ${name}`);
  if (desc) parts.push(`Role description: ${desc}`);
  if (inst) parts.push(`Custom instructions:\n${inst}`);
  if (!parts.length) return '';
  parts.push('Apply this identity and tone to the brief opening only; never turn it into a full answer.');
  return parts.join('\n');
}

export async function composeQuickHoldingReply(model, { recentHistory = [], currentText, workSlice, botProfile, systemPrompt = DEFAULT_QUICK_RESPONSE_PROMPT, maxTokens = DEFAULT_QUICK_RESPONSE_MAX_TOKENS }, signal) {
  const profileBlock = formatQuickProfileInstruction(botProfile);
  const fullSystem = profileBlock ? `${systemPrompt}\n\n${profileBlock}` : systemPrompt;
  const messages = [
    { role: 'system', content: fullSystem },
    ...quickChatHistory(recentHistory),
    { role: 'user', content: JSON.stringify({ current_request: currentText, ...(workSlice ? { foreground_work: workSlice } : {}) }) },
  ];
  const reply = await model.complete(messages, [], signal, { maxTokens, thinking: false });
  const text = typeof reply?.content === 'string' ? reply.content.trim() : '';
  if (!text || text.includes('\n') || [...text].length > 160) return undefined;
  return text;
}

export class QuickResponse {
  constructor(timeoutMs, compose) {
    this.compose = compose;
    this.started = false;
    this.sentText = undefined;
    this.controller = new AbortController();
    this.timer = timeoutMs > 0 ? setTimeout(() => this.trigger(), timeoutMs) : undefined;
    this.timer?.unref?.();
  }
  get sent() { return this.sentText; }
  trigger() {
    if (this.started || this.controller.signal.aborted) return;
    this.started = true;
    void this.compose(this.controller.signal)
      .then(text => { if (text && !this.controller.signal.aborted) this.sentText = text; })
      .catch(error => {
        if (!this.controller.signal.aborted) {
          console.error(JSON.stringify({ event: 'quick_response.failed', code: error?.code ?? error?.message ?? 'quick_response_failed' }));
        }
      });
  }
  close() {
    if (this.timer) clearTimeout(this.timer);
    this.controller.abort();
  }
}
