import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';

const walk = node => !node || typeof node !== 'object' ? [] : [node, ...(node.children ?? []).flat(Infinity).flatMap(walk)];
test('independent composer keeps ambiguous draft and request id, never calls native sessions', async () => {
  const components = new Map(), requests = []; let plugin, failed = true, cursor = 0, id = 0;
  let state = [], refs = [], refCursor = 0;
  const React = { createContext: () => ({ Provider: 'provider' }), useContext: () => ({}),
    createElement: (type, props, ...children) => ({ type, props: props ?? {}, children }),
    useState(initial) { const index = cursor++; if (!(index in state)) state[index] = initial; return [state[index], value => { state[index] = typeof value === 'function' ? value(state[index]) : value; }]; },
    useRef(initial) { const index = refCursor++; return refs[index] ??= { current: initial }; }, useEffect() {},
  };
  vm.runInNewContext(await readFile(new URL('../src/client/index.js', import.meta.url), 'utf8'), {
    window: { __ModuleLoader__: { load(def) { plugin = def.factory(() => React); } }, dispatchEvent() {} }, AbortController, Event,
    crypto: { randomUUID: () => 'id-' + ++id },
    fetch: async (url, options) => {
      if (url.endsWith('/identity')) return Response.json({ platform: 'desktop', botName: 'Dot' });
      requests.push(JSON.parse(options.body));
      if (failed) throw new Error('connection lost after acceptance');
      return Response.json({ status: 'pending' }, { status: 202 });
    },
  });
  await plugin.apply({ effect(fn) { fn(); }, locale: { register: () => () => {}, bind: () => () => 'Dot' },
    get sessions() { assert.fail('must not borrow native Session'); },
    slots: { inject(_name, fn) { fn(); }, register(def, component) { components.set(def.name, component); return () => {}; } },
  });
  const shell = components.get('personalAgent.composer')({ sessionId: 'pa', renderSlot() {} });
  const component = walk(shell).find(node => node.type?.name === 'InputComposer').type;
  state = []; refs = [];
  const render = () => { cursor = 0; refCursor = 0; return component({ setError() {}, disabled: false }); };
  let tree = render(); walk(tree).find(node => node.type === 'textarea').props.onChange({ target: { value: 'hello' } });
  tree = render(); await walk(tree).find(node => node.type === 'form').props.onSubmit();
  tree = render(); assert.equal(walk(tree).find(node => node.type === 'textarea').props.value, 'hello');
  failed = false; await walk(tree).find(node => node.type === 'form').props.onSubmit();
  assert.equal(requests[0].body.client_message_id, requests[1].body.client_message_id);
  assert.equal(requests[0].path, '/api/v1/chat/messages');
  tree = render(); assert.equal(walk(tree).find(node => node.type === 'textarea').props.value, '');
});
