import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const source = readFileSync(new URL('../src/client/index.js', import.meta.url), 'utf8');
const code = source.slice(source.indexOf('        function ProfileTextPage('), source.indexOf('        function ProfileDialog('));
function setup(value) {
  let draft = value;
  const render = vm.runInNewContext(code + '\nProfileTextPage', {
    h: (type, props, ...children) => ({ type, props: props || {}, children }),
    useState: () => [draft, value => { draft = value; }], useRef: () => ({ current: null }), useEffect: () => {},
    IconChevronLeftOutlineRegular: 'backIcon', IconCheckOutlineRegular: 'checkIcon',
  });
  return render;
}
function find(node, predicate) {
  if (!node || typeof node !== 'object') return;
  if (predicate(node)) return node;
  for (const child of node.children || []) { const result = find(child, predicate); if (result) return result; }
}
for (const [title, field] of [['描述', 'botDescription'], ['自定义命令', 'customInstructions']]) {
  test(`${title}: empty label, explicit editing, failed save retention and field-specific save`, async () => {
    const render = setup(''); let editing = false, success = false, patch;
    const props = { title, field, value: '', editing, setEditing: value => { editing = value; }, onSave: async value => { patch = value; return success; } };
    let tree = render(props);
    const empty = find(tree, n => n.props.className === 'dot-description-text');
    assert.equal(empty.children[0], `添加${title}`);
    empty.props.onClick(); assert.equal(editing, true);
    tree = render({ ...props, editing });
    find(tree, n => n.type === 'textarea').props.onChange({ target: { value: '多行\n内容'.repeat(1000) } });
    tree = render({ ...props, editing });
    const save = find(tree, n => n.props.className === 'dot-description-save');
    await save.props.onClick(); assert.equal(editing, true); assert.equal(patch[field], '多行\n内容'.repeat(1000));
    success = true; await save.props.onClick(); assert.equal(editing, false);
    assert.deepEqual(Object.keys(patch), [field]);
  });
}
