import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import vm from 'node:vm';
import { Core } from '@personal-agent/core';

const source = readFileSync(new URL('../src/client/index.js', import.meta.url), 'utf8');
const code = source.slice(
  source.indexOf('        const PA_ACCENTS = ['),
  source.indexOf('        function ProfileTextPage('),
);

function loadAccentHelpers() {
  return vm.runInNewContext(
    code + '\n({ PA_ACCENTS, hexToRgb, rgbToOklab, matchAccentFromPixels, resolveAccentStyle })',
    {},
  );
}

function solidBuffer(width, height, [r, g, b, a = 255]) {
  const buf = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    buf[i * 4] = r;
    buf[i * 4 + 1] = g;
    buf[i * 4 + 2] = b;
    buf[i * 4 + 3] = a;
  }
  return buf;
}

test('matchAccentFromPixels maps every chromatic accent swatch back to itself', () => {
  const { PA_ACCENTS, hexToRgb, matchAccentFromPixels } = loadAccentHelpers();
  for (const accent of PA_ACCENTS) {
    if (accent.id === 'black') continue;
    const rgb = hexToRgb(accent.light);
    const matched = matchAccentFromPixels(solidBuffer(24, 24, rgb), 24, 24);
    assert.equal(matched, accent.id, `expected ${accent.id} (${accent.light}) to match itself`);
  }
});

test('matchAccentFromPixels ignores white background around a colored circular center subject', () => {
  const { matchAccentFromPixels } = loadAccentHelpers();
  const size = 48;
  const buf = solidBuffer(size, size, [255, 255, 255, 255]);
  // Paint a blue circle in the center (like a blue character avatar on white background)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dist = Math.hypot(x - 23.5, y - 23.5);
      if (dist <= 11) {
        const idx = (y * size + x) * 4;
        buf[idx] = 45;
        buf[idx + 1] = 102;
        buf[idx + 2] = 235;
        buf[idx + 3] = 255;
      }
    }
  }
  assert.equal(matchAccentFromPixels(buf, size, size), 'blue');
});

test('matchAccentFromPixels falls back to black for grayscale and B&W avatars', () => {
  const { matchAccentFromPixels } = loadAccentHelpers();
  assert.equal(matchAccentFromPixels(solidBuffer(24, 24, [120, 120, 120, 255]), 24, 24), 'black');
  assert.equal(matchAccentFromPixels(solidBuffer(24, 24, [20, 20, 20, 255]), 24, 24), 'black');
  assert.equal(matchAccentFromPixels(solidBuffer(24, 24, [245, 245, 245, 255]), 24, 24), 'black');
});

test('resolveAccentStyle enforces white bubble ink for all colors and dark ink only when black accent turns white in dark mode', () => {
  const { PA_ACCENTS, resolveAccentStyle } = loadAccentHelpers();
  for (const accent of PA_ACCENTS) {
    const style = resolveAccentStyle(accent.id);
    assert.equal(style['--pa-user-bubble-bg'], `light-dark(${accent.light}, ${accent.dark})`);
    if (accent.id === 'black') {
      assert.equal(style['--pa-user-bubble-fg'], 'light-dark(#ffffff, #101216)');
    } else {
      assert.equal(style['--pa-user-bubble-fg'], '#ffffff');
    }
  }
  assert.deepEqual(JSON.parse(JSON.stringify(resolveAccentStyle(''))), {});
  assert.deepEqual(JSON.parse(JSON.stringify(resolveAccentStyle('unknown'))), {});
});

test('pa-core validates and persists accentColor in desktop profile', () => {
  const home = mkdtempSync(join(tmpdir(), 'pa-accent-core-'));
  const core = new Core({ home });
  try {
    assert.equal(core.desktopProfile().accentColor, '');
    const saved = core.updateDesktopProfile({ accentColor: 'blue' });
    assert.equal(saved.accentColor, 'blue');
    assert.equal(core.desktopProfile().accentColor, 'blue');
    assert.throws(() => core.updateDesktopProfile({ accentColor: 'neon-invalid' }), /invalid_profile/);
  } finally {
    core.close();
    rmSync(home, { recursive: true, force: true });
  }
});
