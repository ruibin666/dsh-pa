import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../src/client/index.js', import.meta.url), 'utf8');
const walk = node => !node || typeof node !== 'object' ? [] : [node, ...(node.children ?? []).flat(Infinity).flatMap(walk)];
async function harness(context = {}) {
  let plugin, stateIndex = 0, refIndex = 0;
  const states = [], refs = [], requests = [];
  const React = {
    createElement: (type, props, ...children) => ({ type, props: props ?? {}, children }),
    createContext: () => ({ Provider: 'provider' }), useContext: () => context,
    useEffect() {},
    useState(initial) {
      const i = stateIndex++;
      if (!(i in states)) states[i] = initial;
      return [states[i], value => { states[i] = typeof value === 'function' ? value(states[i]) : value; }];
    },
    useRef(initial) { const i = refIndex++; return refs[i] ??= { current: initial }; },
  };
  const window = { __ModuleLoader__: { load(def) { plugin = def.factory(() => React); } }, dispatchEvent() {} };
  const instrumented = source.replace('        function Composer({', `        window.testComponents = { InputComposer, ComposerQuotePreview, SentQuoteBlock, MessageReactionsBar, MessageFeedback, MessageActions, DeliveryCaption, TypingIndicator, groupReactions };\n        function Composer({`);
  vm.runInNewContext(instrumented, { window, AbortController, Event, crypto: { randomUUID: () => 'stable-send-id' },
    fetch: async (...args) => { requests.push(args); return Response.json({ platform: 'desktop', botName: 'Dot' }); },
  });
  await plugin.apply({ effect: fn => fn(), locale: { register: () => () => {}, bind: () => key => key },
    slots: { inject: (_name, fn) => fn(), register() { return () => {}; } } });
  return { components: window.testComponents, requests, render(name, props) { stateIndex = 0; refIndex = 0; return window.testComponents[name](props); } };
}

test('persisted reactions deduplicate senders, show count and user selection without fabricating persistence', async () => {
  const ui = await harness();
  const reactions = [{ emoji: '👍', sender: 'user' }, { emoji: '👍', sender: 'user' }, { emoji: '👍', sender: 'bot' }];
  const clicked = [];
  const tree = ui.render('MessageReactionsBar', { reactions, author: 'assistant', onReact: emoji => clicked.push(emoji) });
  const button = walk(tree).find(node => node.type === 'button');
  assert.equal(button.props['aria-pressed'], true);
  assert.equal(walk(tree).find(node => node.type === 'small').children[0], 2);
  button.props.onClick(); assert.deepEqual(clicked, ['👍']);
  const disabled = ui.render('MessageReactionsBar', { reactions, author: 'assistant' });
  assert.equal(walk(disabled).find(node => node.type === 'button').props.disabled, true);
  assert.equal(reactions.length, 3);
});

test('failed reaction callback reports error and does not replace authoritative reactions', async () => {
  const ui = await harness(); const errors = [], calls = [];
  const message = { seq: 42, role: 'assistant', text: 'hello', reactions: [{ emoji: '❤️', sender: 'bot' }] };
  const tree = ui.render('MessageFeedback', { message, onError: error => errors.push(error.code), chatUI: {
    onReact: async payload => { calls.push(payload); throw Error('private error'); },
  } });
  const bar = walk(tree).find(node => node.type === ui.components.MessageReactionsBar);
  await bar.props.onReact('👍');
  assert.equal(calls[0].message_id, '42'); assert.equal(calls[0].emoji, '👍');
  assert.deepEqual(errors, ['reaction_failed']);
  assert.equal(bar.props.reactions, message.reactions);
});

test('quoted preview clears and a sent quote requests the original message', async () => {
  const ui = await harness(); const quote = { message_id: 'original', text: 'quoted <text>' }; let cleared = 0, target;
  const preview = ui.render('ComposerQuotePreview', { quote, onClear: () => cleared++ });
  walk(preview).find(node => node.type === 'button').props.onClick(); assert.equal(cleared, 1);
  ui.render('SentQuoteBlock', { quote, onJump: id => { target = id; } }).props.onClick();
  assert.equal(target, 'original');
});

test('quoted send uses supplied callback, preserves quote on failure and reuses submission id', async () => {
  const sent = [], errors = []; let cleared = false;
  const context = { quote: { message_id: '5', role: 'assistant', text: 'original' }, setQuote: value => { cleared = value === null; }, chatUI: {
    onSend: async payload => { sent.push(payload); if (sent.length === 1) throw Error('offline'); },
  } };
  const ui = await harness(context);
  const props = { disabled: false, setError: error => errors.push(error) };
  let tree = ui.render('InputComposer', props);
  walk(tree).find(node => node.type === 'textarea').props.onChange({ target: { value: 'reply' } });
  tree = ui.render('InputComposer', props);
  await walk(tree).find(node => node.type === 'form').props.onSubmit();
  assert.equal(cleared, false);
  tree = ui.render('InputComposer', props);
  assert.equal(walk(tree).find(node => node.type === 'textarea').props.value, 'reply');
  await walk(tree).find(node => node.type === 'form').props.onSubmit();
  assert.equal(cleared, true);
  assert.equal(sent[0].client_message_id, sent[1].client_message_id);
  assert.equal(sent[1].quote.message_id, '5');
  assert.equal(ui.requests.length, 1); // Identity only; no invented backend endpoint.
});

test('missing quoted-send integration never silently sends the unquoted text', async () => {
  const errors = []; const ui = await harness({ quote: { message_id: '5', text: 'original' } });
  const props = { setError: error => errors.push(error) };
  let tree = ui.render('InputComposer', props);
  walk(tree).find(node => node.type === 'textarea').props.onChange({ target: { value: 'reply' } });
  tree = ui.render('InputComposer', props);
  await walk(tree).find(node => node.type === 'form').props.onSubmit();
  assert.equal(errors[0].code, 'quote_unavailable');
  assert.equal(ui.requests.length, 1);
});

test('typing and receipts are explicit presentation, completed is never inferred as read', async () => {
  const ui = await harness();
  assert.equal(ui.render('TypingIndicator', { active: false }), null);
  const typing = ui.render('TypingIndicator', { active: true });
  assert.equal(typing.props['aria-label'], '对方正在输入');
  assert.equal(walk(typing).filter(node => node.type === 'i').length, 3);
  assert.equal(ui.render('DeliveryCaption', { state: 'completed' }), null);
  assert.equal(ui.render('DeliveryCaption', { state: 'sent' }).children[0], '已发送');
  assert.equal(ui.render('DeliveryCaption', { state: 'unconfirmed' }).children[0], '发送结果待确认');
});
