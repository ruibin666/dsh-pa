import { randomUUID } from 'node:crypto';
import { ChannelError, ChannelStore } from './store.js';
import { ImRuntime } from './runtime.js';
import { startWeixinPairing, pollWeixinPairing, WeixinError } from './drivers/weixin.js';

export { ChannelError, ChannelStore } from './store.js';
export { ImRuntime, splitTextChunks, weixinClientMessageId } from './runtime.js';
export * from './drivers/weixin.js';

const PAIRING_TTL_MS = 5 * 60_000;

function currentMaxOutboxSeq(core) {
  try {
    const row = core.db.prepare('SELECT coalesce(max(seq), 0) AS seq FROM outbox').get();
    return Number(row?.seq ?? 0);
  } catch {
    return 0;
  }
}

export function attachIm(core, gateway, options = {}) {
  const store = new ChannelStore(core);
  const runtime = new ImRuntime(core, store, options);
  const pairings = new Map();
  const cleanups = [];

  const prunePairings = () => {
    const now = Date.now();
    for (const [id, entry] of pairings) {
      if (entry.expiresAt <= now) pairings.delete(id);
    }
  };

  if (options.autoStart !== false) runtime.start();
  cleanups.push(async () => {
    pairings.clear();
    await runtime.close();
    store.close();
  });

  if (gateway?.registerRoute) {
    cleanups.push(
      gateway.registerRoute({
        method: 'GET',
        path: '/api/v1/channels',
        handler: () => ({ channels: store.list(), health: runtime.health() }),
      }),
      gateway.registerRoute({
        method: 'GET',
        path: /^\/api\/v1\/channels\/([a-z0-9_-]{1,32})$/,
        handler: ({ match }) => {
          const channel = store.findByPlatform(match[1]);
          if (!channel) throw new ChannelError(404, 'channel_not_found');
          return { channel, receipts: store.receiptSummary(channel.id), health: runtime.health() };
        },
      }),
      gateway.registerRoute({
        method: 'POST',
        path: /^\/api\/v1\/channels\/([a-z0-9_-]{1,32})\/pairing\/start$/,
        handler: async ({ match }) => {
          const platform = match[1];
          if (platform !== 'weixin') throw new ChannelError(400, 'unsupported_channel_platform');
          prunePairings();
          const pairing = await (options.startPairing ?? startWeixinPairing)();
          const pairingId = randomUUID();
          const expiresAt = Date.now() + PAIRING_TTL_MS;
          pairings.set(pairingId, { platform, pairing, expiresAt });
          return { pairing_id: pairingId, qr_url: pairing.qrUrl, expires_at: new Date(expiresAt).toISOString() };
        },
      }),
      gateway.registerRoute({
        method: 'POST',
        path: /^\/api\/v1\/channels\/([a-z0-9_-]{1,32})\/pairing\/poll$/,
        handler: async ({ match, body }) => {
          const platform = match[1];
          if (platform !== 'weixin') throw new ChannelError(400, 'unsupported_channel_platform');
          prunePairings();
          const pairingId = typeof body?.pairing_id === 'string' ? body.pairing_id : '';
          const entry = pairings.get(pairingId);
          if (!entry || entry.platform !== platform) throw new ChannelError(404, 'pairing_not_found');
          const pin = typeof body?.pin === 'string' && body.pin.trim() ? body.pin.trim() : undefined;
          let result;
          try {
            result = await (options.pollPairing ?? pollWeixinPairing)(entry.pairing, { ...(pin ? { pin } : {}) });
          } catch (error) {
            if (error instanceof WeixinError && error.code === 'WEIXIN_TIMEOUT') {
              return { status: 'waiting' };
            }
            throw error;
          }
          if (result.status === 'redirect') {
            entry.pairing = { ...entry.pairing, baseUrl: result.baseUrl };
            return { status: 'waiting', redirected: true };
          }
          if (result.status === 'confirmed') {
            const channel = store.bind(platform, result.credentials, { initialOutboxSeq: currentMaxOutboxSeq(core) });
            pairings.delete(pairingId);
            void runtime.scan();
            return { status: 'confirmed', channel };
          }
          if (result.status === 'expired' || result.status === 'blocked' || result.status === 'already_bound') {
            pairings.delete(pairingId);
          }
          return { status: result.status };
        },
      }),
      gateway.registerRoute({
        method: 'POST',
        path: /^\/api\/v1\/channels\/([a-z0-9_-]{1,32})\/verify$/,
        handler: ({ match }) => {
          const channel = store.findByPlatform(match[1]);
          if (!channel) throw new ChannelError(404, 'channel_not_found');
          const updated = store.requestVerify(channel.id);
          void runtime.scan();
          return { channel: updated };
        },
      }),
      gateway.registerRoute({
        method: 'POST',
        path: /^\/api\/v1\/channels\/([a-z0-9_-]{1,32})\/enable$/,
        handler: ({ match }) => {
          const channel = store.findByPlatform(match[1]);
          if (!channel) throw new ChannelError(404, 'channel_not_found');
          const updated = store.setEnabled(channel.id, true);
          void runtime.scan();
          return { channel: updated };
        },
      }),
      gateway.registerRoute({
        method: 'POST',
        path: /^\/api\/v1\/channels\/([a-z0-9_-]{1,32})\/disable$/,
        handler: ({ match }) => {
          const channel = store.findByPlatform(match[1]);
          if (!channel) throw new ChannelError(404, 'channel_not_found');
          const updated = store.setEnabled(channel.id, false);
          void runtime.scan();
          return { channel: updated };
        },
      }),
      gateway.registerRoute({
        method: 'POST',
        path: /^\/api\/v1\/channels\/([a-z0-9_-]{1,32})\/unbind$/,
        handler: ({ match }) => {
          const channel = store.findByPlatform(match[1]);
          if (!channel) throw new ChannelError(404, 'channel_not_found');
          store.unbind(channel.id);
          void runtime.scan();
          return { unbound: true };
        },
      }),
      gateway.registerRoute({
        method: 'POST',
        path: /^\/api\/v1\/channels\/([a-z0-9_-]{1,32})\/settings$/,
        handler: ({ match, body }) => {
          const channel = store.findByPlatform(match[1]);
          if (!channel) throw new ChannelError(404, 'channel_not_found');
          return { channel: store.updateSettings(channel.id, body ?? {}) };
        },
      }),
      gateway.registerRoute({
        method: 'GET',
        path: /^\/api\/v1\/channels\/([a-z0-9_-]{1,32})\/deliveries$/,
        handler: ({ match, url }) => {
          const channel = store.findByPlatform(match[1]);
          if (!channel) throw new ChannelError(404, 'channel_not_found');
          const limit = Number(url.searchParams.get('limit') ?? 30);
          return { deliveries: store.deliveries(channel.id, Number.isFinite(limit) ? limit : 30) };
        },
      }),
      gateway.registerRoute({
        method: 'POST',
        path: /^\/api\/v1\/channels\/([a-z0-9_-]{1,32})\/deliveries\/([a-f0-9]{64})\/retry$/,
        handler: ({ match, body }) => {
          const channel = store.findByPlatform(match[1]);
          if (!channel) throw new ChannelError(404, 'channel_not_found');
          store.retryDelivery(channel.id, match[2], body?.allow_duplicate === true);
          return { queued: true };
        },
      }),
      gateway.registerRoute({
        method: 'POST',
        path: /^\/api\/v1\/channels\/([a-z0-9_-]{1,32})\/deliveries\/([a-f0-9]{64})\/acknowledge$/,
        handler: ({ match }) => {
          const channel = store.findByPlatform(match[1]);
          if (!channel) throw new ChannelError(404, 'channel_not_found');
          store.acknowledgeDelivery(channel.id, match[2]);
          return { acknowledged: true };
        },
      }),
    );
  }

  return {
    store,
    runtime,
    async dispose() {
      for (const off of cleanups.reverse()) await off?.();
    },
  };
}

export const name = 'pa-im';
export const inject = ['paCore', 'paGateway'];
export function apply(ctx, config = {}) {
  const gateway = typeof ctx.get === 'function' ? ctx.get('paGateway') : ctx.paGateway;
  const service = attachIm(ctx.paCore, gateway, config);
  ctx.provide('paIm', service);
  ctx.effect(() => () => { void service.dispose(); });
}
