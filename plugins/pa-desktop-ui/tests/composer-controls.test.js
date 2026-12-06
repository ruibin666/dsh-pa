import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';
const walk = node => !node || typeof node !== 'object' ? [] : [node, ...(node.children ?? []).flat(Infinity).flatMap(walk)];

test('composer exposes file, permission and model entries; native controls use PA APIs and preserve failed selection', async () => {
  const components = new Map(), requests = [], effects = []; let plugin, cursor = 0, refCursor = 0;
  let state = [], refs = [], fail = false, errors = [], nextId = 0, revoked = [];
  const React = { createContext: () => ({ Provider: 'provider' }), useContext: () => ({}),
    createElement: (type, props, ...children) => ({ type, props: props ?? {}, children }),
    useState(initial) { const i = cursor++; if (!(i in state)) state[i] = initial; return [state[i], value => { state[i] = typeof value === 'function' ? value(state[i]) : value; }]; },
    useRef(initial) { const i = refCursor++; return refs[i] ??= { current: initial }; }, useEffect(fn) { effects.push(fn); },
  };
  vm.runInNewContext(await readFile(new URL('../src/client/index.js', import.meta.url), 'utf8'), {
    crypto: { randomUUID: () => 'file-' + ++nextId }, URL: { createObjectURL: file => 'blob:' + file.name, revokeObjectURL: url => revoked.push(url) },
    FileReader: class { readAsDataURL() { this.result = 'data:image/png;base64,aGk='; this.onload(); } },
    window: { __ModuleLoader__: { load(def) { plugin = def.factory(() => React); } }, addEventListener() {}, removeEventListener() {} }, AbortController,
    fetch: async (url, options) => {
      if (url.endsWith('/identity')) return Response.json({ platform: 'desktop', botName: 'Dot' });
      const request = JSON.parse(options.body); requests.push(request);
      if (fail) return Response.json({ error: 'model_busy' }, { status: 409 });
      if (request.path === '/api/v1/attachments') return Response.json({ id: 'stored-' + nextId });
      if (request.path === '/api/v1/permission') return Response.json({ mode: request.body?.mode ?? 'workspace-write' });
      return Response.json({ current: request.body ?? { provider: 'native', model: 'first' }, groups: [{ id: 'native', name: 'Native', models: [{ id: 'first', name: 'First' }, { id: 'second', name: 'Second' }] }], failures: [] });
    },
  });
  await plugin.apply({ effect(fn) { fn(); }, locale: { register: () => () => {}, bind: () => () => 'Dot' },
    slots: { inject(_name, fn) { fn(); }, register(def, component) { components.set(def.name, component); return () => {}; } },
  });
  const shell = components.get('personalAgent.composer')({ sessionId: 'pa', renderSlot() {} });
  const Input = walk(shell).find(node => node.type?.name === 'InputComposer').type;
  const reset = () => { state = []; refs = []; effects.length = 0; };
  const render = (Component, props = {}) => { cursor = refCursor = 0; return Component({ setError: e => errors.push(e), disabled: false, ...props }); };
  reset(); let tree = render(Input);
  walk(tree).find(n => n.props['aria-label'] === '扩展').props.onClick(); tree = render(Input);
  assert.ok(walk(tree).some(n => n.props.role === 'dialog'));
  assert.equal(walk(tree).filter(n => n.props.role === 'menuitem').length, 3);
  walk(tree).find(n => n.type === 'textarea').props.onChange({ target: { value: 'text' } }); tree = render(Input);
  assert.ok(!walk(tree).some(n => n.props.role === 'dialog'));
  walk(tree).find(n => n.type === 'textarea').props.onChange({ target: { value: '/' } }); tree = render(Input);
  assert.ok(walk(tree).some(n => n.props.role === 'dialog'));
  let prevented = false;
  walk(tree).find(n => n.type === 'textarea').props.onKeyDown({ key: 'Enter', preventDefault() { prevented = true; } });
  assert.equal(prevented, true); assert.equal(requests.length, 0);
  const Permission = walk(tree).find(n => n.type?.name === 'PermissionControl').type;
  const Model = walk(tree).find(n => n.type?.name === 'ModelControl').type;
  reset(); tree = render(Input);
  const rail = () => walk(tree).find(n => n.type?.name === 'ComposerAttachments');
  await rail().props.onAddFiles([{ name: 'photo.png', type: 'image/png', size: 2 }, { name: 'note.md', type: 'text/markdown', size: 2 }]);
  tree = render(Input);
  assert.equal(rail().props.attachments.length, 2);
  assert.equal(rail().props.attachments[0].kind, 'image');
  assert.equal(rail().props.attachments[1].kind, 'file');
  assert.ok(Object.values(rail().props.uploads).every(upload => upload.status === 'ready'));
  rail().props.onRemoveAttachment(rail().props.attachments[0].id); tree = render(Input);
  assert.equal(rail().props.attachments.length, 1); assert.ok(revoked.includes('blob:photo.png'));
  fail = true; await rail().props.onAddFiles([{ name: 'failed.txt', size: 2 }]); tree = render(Input);
  const failedFile = rail().props.attachments[1]; assert.equal(rail().props.uploads[failedFile.id].status, 'error');
  fail = false; await rail().props.onRetryFile(failedFile.id); tree = render(Input);
  assert.equal(rail().props.uploads[failedFile.id].status, 'ready');
  const count = requests.length;
  await rail().props.onAddFiles([{ name: 'oversize', size: 11 * 1024 * 1024 }]);
  await rail().props.onAddFiles([{ name: 'dir', size: 0 }], new Set(['dir']));
  assert.equal(requests.length, count);
  reset(); render(Permission); const cleanup = effects[0](); await new Promise(resolve => setImmediate(resolve));
  tree = render(Permission); assert.equal(tree.type.name, 'PermissionSelect'); assert.equal(tree.props.useProjection().currentValue, 'workspace-write');
  await tree.props.select('read-only'); tree = render(Permission); assert.equal(tree.props.useProjection().currentValue, 'read-only');
  fail = true; assert.equal(await tree.props.select('danger-full-access'), false); tree = render(Permission); assert.equal(tree.props.useProjection().currentValue, 'read-only'); cleanup();
  reset(); fail = false; tree = render(Model); assert.equal(tree.type.name, 'ModelSelect');
  assert.equal(effects.length, 1);
  const cleanupModel = effects[0](); await new Promise(resolve => setImmediate(resolve));
  assert.equal(tree.props.directory.getSnapshot().current.model, 'first');
  await tree.props.select({ provider: 'native', model: 'second' }); assert.equal(tree.props.directory.getSnapshot().current.model, 'second');
  fail = true; const result = await tree.props.select({ provider: 'native', model: 'first' });
  assert.equal(result.ok, false); assert.equal(tree.props.directory.getSnapshot().current.model, 'second');
  cleanupModel();
  assert.ok(requests.every(r => ['/api/v1/permission', '/api/v1/model', '/api/v1/attachments'].includes(r.path)));
});
