import { attachTasks, TaskManager } from './store.js';
export { attachTasks, TaskManager };
export const name = 'pa-tasks';
export const inject = ['paCore', 'paGateway'];
export function apply(ctx, config = {}) {
  const gateway = typeof ctx.get === 'function' ? ctx.get('paGateway') : ctx.paGateway;
  const { manager, dispose } = attachTasks(ctx.paCore, gateway, { ...config, ctx });
  ctx.provide('paTasks', manager);
  ctx.effect(() => dispose);
}
