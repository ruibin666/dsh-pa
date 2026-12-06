import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';
const walk = node => !node || typeof node !== 'object' ? [] : [node, ...(node.children ?? []).flat(Infinity).flatMap(walk)];
test('transcript follows new content, respects history reading, resumes after sending, and cleans up', async () => {
  let navigation = { visible: false, unread: false };
  let plugin, effects = [], resize; const components = new Map(), events = new Map(), scrollEvents = new Map();
  const scroller = { scrollHeight: 1200, clientHeight: 400, scrollTop: 0, addEventListener: (type, fn) => scrollEvents.set(type, fn), removeEventListener: type => scrollEvents.delete(type) };
  const content = { parentElement: scroller };
  const React = { createElement: (type, props, ...children) => ({ type, props: props ?? {}, children }), createContext: () => ({ Provider: 'provider' }),
    useContext: () => ({ setError() {}, setNavigation(next) { navigation = typeof next === 'function' ? next(navigation) : next; } }), useState: initial => [initial, () => {}], useRef: initial => ({ current: initial }), useEffect: fn => effects.push(fn),
  };
  vm.runInNewContext(await readFile(new URL('../src/client/index.js', import.meta.url), 'utf8'), {
    window: { __ModuleLoader__: { load(def) { plugin = def.factory(() => React); } }, addEventListener: (name, fn) => events.set(name, fn), removeEventListener: name => events.delete(name) },
    AbortController, ResizeObserver: class { constructor(fn) { resize = fn; } observe() {} disconnect() { resize = null; } },
    fetch: async () => Response.json({ platform: 'desktop', botName: 'Dot' }),
  });
  await plugin.apply({ effect: fn => fn(), locale: { register: () => () => {}, bind: () => () => 'Dot' }, slots: { inject: (_name, fn) => fn(), register(def, component) { components.set(def.name, component); return () => {}; } } });
  const shell = components.get('personalAgent.composer')({ sessionId: 'pa', renderSlot() {} });
  const Views = walk(shell).find(node => node.type?.name === 'PublicViews').type;
  effects = []; const tree = Views({ sessionId: 'pa' }); tree.props.ref.current = content;
  const cleanup = effects[0](); assert.equal(scroller.scrollTop, 1200);
  scroller.scrollHeight = 1400; effects[1](); assert.equal(scroller.scrollTop, 1400);
  scroller.scrollTop = 100; scrollEvents.get('scroll')(); scroller.scrollHeight = 1600; resize(); effects[1](); assert.equal(scroller.scrollTop, 100);
  assert.equal(navigation.visible, true);
  navigation.unread = true;
  navigation.jump();
  assert.equal(scroller.scrollTop, 1600);
  assert.equal(navigation.visible, false);
  assert.equal(navigation.unread, false);
  scroller.scrollHeight = 1800; resize(); assert.equal(scroller.scrollTop, 1800);
  scroller.scrollTop = 100; scrollEvents.get('scroll')();
  events.get('pa-message')(); assert.equal(scroller.scrollTop, 1800);
  assert.equal(navigation.visible, false);
  cleanup(); assert.equal(resize, null); assert.equal(scrollEvents.size, 0); assert.equal(events.size, 0);
});
