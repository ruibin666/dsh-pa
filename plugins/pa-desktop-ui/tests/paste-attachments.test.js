import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../src/client/index.js', import.meta.url), 'utf8');
const walk = node => !node || typeof node !== 'object' ? [] : [node, ...(node.children ?? []).flat(Infinity).flatMap(walk)];

async function createHarness() {
  let plugin, cursor = 0, refCursor = 0, nextId = 0;
  const states = [], refs = [], requests = [], errors = [];
  const React = {
    createElement: (type, props, ...children) => ({ type, props: props ?? {}, children }),
    createContext: () => ({ Provider: 'provider' }),
    useContext: () => ({}),
    useEffect() {},
    useState(initial) {
      const i = cursor++;
      if (!(i in states)) states[i] = initial;
      return [states[i], value => { states[i] = typeof value === 'function' ? value(states[i]) : value; }];
    },
    useRef(initial) { const i = refCursor++; return refs[i] ??= { current: initial }; },
  };
  const window = { __ModuleLoader__: { load(def) { plugin = def.factory(() => React); } }, dispatchEvent() {} };
  const instrumented = source.replace(
    '        function Composer({',
    '        window.testExports = { extractClipboardFiles, InputComposer };\n        function Composer({',
  );
  vm.runInNewContext(instrumented, {
    window,
    AbortController,
    Event,
    crypto: { randomUUID: () => 'cp-' + ++nextId },
    URL: { createObjectURL: f => 'blob:' + f.name, revokeObjectURL() {} },
    FileReader: class { readAsDataURL() { this.result = 'data:image/png;base64,aGk='; this.onload(); } },
    fetch: async (url, options) => {
      if (url.endsWith('/identity')) return Response.json({ platform: 'desktop', botName: 'Dot' });
      const body = JSON.parse(options.body);
      requests.push(body);
      if (body.path === '/api/v1/attachments') return Response.json({ id: 'att-' + nextId });
      if (body.path === '/api/v1/chat/messages') return Response.json({ status: 'pending' }, { status: 202 });
      return Response.json({});
    },
  });
  await plugin.apply({
    effect: fn => fn(),
    locale: { register: () => () => {}, bind: () => k => k },
    slots: { inject: (_n, fn) => fn(), register: () => () => {} },
  });
  return {
    exports: window.testExports,
    requests,
    errors,
    render(name, props = {}) {
      cursor = 0; refCursor = 0;
      return window.testExports[name]({ setError: e => errors.push(e), disabled: false, ...props });
    },
  };
}

test('extractClipboardFiles handles screenshots, named files, directories, and ignores plain text', async () => {
  const { exports: { extractClipboardFiles } } = await createHarness();

  const textOnly = extractClipboardFiles({ items: [{ kind: 'string', type: 'text/plain' }] });
  assert.equal(textOnly.files.length, 0);
  assert.equal(textOnly.directories.size, 0);

  const mixed = extractClipboardFiles({
    items: [
      { kind: 'string', type: 'text/plain' },
      { kind: 'file', getAsFile: () => ({ name: '', type: 'image/png', size: 128 }) },
      { kind: 'file', getAsFile: () => ({ name: 'spec.pdf', type: 'application/pdf', size: 2048 }) },
      { kind: 'file', getAsFile: () => ({ name: 'folder', type: '', size: 0 }), webkitGetAsEntry: () => ({ isDirectory: true, name: 'folder' }) },
    ],
  });
  assert.equal(mixed.files.length, 2);
  assert.match(mixed.files[0].name, /^pasted-image-\d+\.png$/);
  assert.equal(mixed.files[1].name, 'spec.pdf');
  assert.equal(mixed.directories.size, 1);

  const fallback = extractClipboardFiles({ files: [{ name: 'notes.md', type: 'text/markdown', size: 64 }] });
  assert.equal(fallback.files.length, 1);
  assert.equal(fallback.files[0].name, 'notes.md');
});

test('InputComposer pastes images/files as attachments, leaves plain text alone, and sends attachment-only messages', async () => {
  const ui = await createHarness();
  let tree = ui.render('InputComposer');
  const textarea = () => walk(tree).find(n => n.type === 'textarea');
  const submitBtn = () => walk(tree).find(n => n.type === 'button' && n.props['aria-label'] === '发送');
  const form = () => walk(tree).find(n => n.type === 'form');

  let prevented = false;
  textarea().props.onPaste({
    clipboardData: { items: [{ kind: 'string', type: 'text/plain' }] },
    preventDefault() { prevented = true; },
  });
  assert.equal(prevented, false);

  textarea().props.onPaste({
    clipboardData: {
      items: [{ kind: 'file', getAsFile: () => ({ name: '', type: 'image/png', size: 32 }) }],
    },
    preventDefault() { prevented = true; },
  });
  assert.equal(prevented, true);
  await new Promise(resolve => setImmediate(resolve));
  tree = ui.render('InputComposer');
  assert.equal(ui.requests[0].path, '/api/v1/attachments');
  assert.equal(submitBtn().props.disabled, false);

  await form().props.onSubmit();
  const sendReq = ui.requests.find(r => r.path === '/api/v1/chat/messages');
  assert.ok(sendReq);
  assert.equal(sendReq.body.content, '');
  assert.equal(sendReq.body.attachment_ids.length, 1);
});
