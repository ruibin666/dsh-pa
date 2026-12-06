import { attachTimers, TimerStore } from './store.js';
export { attachTimers, TimerStore };
export const name = 'pa-timers';
export const inject = ['paCore', 'paGateway'];
export function apply(ctx, config = {}) {
  const gateway = typeof ctx.get === 'function' ? ctx.get('paGateway') : ctx.paGateway;
  const { store, dispose } = attachTimers(ctx.paCore, gateway, config);
  ctx.provide('paTimers', store);
  ctx.effect(() => dispose);
}
