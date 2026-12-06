import { startGateway } from './server.js';
export { startGateway } from './server.js';
export const name = 'pa-gateway';
export const inject = ['paCore'];
export async function apply(ctx, config = {}) {
  if (config !== undefined && (typeof config !== 'object' || config === null || Array.isArray(config))) {
    throw new TypeError('[pa-gateway] config must be an object');
  }
  if (config.port !== undefined && (!Number.isInteger(config.port) || config.port < 0 || config.port > 65535)) {
    throw new TypeError('[pa-gateway] config.port must be an integer between 0 and 65535');
  }
  const port = config.port ?? Number(process.env.PA_PORT ?? 0);
  const gateway = await startGateway(ctx.paCore, {
    ...config,
    port,
    health: () => {
      const foreground = typeof ctx.get === 'function' ? ctx.get('paForeground') : ctx.paForeground;
      return { ready: !foreground?.error, model: foreground?.model?.name ?? 'dsh-base' };
    },
  });
  console.log(JSON.stringify({ event: 'kernel.ready', url: gateway.discovery.url, discovery: gateway.discoveryPath, session_id: ctx.paCore.sessionId, runtime: 'dsh-base' }));
  ctx.provide('paGateway', gateway);
  ctx.effect(() => () => gateway.close());
}
