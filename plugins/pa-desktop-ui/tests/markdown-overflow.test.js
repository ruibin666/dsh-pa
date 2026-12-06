import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../src/client/index.js', import.meta.url), 'utf8');
const begin = source.indexOf('    function sanitizeParagraphDollars(');
const end = source.indexOf('    // Phosphor regular SVG artwork');
assert.ok(begin > 0 && end > begin, 'expected markdown dollar sanitizer block in client/index.js');
const { escapeNonMathDollars } = vm.runInNewContext(
  source.slice(begin, end) + '\n({ escapeNonMathDollars })',
);

test('escapes currency dollar pairs in Chinese and English prose so KaTeX does not swallow text', () => {
  const screenshotBullet = '- **$30 Premium**: 包含 GrokBot、最新的 Grok 模型和 4 倍用量，Cursor 升级到 Pro 级别（云端代理、自动化、Bugbot）；官方给出 $90。';
  assert.equal(
    escapeNonMathDollars(screenshotBullet),
    '- **\\$30 Premium**: 包含 GrokBot、最新的 Grok 模型和 4 倍用量，Cursor 升级到 Pro 级别（云端代理、自动化、Bugbot）；官方给出 \\$90。',
  );

  const screenshotPara = '所以要让 Bot 在后台跑，最低只能选 $30。但换个角度看：你已经在为 Codex 付 $100，而这 $30 里包含 Cursor Pro，相当于多花 $22 就多得一个常驻 Agent。';
  assert.equal(
    escapeNonMathDollars(screenshotPara),
    '所以要让 Bot 在后台跑，最低只能选 \\$30。但换个角度看：你已经在为 Codex 付 \\$100，而这 \\$30 里包含 Cursor Pro，相当于多花 \\$22 就多得一个常驻 Agent。',
  );

  assert.equal(
    escapeNonMathDollars('结论不变：在字数方面，$8 和 $30 并没有差别。'),
    '结论不变：在字数方面，\\$8 和 \\$30 并没有差别。',
  );

  assert.equal(
    escapeNonMathDollars('The plan costs $30/mo, compared to $90/mo separately.'),
    'The plan costs \\$30/mo, compared to \\$90/mo separately.',
  );

  assert.equal(
    escapeNonMathDollars('Range is $10-$20.'),
    'Range is \\$10-\\$20.',
  );
});

test('leaves single dollar signs, real math, display math, code spans, and fenced code untouched', () => {
  assert.equal(
    escapeNonMathDollars('老大，这次你说得对，我前面把 $8 的边界说宽了。'),
    '老大，这次你说得对，我前面把 $8 的边界说宽了。',
  );
  assert.equal(
    escapeNonMathDollars('公式 $E = mc^2$ 和 $\\alpha + \\beta$ 以及 $1 + 2 = 3$ 正常渲染。'),
    '公式 $E = mc^2$ 和 $\\alpha + \\beta$ 以及 $1 + 2 = 3$ 正常渲染。',
  );
  assert.equal(
    escapeNonMathDollars('带中文标签的公式 $\\text{面积} = \\pi r^2$ 保留。'),
    '带中文标签的公式 $\\text{面积} = \\pi r^2$ 保留。',
  );
  assert.equal(
    escapeNonMathDollars('每月 $30，按公式 $x + 1$ 计算。'),
    '每月 \\$30，按公式 $x + 1$ 计算。',
  );
  assert.equal(
    escapeNonMathDollars('行内代码 `$30 and $90` 与已转义 \\$30 不变。'),
    '行内代码 `$30 and $90` 与已转义 \\$30 不变。',
  );
  const blockInput = [
    '```bash',
    'echo $HOME $PATH $30 $90',
    '```',
    '',
    '$$',
    'a + b = c',
    '$$',
    '',
    '行内块级公式 $$x^2 + y^2 = z^2$$ 也不动。',
  ].join('\n');
  assert.equal(escapeNonMathDollars(blockInput), blockInput);
});

test('chat bubble CSS constrains markdown, katex, and feedback grid overflow', () => {
  assert.match(source, /\.pa-message-bubble\s*\{[^}]*overflow-x:\s*clip;/);
  assert.match(source, /\.pa-message-markdown\s+\.katex-display\s*\{[^}]*max-width:\s*100%;[^}]*overflow-x:\s*auto;/);
  assert.match(source, /\.pa-message-markdown\s+\.katex\s*\{[^}]*max-width:\s*100%;[^}]*overflow-x:\s*auto;/);
  assert.match(source, /\.pa-feedback\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\);/);
  assert.match(source, /h\(MarkdownText,\s*\{\s*text:\s*escapeNonMathDollars\(message\.text\)/);
});
