import { attachState, BotStateService, deriveBotState } from './aggregator.js';
export { attachState, BotStateService, deriveBotState };
export const name = 'pa-state';
export const inject = ['paCore', 'paGateway'];

export function apply(ctx, config = {}) {
  const gateway = typeof ctx.get === 'function' ? ctx.get('paGateway') : ctx.paGateway;
  const { service, dispose } = attachState(ctx.paCore, gateway, { ...config, ctx });
  ctx.provide('paState', service);
  ctx.effect(() => dispose);
}
