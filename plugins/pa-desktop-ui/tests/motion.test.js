import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../src/client/index.js', import.meta.url), 'utf8');

test('desktop UI defines Apple-style motion tokens, keyframes, and tactile micro-interactions', () => {
  for (const token of ['--pa-ease-out', '--pa-ease-spring', '--pa-ease-snappy']) {
    assert.ok(source.includes(token), `missing motion token ${token}`);
  }
  for (const keyframe of [
    '@keyframes pa-msg-send',
    '@keyframes pa-msg-recv',
    '@keyframes pa-typing-in',
    '@keyframes pa-react-pop',
    '@keyframes pa-pop-in',
    '@keyframes pa-panel-up-in',
    '@keyframes pa-pill-in',
    '@keyframes pa-toast-in',
    '@keyframes pa-pill-working-glow',
    '@keyframes pa-pill-attention-glow',
    '@keyframes pa-dialog-in',
    '@keyframes pa-nav-push',
    '@keyframes pa-nav-pop',
    '@keyframes pa-set-reveal',
    '@keyframes pa-set-dot-pulse',
  ]) {
    assert.ok(source.includes(keyframe), `missing keyframe ${keyframe}`);
  }
  assert.ok(source.includes(".pa-chat-entry[data-enter='send']"), 'user send entrance rule missing');
  assert.ok(source.includes(".pa-chat-entry[data-enter='recv']"), 'assistant receive entrance rule missing');
  assert.ok(source.includes(".pa-native-add[aria-expanded='true'] svg"), '+ button rotate-to-close transition missing');
  assert.ok(source.includes('.pa-set-switch:active:not(:disabled) .pa-set-switch-knob'), 'iOS switch tactile press stretch missing');
});

test('all three desktop UI style scopes honor prefers-reduced-motion', () => {
  const matches = source.match(/@media\s*\(prefers-reduced-motion:\s*reduce\)/g) ?? [];
  assert.ok(matches.length >= 3, `expected >= 3 prefers-reduced-motion guards, got ${matches.length}`);
});

test('PublicViews distinguishes initial hydration from newly arrived messages', () => {
  assert.ok(source.includes('const hydratedRef = useRef(false);'), 'hydratedRef missing');
  assert.ok(source.includes('const freshSeqsRef = useRef(new Set());'), 'freshSeqsRef missing');
  assert.ok(source.includes("freshSeqsRef.current.has(message.seq) ? (isUser ? 'send' : 'recv') : undefined"), 'enterMode mapping missing');
});
