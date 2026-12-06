import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import { readFile } from 'node:fs/promises'

async function loadUI() {
  const source = await readFile(new URL('../src/client/index.js', import.meta.url), 'utf8')
  const components = new Map(), locales = new Map()
  let plugin
  const React = {
    createContext: () => ({ Provider: 'provider' }), useContext: () => ({}),
    createElement: (type, props, ...children) => ({ type, props: props ?? {}, children }),
    useState: initial => [initial, () => {}], useRef: () => ({ current: null }), useEffect() {},
  }
  vm.runInNewContext(source, {
    window: { __ModuleLoader__: { load(def) { plugin = def.factory(() => React) } } },
    AbortController, fetch: async () => Response.json({ platform: 'desktop', botName: 'Dot' }),
  })
  await plugin.apply({
    effect(fn) { fn() },
    locale: { register(ns, values) { locales.set(ns, values); return () => {} }, bind: ns => key => locales.get(ns).zh[key] },
    slots: { inject(_name, fn) { fn() }, register(def, component) { components.set(def.name, component); return () => {} } },
  })
  return { components, locales }
}
const walk = node => !node || typeof node !== 'object' ? [] : [node, ...node.children.flat(Infinity).flatMap(walk)]

test('loading and connection failure retain independent composer shell; retry never submits a message', async () => {
  const { components } = await loadUI()
  const Composer = components.get('personalAgent.composer')
  for (const failed of [false, true]) {
    let reloads = 0
    const factories = []
    const tree = Composer({
      loadState: failed ? { error: new Error('private stack') } : {},
      onReload: () => reloads++,
      renderFactorySlot(name) { factories.push(name); return { type: 'native-composer', props: {}, children: [] } },
      renderSlot(name, props) { return { type: name, props, children: [] } },
    })
    assert.deepEqual(factories, [])
    const nodes = walk(tree)
    assert.equal(nodes.some(n => n.props.className === 'pa-loading-transcript'), !failed)
    assert.equal(nodes.some(n => n.props.inert === ''), true)
    const notice = nodes.find(n => n.type === 'personalAgent.error')
    assert.equal(Boolean(notice), failed)
    if (notice) { notice.props.onReload(); assert.equal(reloads, 1) }
  }
})

test('independent error registration exposes safe messages and consistent unknown fallback', async () => {
  const { components, locales } = await loadUI()
  assert.ok(locales.has('personalAgentErrors'))
  const ErrorNotice = components.get('personalAgent.error')
  const Notice = props => {
    const node = ErrorNotice(props)
    return typeof node.type === 'function' ? node.type(node.props) : node
  }
  for (const error of [new Error('secret internal details'), { code: 'NEW_SERVER_ERROR', message: 'stack trace' }, { status: 500 }]) {
    const tree = Notice({ error, onReload() {} })
    assert.equal(tree.children[1].children[0], '遇到未知错误')
    assert.equal(tree.children[2].children[0], '重新加载')
    assert.equal(JSON.stringify(tree).includes('secret'), false)
  }
  assert.equal(Notice({ error: { code: 'network' } }).children[1].children[0], '连接暂时中断，请重新加载')
  assert.equal(Notice({ error: { status: 401 } }).children[1].children[0], '连接已失效，请重新加载')
})
