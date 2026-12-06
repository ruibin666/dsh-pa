import { Core, CoreError } from './core.js';
export { Core, CoreError, atomicJson } from './core.js';
export const name = 'pa-core';
export function validateConfig(config = {}) {
  if (config !== undefined && (typeof config !== 'object' || config === null || Array.isArray(config))) {
    throw new TypeError('[pa-core] config must be an object');
  }
  for (const key of ['home', 'accountId', 'botId']) {
    if (config[key] !== undefined && (typeof config[key] !== 'string' || !config[key].trim())) {
      throw new TypeError(`[pa-core] config.${key} must be a non-empty string`);
    }
  }
  return config;
}
export function apply(ctx, config = {}) {
  validateConfig(config);
  const core = new Core({
    home: config.home ?? process.env.DS_DOT_HOME,
    accountId: config.accountId ?? process.env.PA_ACCOUNT_ID ?? 'default',
    botId: config.botId ?? process.env.PA_BOT_ID ?? 'main',
  });
  core.registerContext('desktop-profile', () => {
    const profile = core.desktopProfile();
    const lines = [];
    if (profile.botName?.trim()) lines.push(`Assistant name: ${profile.botName.trim()}`);
    if (profile.botDescription?.trim()) lines.push(`Role description: ${profile.botDescription.trim()}`);
    if (profile.customInstructions?.trim()) lines.push(`Custom instructions:\n${profile.customInstructions.trim()}`);
    return lines.length ? `## Bot Profile & Custom Instructions\n${lines.join('\n')}` : '';
  });
  core.registerContext('work-continuity', ({ run } = {}) => {
    const recent = core.recentWorkObservations({ excludeRunId: run?.id ?? null, limitRuns: 3, limitSteps: 8, maxAgeMinutes: 30 });
    if (!recent.length) return '';
    const lines = ['## Recent Work & Tool Receipts (from prior turns)'];
    for (const item of recent) {
      const statusTag = item.status === 'completed' ? '' : ` [${item.status}]`;
      lines.push(`- Turn "${item.request}"${statusTag}:`);
      for (const s of item.steps) {
        const argBit = s.args_summary ? ` ${s.args_summary.slice(0, 80)}` : '';
        const stateBit = s.is_error ? 'error' : 'ok';
        const excerptBit = s.excerpt ? `: ${s.excerpt.slice(0, 180)}` : '';
        lines.push(`  - ${s.tool}${argBit} (${stateBit})${excerptBit}`);
      }
    }
    return lines.join('\n');
  });
  core.registerTool({
    name: 'get_self_profile',
    description: 'Read your current assistant name, role description, and custom instructions.',
    parameters: { type: 'object', properties: {}, additionalProperties: false },
    execute: () => {
      const p = core.desktopProfile();
      return { name: p.botName, description: p.botDescription, custom_instructions: p.customInstructions };
    },
  });
  core.registerTool({
    name: 'update_self_profile',
    description: 'Update your own assistant name or short role description when the user requests a change or invites you to choose your identity. Omit fields you want to keep unchanged.',
    parameters: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'New assistant name (1-64 characters).' },
        description: { type: 'string', description: 'New short introduction (0-500 characters). Empty string clears it.' },
      },
      additionalProperties: false,
    },
    execute: args => {
      if (args?.name === undefined && args?.description === undefined) {
        throw new CoreError('invalid_profile');
      }
      const patch = {};
      if (args.name !== undefined) {
        if (typeof args.name !== 'string' || !args.name.trim() || args.name.trim().length > 64) {
          throw new CoreError('invalid_profile');
        }
        patch.botName = args.name.trim();
      }
      if (args.description !== undefined) {
        if (typeof args.description !== 'string' || args.description.length > 500) {
          throw new CoreError('invalid_profile');
        }
        patch.botDescription = args.description;
      }
      const updated = core.updateDesktopProfile(patch);
      return { name: updated.botName, description: updated.botDescription };
    },
  });
  core.registerTool({
    name: 'conversation_search',
    description: 'Search full conversation history beyond the recent 8K context window (and optionally memory/schedules/tracking via unified search). Use this whenever the user asks about earlier discussions, past decisions, or older details.',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Keywords to search for (space-separated tokens must all match).' },
        role: { type: 'string', enum: ['user', 'assistant'], description: 'Optional filter by speaker role.' },
        limit: { type: 'integer', description: 'Max matching messages to return (1-30, default 10).' },
        context: { type: 'integer', description: 'Number of surrounding messages before/after each match (0-3, default 1).' },
        unified: { type: 'boolean', description: 'When true, search across messages, memory, schedules, and tracked items together.' },
      },
      required: ['query'],
      additionalProperties: false,
    },
    execute: args => args.unified ? core.unifiedSearch({ query: args.query, limit: args.limit }) : core.searchMessages(args),
  });
  ctx.provide('paCore', core);
  ctx.effect(() => () => core.close());
}
