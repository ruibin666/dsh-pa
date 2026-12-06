import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import vm from 'node:vm';
import { apply } from '../src/host/index.js';

for (const profile of ['cli', 'web', 'default', undefined]) {
  test(`UI host remains inactive for ${profile ?? 'missing'} Profile`, async () => {
    const home = await mkdtemp(join(tmpdir(), 'pa-desktop-gate-'));
    try {
      await apply({
        profileContext: profile === undefined ? undefined : { name: profile, home },
        inject() { assert.fail('Non-Desktop host must not request UI services'); },
        effect() { assert.fail('Non-Desktop host must not register effects'); },
      }, {});
      assert.deepEqual(await readdir(home), []);
    } finally { await rm(home, { recursive: true, force: true }); }
  });
}

test('Desktop exposes display configuration without creating a business data root', async () => {
  const home = await mkdtemp(join(tmpdir(), 'pa-desktop-display-'));
  const routes = new Map();
  const disposers = [];
  const values = { botName: 'Dot', avatarUrl: '', botDescription: '', customInstructions: '' };
  const ctx = {
    profileContext: { name: 'desktop', home },
    paHostBridge: {},
    inject(deps, fn) { if (deps.includes('fileUploads')) return; assert.deepEqual(deps, ['connection', 'paHostBridge']); fn(this); },
    connection: { fetch: { register(route) { routes.set(route.path, route); return () => routes.delete(route.path); } } },
    effect(fn) { disposers.push(fn()); },
  };
  try {
    await apply(ctx, Object.fromEntries(Object.entries(values).map(([k,v]) => [k, { get: () => v }])));
    const response = await routes.get('/api/personal-agent/desktop-ui/identity').fetch();
    assert.deepEqual(await response.json(), { botName: 'Dot', platform: 'desktop' });
    assert.equal(routes.size, 3);
    assert.deepEqual(await readdir(home), []);
    for (const dispose of disposers) dispose();
    assert.equal(routes.size, 0);
  } finally { await rm(home, { recursive: true, force: true }); }
});

test('client registers the restored panel only after Desktop identity confirmation', async () => {
  const source = await readFile(new URL('../src/client/index.js', import.meta.url), 'utf8');
  for (const mode of ['desktop', 'web', 'missing']) {
    const slots = [];
    const cleanups = [];
    let plugin;
    let localeRegistrations = 0;
    vm.runInNewContext(source, {
      window: { __ModuleLoader__: { load(definition) {
        assert.equal(definition.id, '@personal-agent/desktop-ui');
        plugin = definition.factory(() => ({ createContext: () => ({}), useContext: () => ({}), createElement() {}, useEffect() {}, useState() {}, useRef() {} }));
      } } },
      AbortController,
      fetch: async () => mode === 'missing'
        ? new Response('', { status: 404 })
        : Response.json({ botName: 'Dot', platform: mode }),
    });
    await plugin.apply({
      effect(fn) { cleanups.push(fn()); },
      locale: { register() { localeRegistrations++; return () => {}; }, bind() { return () => '我的Dot'; } },
      slots: {
        inject(_name, fn) { cleanups.push(fn()); },
        register(def) { slots.push(def.name); return () => {}; },
      },
    });
    assert.deepEqual(slots, mode === 'desktop' ? ['main', 'personalAgent.composer', 'personalAgent.error', 'sidebar.panellist', 'settings.section', 'settings.section.icon'] : []);
    assert.equal(localeRegistrations, mode === 'desktop' ? 2 : 0);
    for (const cleanup of cleanups.reverse()) cleanup?.();
  }
});
