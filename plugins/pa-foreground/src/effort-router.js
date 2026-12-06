export const AUTO_EFFORT_ID = 'auto';

export const AUTO_EFFORT_OPTION = Object.freeze({
  id: AUTO_EFFORT_ID,
  name: 'Auto',
  description: 'Automatically choose Off / Low / High reasoning per message.',
});

const LIGHT_ACK_RE = /^(?:早安|晚安|午安|你好|您好|哈喽|嗨|在吗|在不在|好的|好哒|好呀|好滴|行|可以|没问题|收到|明白|知道了|了解|谢谢|感谢|多谢|辛苦了|辛苦|太棒了|不错|厉害|牛|赞|哈哈+|呵呵|嗯+|哦+|好|ok|okay|yes|yep|no|nope|thx|thanks|hi|hello|hey|good morning|good night|[\p{Emoji_Presentation}\p{Extended_Pictographic}\s!！。.~～?？,，、]+)$/iu;

const COMPLEX_INTENT_RE = /(?:调研|深度|深入|全面|系统性|分析|对比|评测|架构|方案|设计|排查|定位|重构|优化|实现|开发|写一篇|写个|报告|总结一下|复盘|拆解|原理|为什么|怎么实现|代码|脚本|函数|接口|数据库|日志|报错|堆栈|bug|error|exception|stack|review|debug|refactor|benchmark|compare)/i;

const ACTION_OR_QUERY_RE = /(?:查|搜|看看|帮我|帮|找|打开|下载|上传|提醒|定时|闹钟|记住|忘掉|记忆|后台|任务|微信|文件|目录|列表|状态|怎么|什么|多少|几个|哪里|哪儿|谁|是否|能否|能不能|可不可以|吗|？|\?)/i;

const CODE_OR_PATH_RE = /(?:```|\/[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+|\b(?:const|let|function|import|export|class|SELECT|INSERT|UPDATE|DELETE|Error:|TypeError|SyntaxError)\b)/;

function normalizeEffortIds(efforts) {
  if (!Array.isArray(efforts)) return [];
  return efforts
    .map(e => (typeof e === 'string' ? e : e?.id))
    .filter(id => typeof id === 'string' && id && id !== AUTO_EFFORT_ID);
}

export function resolveEffortFromTier(efforts, tier = 'low') {
  const ids = normalizeEffortIds(efforts);
  if (!ids.length) return undefined;
  const pick = candidates => candidates.find(c => ids.includes(c));
  if (tier === 'off') {
    return pick(['off', 'none', 'minimal', 'low']) ?? ids[0];
  }
  if (tier === 'low') {
    return pick(['low', 'minimal', 'medium', 'off']) ?? ids[0];
  }
  if (tier === 'medium') {
    // Prefer explicit medium; on 4-tier [off, low, high, max] models fall back to low
    // so routine background tasks stay cost-efficient instead of defaulting to high.
    return pick(['medium', 'low', 'high']) ?? ids[0];
  }
  if (tier === 'high') {
    return pick(['high', 'medium', 'max']) ?? ids[ids.length - 1];
  }
  return pick([tier]) ?? ids[0];
}

export function resolveForegroundAutoEffort({ run, batched = [], attachmentIds = [], efforts = [] } = {}) {
  const isChat = !run?.source || run.source === 'chat';
  if (!isChat) {
    return {
      tier: 'low',
      effort: resolveEffortFromTier(efforts, 'low'),
      reason: `system_${run.source}`,
    };
  }

  const events = Array.isArray(batched) && batched.length ? batched : (run ? [run] : []);
  const texts = events
    .map(ev => (typeof ev?.payload?.content === 'string' ? ev.payload.content.trim() : ''))
    .filter(Boolean);
  const text = texts.join('\n').trim();
  const quoteLen = events.reduce((max, ev) => {
    const q = typeof ev?.payload?.quote?.text === 'string' ? ev.payload.quote.text.trim().length : 0;
    return Math.max(max, q);
  }, 0);
  const hasAttachments = Array.isArray(attachmentIds) && attachmentIds.length > 0;

  // High reasoning: attachments, long prompts, code/errors, explicit deep work, or substantive quote follow-up.
  if (hasAttachments) {
    return { tier: 'high', effort: resolveEffortFromTier(efforts, 'high'), reason: 'has_attachments' };
  }
  if (text.length >= 120) {
    return { tier: 'high', effort: resolveEffortFromTier(efforts, 'high'), reason: 'long_prompt' };
  }
  if (CODE_OR_PATH_RE.test(text)) {
    return { tier: 'high', effort: resolveEffortFromTier(efforts, 'high'), reason: 'code_or_error' };
  }
  if (COMPLEX_INTENT_RE.test(text)) {
    return { tier: 'high', effort: resolveEffortFromTier(efforts, 'high'), reason: 'complex_intent' };
  }
  if (quoteLen >= 160 && text.length >= 16) {
    return { tier: 'high', effort: resolveEffortFromTier(efforts, 'high'), reason: 'deep_quote_followup' };
  }

  // Off (no-thinking): high-frequency light chat, greetings, acks, emojis, short casual messages.
  if (quoteLen < 80 && text.length <= 28) {
    if (!text || LIGHT_ACK_RE.test(text) || !ACTION_OR_QUERY_RE.test(text)) {
      return { tier: 'off', effort: resolveEffortFromTier(efforts, 'off'), reason: 'light_chat_off' };
    }
  }

  // Default routine tier: low reasoning.
  return { tier: 'low', effort: resolveEffortFromTier(efforts, 'low'), reason: 'routine_low' };
}

export function resolveBackgroundTaskEffort(efforts = [], env = process.env) {
  const override = typeof env?.PA_TASK_REASONING_EFFORT === 'string' ? env.PA_TASK_REASONING_EFFORT.trim().toLowerCase() : '';
  if (override) {
    return resolveEffortFromTier(efforts, override);
  }
  return resolveEffortFromTier(efforts, 'medium');
}
