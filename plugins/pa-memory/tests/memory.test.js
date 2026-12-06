import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Core } from '@personal-agent/core';
import { attachMemory } from '../src/store.js';

test('pa-memory separates account global memory and bot memory, registers tools and context', () => {
  const home = mkdtempSync(join(tmpdir(), 'pa-mem-'));
  const core = new Core({ home });
  const { store, dispose } = attachMemory(core);
  try {
    assert.ok(core.tools.has('memory_read'));
    assert.ok(core.tools.has('memory_update'));
    core.tools.get('memory_update').execute({ scope: 'account', key: 'style', value: '喜欢简洁回复', summary: '回复风格偏好' });
    core.tools.get('memory_update').execute({ scope: 'bot', key: 'project', value: '正在做 Personal Agent Stage 3' });

    const all = core.tools.get('memory_read').execute({ scope: 'all' });
    assert.equal(all.account.style.value, '喜欢简洁回复');
    assert.equal(all.bot.project.value, '正在做 Personal Agent Stage 3');

    const ctxText = core.contexts.get('memory')();
    assert.ok(ctxText.includes('回复风格偏好'));
    assert.ok(ctxText.includes('Personal Agent Stage 3'));

    store.update({ scope: 'bot', action: 'delete', key: 'project' });
    assert.equal(store.read({ scope: 'bot', key: 'project' }).bot, null);
    assert.equal(store.read({ scope: 'account', key: 'style' }).account.value, '喜欢简洁回复');
  } finally {
    dispose();
    assert.equal(core.tools.has('memory_read'), false);
    core.close();
    rmSync(home, { recursive: true, force: true });
  }
});
