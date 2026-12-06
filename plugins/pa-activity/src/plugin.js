import { attachActivity, ActivityService, normalizeActivityItem, sanitizeText, ACTIVITY_BUCKETS, ACTIVITY_CATEGORIES, ACTIVITY_STATUSES } from './service.js';
export { attachActivity, ActivityService, normalizeActivityItem, sanitizeText, ACTIVITY_BUCKETS, ACTIVITY_CATEGORIES, ACTIVITY_STATUSES };
export const name = 'pa-activity';
export const inject = ['paCore', 'paGateway'];

export function apply(ctx) {
  const gateway = typeof ctx.get === 'function' ? ctx.get('paGateway') : ctx.paGateway;
  const { service, dispose } = attachActivity(ctx.paCore, gateway);
  ctx.provide('paActivity', service);
  ctx.effect(() => dispose);
}
