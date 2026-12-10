import { DreamingStore, DEFAULT_DREAMING_CONFIG } from './store.js';
import { DreamingEngine } from './scheduler.js';

export { DreamingStore, DreamingEngine, DEFAULT_DREAMING_CONFIG };

export function attachDreaming(core, gateway, { memory = null, proactive = null, model = null, config = {} } = {}) {
  const store = new DreamingStore(core, config);
  const engine = new DreamingEngine({ core, memory, proactive, store, model, config });

  const cleanups = [];
  if (gateway && typeof gateway.registerRoute === 'function') {
    cleanups.push(
      gateway.registerRoute({ method: 'GET', path: '/api/v1/dreaming/status', handler: () => engine.status() }),
      gateway.registerRoute({
        method: 'GET',
        path: '/api/v1/dreaming/runs',
        handler: ({ url }) => {
          const limit = Math.min(100, Math.max(1, Number(url?.searchParams?.get('limit') ?? 20) || 20));
          return { runs: store.listRuns(limit) };
        },
      }),
      gateway.registerRoute({
        method: 'GET',
        path: '/api/v1/dreaming/runs/:id',
        handler: ({ params }) => store.getRun(params.id) ?? { error: 'run_not_found' },
      }),
      gateway.registerRoute({
        method: 'POST',
        path: '/api/v1/dreaming/run',
        handler: async ({ body = {} }) => await engine.run({
          mode: body.mode === 'deep' ? 'deep' : 'light',
          trigger: 'manual',
          goal: typeof body.goal === 'string' && body.goal.trim() ? body.goal.trim() : null,
          dryRun: Boolean(body.dryRun ?? body.dry_run),
          force: Boolean(body.force),
        }),
      }),
      gateway.registerRoute({
        method: 'POST',
        path: '/api/v1/dreaming/runs/:id/rollback',
        handler: ({ params }) => engine.rollback(params.id),
      }),
    );
  }

  engine.start();

  return {
    store,
    engine,
    dispose() {
      for (const off of cleanups.reverse()) off?.();
      engine.stop();
      store.close();
    },
  };
}

export const name = 'pa-dreaming';
export const inject = ['paCore', 'paGateway', 'paMemory'];
export function apply(ctx, config = {}) {
  const gateway = typeof ctx.get === 'function' ? ctx.get('paGateway') : ctx.paGateway;
  const memory = typeof ctx.get === 'function' ? ctx.get('paMemory') : ctx.paMemory;
  const proactive = typeof ctx.get === 'function' ? ctx.get('paProactive') : ctx.paProactive;
  const { store, engine, dispose } = attachDreaming(ctx.paCore, gateway, { memory, proactive, config });
  ctx.provide('paDreaming', { store, engine });
  ctx.effect(() => dispose);
}
