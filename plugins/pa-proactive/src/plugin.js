import {
  attachProactive,
  ProactiveStore,
  DEFAULT_ACCOUNT_PROACTIVE,
  isInQuietHours,
  evaluateProactiveGate,
  matchDispatchRules,
  resolveBufferedWindow,
} from './store.js';
export {
  attachProactive,
  ProactiveStore,
  DEFAULT_ACCOUNT_PROACTIVE,
  isInQuietHours,
  evaluateProactiveGate,
  matchDispatchRules,
  resolveBufferedWindow,
};
export const name = 'pa-proactive';
export const inject = ['paCore', 'paGateway'];
export function apply(ctx, config = {}) {
  if (config !== undefined && (typeof config !== 'object' || config === null || Array.isArray(config))) {
    throw new TypeError('[pa-proactive] config must be an object');
  }
  if (config.intervalMs !== undefined && (typeof config.intervalMs !== 'number' || !Number.isFinite(config.intervalMs) || config.intervalMs < 0)) {
    throw new TypeError('[pa-proactive] config.intervalMs must be a non-negative finite number');
  }
  const gateway = typeof ctx.get === 'function' ? ctx.get('paGateway') : ctx.paGateway;
  const { store, dispose } = attachProactive(ctx.paCore, gateway, config);
  ctx.provide('paProactive', store);
  ctx.effect(() => dispose);
}
