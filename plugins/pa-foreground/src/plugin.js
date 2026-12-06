import { Foreground } from './foreground.js';
import { createDshForegroundRunner } from './dsh-runner.js';
import { modelFromEnvironment } from './model.js';
export { Foreground, publicHistory } from './foreground.js';
export { createDshForegroundRunner } from './dsh-runner.js';
export { DEFAULT_QUICK_RESPONSE_TIMEOUT_MS, QuickResponse, resolveQuickResponseTimeoutMs, quickChatHistory } from './quick-response.js';
export { AUTO_EFFORT_ID, AUTO_EFFORT_OPTION, resolveEffortFromTier, resolveForegroundAutoEffort, resolveBackgroundTaskEffort } from './effort-router.js';
export { modelFromEnvironment } from './model.js';
export const name = 'pa-foreground';
export const inject = ['paCore', 'agents'];
export async function apply(ctx, config = {}) {
  if (config !== undefined && (typeof config !== 'object' || config === null || Array.isArray(config))) {
    throw new TypeError('[pa-foreground] config must be an object');
  }
  for (const key of ['timeoutMs', 'maxSteps', 'autoHandoffMs', 'autoHandoffMaxSteps', 'quickResponseTimeoutMs']) {
    if (config[key] !== undefined && (typeof config[key] !== 'number' || !Number.isFinite(config[key]) || config[key] < 0)) {
      throw new TypeError(`[pa-foreground] config.${key} must be a non-negative finite number`);
    }
  }
  const hasNativeAgents = Boolean(typeof ctx.get === 'function' ? ctx.get('agents') : ctx.agents);
  const runner = hasNativeAgents
    ? createDshForegroundRunner(ctx, ctx.paCore, config)
    : await modelFromEnvironment();
  const foreground = new Foreground(ctx.paCore, runner, config);
  ctx.provide('paForeground', foreground);
  if (hasNativeAgents) ctx.inject(['paGateway'], scope => {
    scope.effect(() => scope.paGateway.registerRoute({ method: 'GET', path: '/api/v1/model', handler: () => runner.modelCatalog() }));
    scope.effect(() => scope.paGateway.registerRoute({ method: 'POST', path: '/api/v1/model', handler: ({ body }) => runner.selectModel(body) }));
  });
  foreground.start();
  ctx.effect(() => () => foreground.stop());
}
