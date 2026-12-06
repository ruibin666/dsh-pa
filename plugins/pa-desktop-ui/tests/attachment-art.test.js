import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const source = readFileSync(new URL('../src/client/index.js', import.meta.url), 'utf8');
const begin = source.indexOf('    function rasterMime');
const end = source.indexOf('    const LoadContext');
const api = vm.runInNewContext(source.slice(begin, end) + '\n({ rasterMime })');
test('thumbnail MIME comes from raster signatures, never an SVG or arbitrary file', () => {
  assert.equal(api.rasterMime(Uint8Array.from([137,80,78,71,13,10,26,10])), 'image/png');
  assert.equal(api.rasterMime(Uint8Array.from([255,216,255])), 'image/jpeg');
  assert.equal(api.rasterMime(new TextEncoder().encode('GIF89a')), 'image/gif');
  assert.equal(api.rasterMime(new TextEncoder().encode('RIFF0000WEBP')), 'image/webp');
  assert.equal(api.rasterMime(new TextEncoder().encode('<svg/>')), null);
  assert.equal(api.rasterMime(new Uint8Array()), null);
});
