import { HostBridge } from './bridge.js';
import { DesktopTaskExecutor } from './desktop-task-executor.js';
export { HostBridge } from './bridge.js';
export { DesktopTaskExecutor } from './desktop-task-executor.js';
export const name = 'pa-host-bridge';
export const inject = ['profileContext'];

export function apply(ctx, config = {}) {
  if (config !== undefined && (typeof config !== 'object' || config === null || Array.isArray(config))) {
    throw new TypeError('[pa-host-bridge] config must be an object');
  }
  if (config.autoStart !== undefined && typeof config.autoStart !== 'boolean') {
    throw new TypeError('[pa-host-bridge] config.autoStart must be a boolean');
  }
  if (config.startTimeoutMs !== undefined && (typeof config.startTimeoutMs !== 'number' || !Number.isFinite(config.startTimeoutMs) || config.startTimeoutMs <= 0)) {
    throw new TypeError('[pa-host-bridge] config.startTimeoutMs must be a positive finite number');
  }
  for (const key of ['home', 'accountId', 'botId', 'dshCliBin']) {
    if (config[key] !== undefined && (typeof config[key] !== 'string' || !config[key].trim())) {
      throw new TypeError(`[pa-host-bridge] config.${key} must be a non-empty string`);
    }
  }
  if (ctx.profileContext?.name !== 'desktop') return;
  const paInit = typeof ctx.get === 'function' ? ctx.get('paInit') : ctx.paInit;
  const bridge = new HostBridge({
    autoStart: true,
    ...(paInit?.dshCliBin ? { dshCliBin: paInit.dshCliBin } : {}),
    ...(paInit?.bundleVersion ? { bundleVersion: paInit.bundleVersion } : {}),
    ...(paInit?.bundleRoot ? { bundleRoot: paInit.bundleRoot } : {}),
    ...(paInit?.ready ? { waitForInit: () => paInit.ready } : {}),
    ...config,
  });
  ctx.provide('paHostBridge', bridge);
  ctx.effect(() => () => bridge.close());
  if (typeof ctx.inject === 'function') {
    ctx.inject(['agents'], scoped => {
      const executor = new DesktopTaskExecutor(scoped, bridge);
      executor.start();
      scoped.effect(() => () => executor.close());
    });
  } else if (config.enableTaskExecutor) {
    const executor = new DesktopTaskExecutor(ctx, bridge);
    executor.start();
    ctx.effect(() => () => executor.close());
  }
  ctx.inject(['connection'], scoped => {
    scoped.effect(() => scoped.connection.fetch.register({
      path: '/api/personal-agent/request', methods: ['POST'], requestBody: 'buffered',
      async fetch(request) {
        // Official connection owns peer authentication and Origin/Host checks.
        let data;
        try {
          const raw = await request.text();
          if (Buffer.byteLength(raw) > 14 * 1024 * 1024) return Response.json({ error: 'body_too_large' }, { status: 413 });
          data = JSON.parse(raw);
          if (!data || typeof data.path !== 'string' || !['GET', 'POST'].includes(data.method ?? 'GET')) throw new Error('invalid_request');
        } catch { return Response.json({ error: 'invalid_request' }, { status: 400 }); }
        return bridge.forward(data.path, { method: data.method, body: data.body, signal: request.signal });
      },
    }));
    scoped.effect(() => scoped.connection.fetch.register({
      path: '/api/personal-agent/stream', methods: ['GET'], requestBody: 'buffered',
      fetch(request) {
        const cursor = request.headers.get('last-event-id') ?? new URL(request.url).searchParams.get('after') ?? '0';
        return bridge.forward('/api/v1/events/stream', { cursor, signal: request.signal });
      },
    }));
  });
}
