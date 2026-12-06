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
  const gateway = typeof ctx.get === 'function' ? ctx.get('paGateway') : ctx.paGateway;
  const { store, dispose } = attachProactive(ctx.paCore, gateway, config);
  ctx.provide('paProactive', store);
  ctx.effect(() => dispose);
}
