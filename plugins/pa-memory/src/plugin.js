import { attachMemory, MemoryStore } from './store.js';
export { attachMemory, MemoryStore };
export const name = 'pa-memory';
export const inject = ['paCore', 'paGateway'];
export function apply(ctx) {
  const gateway = typeof ctx.get === 'function' ? ctx.get('paGateway') : ctx.paGateway;
  const { store, dispose } = attachMemory(ctx.paCore, gateway);
  ctx.provide('paMemory', store);
  ctx.effect(() => dispose);
}
