import { attachApprovals, ApprovalStore, hashArgs, detectHighRiskToolCall, formatApprovalPrompt, ACCOUNT_PERMISSION_MODES } from './store.js';
export { attachApprovals, ApprovalStore, hashArgs, detectHighRiskToolCall, formatApprovalPrompt, ACCOUNT_PERMISSION_MODES };
export const name = 'pa-approvals';
export const inject = ['paCore', 'paGateway'];
export function apply(ctx) {
  const gateway = typeof ctx.get === 'function' ? ctx.get('paGateway') : ctx.paGateway;
  const { store, dispose } = attachApprovals(ctx.paCore, gateway);
  ctx.provide('paApprovals', store);
  ctx.effect(() => dispose);
}
