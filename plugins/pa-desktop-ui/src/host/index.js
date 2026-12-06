export const name = 'pa-desktop-ui';
export const inject = ['profileContext'];

export function apply(ctx) {
  if (ctx.profileContext?.name !== 'desktop') return;
  ctx.inject(['connection', 'paHostBridge'], scoped => {
    const register = route => scoped.effect(() => scoped.connection.fetch.register(route));
    register({
      path: '/api/personal-agent/desktop-ui/identity', methods: ['GET'], requestBody: 'buffered',
      // Profile confirmation works even while the independently started kernel is offline.
      fetch: () => Response.json({ botName: 'Dot', platform: 'desktop' }, { headers: { 'cache-control': 'no-store' } }),
    });
    register({
      path: '/api/personal-agent/desktop-ui/session', methods: ['POST'], requestBody: 'buffered',
      async fetch(request) {
        const response = await scoped.paHostBridge.forward('/health', { signal: request.signal });
        if (!response.ok) return response;
        const health = await response.json();
        return Response.json({ sessionId: health.session_id }, { headers: { 'cache-control': 'no-store' } });
      },
    });
    register({
      path: '/api/personal-agent/desktop-ui/config', methods: ['GET', 'PATCH'], requestBody: 'buffered',
      async fetch(request) {
        let patch;
        if (request.method === 'PATCH') {
          try {
            const raw = await request.text();
            if (Buffer.byteLength(raw) > 2 * 1024 * 1024) return Response.json({ error: 'body_too_large' }, { status: 413 });
            patch = JSON.parse(raw);
          } catch { return Response.json({ error: 'invalid_json' }, { status: 400 }); }
        }
        return scoped.paHostBridge.forward('/api/v1/profile', { method: request.method === 'PATCH' ? 'POST' : 'GET', body: patch, signal: request.signal });
      },
    });
  });
}
