import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Core } from '@personal-agent/core';
import { startGateway } from '@personal-agent/gateway';
import { attachIm } from '../src/plugin.js';

async function waitFor(predicate, timeoutMs = 2000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (predicate()) return;
    await new Promise(r => setTimeout(r, 20));
  }
  throw new Error('waitFor_timeout');
}

test('pa-im handles WeChat receive, quote resolution, media attachments, Outbox reply, and proactive forwarding', async () => {
  const home = mkdtempSync(join(tmpdir(), 'pa-im-runtime-'));
  const core = new Core({ home });
  const pngBytes = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');

  const incomingQueue = [];
  const sentTexts = [];
  const sentFiles = [];
  let serverMsgSeq = 9000;

  const fakeClient = {
    async notifyStart() {},
    async notifyStop() {},
    async getUpdates(cursor) {
      if (incomingQueue.length) {
        const batch = incomingQueue.splice(0, incomingQueue.length);
        return { cursor: `cur-${Number(cursor.replace('cur-', '') || 0) + 1}`, messages: batch };
      }
      return { cursor, messages: [] };
    },
    async downloadItem(item) {
      if (item.type === 2) return { name: 'photo.png', type: 'image/png', data: pngBytes };
      return null;
    },
    async sendText(peer, contextToken, text, clientId) {
      serverMsgSeq += 1;
      const messageId = String(serverMsgSeq);
      sentTexts.push({ peer, contextToken, text, clientId, messageId });
      return { clientId, messageId };
    },
    async sendFile(peer, contextToken, file, clientId) {
      serverMsgSeq += 1;
      const messageId = String(serverMsgSeq);
      sentFiles.push({ peer, contextToken, name: file.name, type: file.type, size: file.data.length, clientId, messageId });
      return { clientId, messageId };
    },
  };

  const im = attachIm(core, null, {
    intervalMs: 40,
    receivePauseMs: 25,
    pumpIntervalMs: 25,
    client: () => fakeClient,
  });

  try {
    const conn = im.store.bind('weixin', {
      token: 'bot-tok-1',
      botId: 'wx-bot-1',
      ownerId: 'wx-owner-1',
      baseUrl: 'https://ilinkai.weixin.qq.com',
    });
    assert.equal(conn.forwardProactive, true);

    // 1. User sends a pure image message + a text message on WeChat
    incomingQueue.push({
      message_id: '1001',
      from_user_id: 'wx-owner-1',
      message_type: 1,
      context_token: 'ctx-token-1',
      item_list: [{ type: 2, image_item: { media: { encrypt_query_param: 'img1' } } }],
    });
    await waitFor(() => core.history().length === 1);
    const run1 = core.claim();
    assert.equal(run1.source, 'chat');
    assert.equal(run1.payload.attachment_ids.length, 1);
    assert.equal(run1.payload.reply_target.platform, 'weixin');

    // Both holding (quick response) and final reply WITH attachment MUST be forwarded to WeChat in order
    core.publishHolding(run1.id, '稍等我看一下');
    const outAtt = core.storeAttachment('result.txt', 'text/plain', Buffer.from('verified output'));
    core.publish(run1.id, '已看完图片，这是结果', { attachments: [outAtt.id] });

    await waitFor(() => sentTexts.length === 2 && sentFiles.length === 1);
    assert.equal(sentTexts[0].text, '稍等我看一下');
    assert.equal(sentTexts[0].contextToken, 'ctx-token-1');
    assert.equal(sentTexts[1].text, '已看完图片，这是结果');
    assert.equal(sentTexts[1].contextToken, 'ctx-token-1');
    assert.equal(sentFiles[0].name, 'result.txt');
    const botWeixinMsgId = sentTexts[1].messageId;

    // 2. User quotes the Bot's previous reply on WeChat with partial quote
    incomingQueue.push({
      message_id: '1002',
      from_user_id: 'wx-owner-1',
      message_type: 1,
      context_token: 'ctx-token-2',
      item_list: [{
        type: 1,
        text_item: { text: '这个再展开讲讲' },
        ref_msg: {
          svr_id: botWeixinMsgId,
          partial_text: { start: '这是', end: '结果', startindex: 0, endindex: 0 },
        },
      }],
    });
    await waitFor(() => core.history().filter(m => m.role === 'user').length === 2);
    const run2 = core.claim();
    assert.equal(run2.payload.quote.role, 'assistant');
    assert.equal(run2.payload.quote.text, '这是结果');
    core.completeQuietly(run2.id);

    // 3. Proactive timer reminder (no reply_target, source !== 'chat') forwards to WeChat when enabled
    core.postEvent({ id: 'timer_1', source: 'timers', payload: { type: 'timer.fired', title: '下课提醒' } });
    const run3 = core.claim();
    core.publish(run3.id, '下课啦！现在是晚上 7 点');
    await waitFor(() => sentTexts.length === 3);
    assert.equal(sentTexts[2].text, '下课啦！现在是晚上 7 点');
    assert.equal(sentTexts[2].contextToken, 'ctx-token-2');

    // Disable proactive forwarding -> timer reminder is NOT sent to WeChat
    im.store.updateSettings(conn.id, { forward_proactive: false });
    core.postEvent({ id: 'timer_2', source: 'timers', payload: { type: 'timer.fired', title: '晚间复盘' } });
    const run4 = core.claim();
    core.publish(run4.id, '该做晚间复盘了');
    await new Promise(r => setTimeout(r, 120));
    assert.equal(sentTexts.length, 3);
  } finally {
    await im.dispose();
    core.close();
    rmSync(home, { recursive: true, force: true });
  }
});

test('pa-im exposes Gateway QR pairing, status, settings, and unbind routes', async () => {
  const home = mkdtempSync(join(tmpdir(), 'pa-im-gw-'));
  const core = new Core({ home });
  const gateway = await startGateway(core, { port: 0 });
  let pollCount = 0;
  const im = attachIm(core, gateway, {
    autoStart: false,
    startPairing: async () => ({ qrCode: 'qr-1', qrUrl: 'https://ilinkai.weixin.qq.com/qr/1', baseUrl: 'https://ilinkai.weixin.qq.com' }),
    pollPairing: async () => {
      pollCount += 1;
      if (pollCount === 1) return { status: 'scanned' };
      return {
        status: 'confirmed',
        credentials: {
          token: 'tok-live',
          botId: 'bot-live',
          ownerId: 'owner-live',
          baseUrl: 'https://ilinkai.weixin.qq.com',
        },
      };
    },
  });

  const req = async (path, { method = 'GET', body } = {}) => {
    const res = await fetch(`${gateway.discovery.url}${path}`, {
      method,
      headers: {
        authorization: `Bearer ${gateway.discovery.token}`,
        ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    return { status: res.status, data: await res.json() };
  };

  try {
    const start = await req('/api/v1/channels/weixin/pairing/start', { method: 'POST', body: {} });
    assert.equal(start.status, 200);
    assert.ok(start.data.pairing_id);
    assert.equal(start.data.qr_url, 'https://ilinkai.weixin.qq.com/qr/1');

    const poll1 = await req('/api/v1/channels/weixin/pairing/poll', { method: 'POST', body: { pairing_id: start.data.pairing_id } });
    assert.equal(poll1.data.status, 'scanned');

    const poll2 = await req('/api/v1/channels/weixin/pairing/poll', { method: 'POST', body: { pairing_id: start.data.pairing_id } });
    assert.equal(poll2.data.status, 'confirmed');
    assert.equal(poll2.data.channel.platform, 'weixin');
    assert.equal(poll2.data.channel.ownerId, 'owner-live');

    const settings = await req('/api/v1/channels/weixin/settings', { method: 'POST', body: { forward_proactive: false } });
    assert.equal(settings.status, 200);
    assert.equal(settings.data.channel.forwardProactive, false);

    const status = await req('/api/v1/channels/weixin');
    assert.equal(status.status, 200);
    assert.equal(status.data.channel.externalBotId, 'bot-live');

    const unbind = await req('/api/v1/channels/weixin/unbind', { method: 'POST', body: {} });
    assert.equal(unbind.status, 200);
    assert.equal(unbind.data.unbound, true);

    const after = await req('/api/v1/channels');
    assert.equal(after.data.channels.length, 0);
  } finally {
    await im.dispose();
    await gateway.close();
    core.close();
    rmSync(home, { recursive: true, force: true });
  }
});
