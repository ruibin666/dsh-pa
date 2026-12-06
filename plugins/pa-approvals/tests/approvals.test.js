import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Core } from '@personal-agent/core';
import { attachApprovals, detectHighRiskToolCall, formatApprovalPrompt, hashArgs } from '../src/store.js';

test('pa-approvals persists snapshot, wakes Inbox on decision, and prevents replay or arg tampering', () => {
  const home = mkdtempSync(join(tmpdir(), 'pa-approvals-'));
  const core = new Core({ home });
  const { store, dispose } = attachApprovals(core);
  try {
    const args = { command: 'rm -rf tmp-build' };
    const ticket = store.request({ run_id: 'r1', tool: 'bash', args, cwd: '/ws', summary: 'Delete tmp-build directory' });
    assert.equal(ticket.status, 'pending');
    assert.ok(core.contexts.get('approvals')().includes('Delete tmp-build'));

    const approved = store.decide(ticket.id, { decision: 'approved', note: 'OK to clean' });
    assert.equal(approved.status, 'approved');
    const claimed = core.claim();
    assert.equal(claimed.source, 'approvals');
    assert.equal(claimed.payload.approval_id, ticket.id);
    assert.equal(claimed.payload.decision, 'approved');

    assert.throws(() => store.consume(ticket.id, hashArgs({ command: 'rm -rf /' })), /approval_snapshot_mismatch/);
    const consumed = store.consume(ticket.id, hashArgs(args));
    assert.equal(consumed.status, 'consumed');
    assert.throws(() => store.consume(ticket.id, hashArgs(args)), /approval_not_approved/);
  } finally {
    dispose();
    core.close();
    rmSync(home, { recursive: true, force: true });
  }
});

test('pa-approvals detects high-risk commands, respects permission modes, redacts secrets, and resolves via request_user_input', () => {
  const home = mkdtempSync(join(tmpdir(), 'pa-approvals-policy-'));
  const core = new Core({ home });
  const { store, dispose } = attachApprovals(core);
  try {
    assert.equal(detectHighRiskToolCall('bash', { command: 'ls -la' }), null);
    const risk = detectHighRiskToolCall('bash', { command: 'API_KEY=secret123 rm -rf /tmp/foo' });
    assert.ok(risk);
    const prompt = formatApprovalPrompt(risk.summary, risk.detail, { tool: 'bash', cwd: '/Users/alice/.ds-dot/accounts/default/workspaces/default-workspace' });
    assert.ok(prompt.includes('[已隐藏]'));
    assert.ok(!prompt.includes('secret123'));
    assert.ok(prompt.includes('/workspaces/default-workspace'));
    assert.ok(!prompt.includes('/Users/alice'));

    assert.equal(store.permissionMode(), 'workspace-write');
    assert.equal(store.check('bash', { command: 'rm -rf temp' }).kind, 'approval');
    store.setPermissionMode('read-only');
    assert.equal(store.check('bash', { command: 'rm -rf temp' }).kind, 'deny');
    store.setPermissionMode('danger-full-access');
    assert.equal(store.check('bash', { command: 'rm -rf temp' }).kind, 'allow');

    store.setPermissionMode('workspace-write');
    const ticket = store.request({ run_id: 'r2', tool: 'bash', args: { command: 'rm -rf temp' }, cwd: '/workspaces/default-workspace', summary: risk.summary });
    const tool = core.tools.get('request_user_input');
    assert.ok(tool);
    const resolved = tool.execute({ operation: 'resolve', request_id: ticket.id, decision: 'approved', note: '用户确认' });
    assert.equal(resolved.ok, true);
    assert.equal(resolved.decision, 'approved');
    assert.equal(store.get(ticket.id).status, 'approved');
  } finally {
    dispose();
    core.close();
    rmSync(home, { recursive: true, force: true });
  }
});

test('pa-approvals compensates missed decision notifications via flushPendingDecisions', () => {
  const home = mkdtempSync(join(tmpdir(), 'pa-approvals-comp-'));
  const core = new Core({ home });
  const { store, dispose } = attachApprovals(core);
  try {
    const ticket = store.request({ run_id: 'r3', tool: 'bash', args: { command: 'rm -rf cache' }, cwd: '/ws', summary: 'Clean cache' });
    const decided = store.decide(ticket.id, { decision: 'approved', note: 'go' });
    assert.ok(decided.notified_at);

    // Consume first event
    const first = core.claim();
    assert.equal(first.payload.approval_id, ticket.id);
    core.completeQuietly(first.id);

    // Simulate crash between DB update and event delivery by clearing notified_at on a second ticket
    const ticket2 = store.request({ run_id: 'r4', tool: 'bash', args: { command: 'rm -rf dist' }, cwd: '/ws', summary: 'Clean dist' });
    store.decide(ticket2.id, { decision: 'denied', note: 'no', wake: false });
    store.db.prepare('UPDATE approvals SET notified_at=NULL WHERE id=?').run(ticket2.id);

    assert.equal(store.flushPendingDecisions(), 1);
    assert.ok(store.get(ticket2.id).notified_at);
    const recovered = core.claim();
    assert.equal(recovered.source, 'approvals');
    assert.equal(recovered.payload.approval_id, ticket2.id);
    assert.equal(recovered.payload.decision, 'denied');
    core.completeQuietly(recovered.id);

    // Second flush is a no-op
    assert.equal(store.flushPendingDecisions(), 0);
  } finally {
    dispose();
    core.close();
    rmSync(home, { recursive: true, force: true });
  }
});
