import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import vm from 'node:vm'

const source = readFileSync(path.join(import.meta.dirname, '..', 'client.js'), 'utf8')

function fakeReact() {
  return {
    createElement(type, props) {
      const children = Array.prototype.slice.call(arguments, 2)
      return { type, props: Object.assign({}, props ?? {}, { children: children.length <= 1 ? children[0] : children }) }
    },
    Fragment: 'fragment',
    useState(initial) {
      return [typeof initial === 'function' ? initial() : initial, () => {}]
    },
    useEffect() {},
    useCallback(callback) {
      return callback
    },
    useMemo(factory) {
      return factory()
    },
    useRef(value) {
      return { current: value }
    },
  }
}

function loadModule() {
  let loaded = null
  let loadedId = null
  const react = fakeReact()
  const context = {
    window: {
      __ModuleLoader__: {
        load(definition) {
          loadedId = definition.id
          loaded = definition.factory(() => react)
        },
      },
      open() {},
    },
    console,
    setTimeout,
    clearTimeout,
    URL,
    fetch: () => Promise.reject(new Error('network disabled in test')),
    navigator: {},
    document: { hidden: true, documentElement: { lang: 'zh-CN' }, addEventListener() {}, removeEventListener() {} },
  }
  vm.runInNewContext(source, context, { filename: 'client.js' })
  return { module: loaded, id: loadedId }
}

function render(node) {
  if (node === null || node === undefined || node === false || node === true) return ''
  if (Array.isArray(node)) return node.map(render).join('')
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  const { type, props } = node
  if (typeof type === 'function') return render(type(props))
  return render(props ? props.children : '')
}

function collectNodes(node, predicate, out = []) {
  if (node === null || node === undefined || node === false || node === true) return out
  if (Array.isArray(node)) {
    for (const child of node) collectNodes(child, predicate, out)
    return out
  }
  if (typeof node !== 'object') return out
  const { type, props } = node
  if (typeof type === 'function') {
    collectNodes(type(props), predicate, out)
    return out
  }
  if (predicate(node)) out.push(node)
  if (props && props.children !== undefined) collectNodes(props.children, predicate, out)
  return out
}

function makeT(module, language = 'en') {
  const dict = language === 'zh' ? module.__test.ZH : module.__test.EN
  return (key, params) => module.__test.translate(dict, key, params)
}

function makeLocalize(module) {
  return value => module.__test.pickLocalized(value, 'zh')
}

test('client module id, registration target, and dictionary parity', () => {
  const { module, id } = loadModule()
  assert.equal(id, 'dsh-mcp-store')
  assert.equal(module.__test.PANEL_ID, 'mcp-store')
  assert.equal(module.__test.NS, 'mcpStore')
  assert.ok(Array.isArray(module.inject))
  assert.deepEqual([...module.inject], ['slots', 'locale'])
  const zhKeys = Object.keys(module.__test.ZH).sort()
  const enKeys = Object.keys(module.__test.EN).sort()
  assert.deepEqual(zhKeys, enKeys)
  for (const key of zhKeys) {
    assert.ok(module.__test.ZH[key].length > 0, `empty zh value for ${key}`)
    assert.ok(module.__test.EN[key].length > 0, `empty en value for ${key}`)
    const zhParams = [...module.__test.ZH[key].matchAll(/\{(\w+)\}/g)].map(match => match[1]).sort()
    const enParams = [...module.__test.EN[key].matchAll(/\{(\w+)\}/g)].map(match => match[1]).sort()
    assert.deepEqual(zhParams, enParams, `placeholder mismatch for ${key}`)
  }
})

test('every literal dictionary key used by the module exists in both locales', () => {
  const { module } = loadModule()
  const used = new Set([...source.matchAll(/\bt\('([A-Za-z0-9_.]+)'/g)].map(match => match[1]))
  assert.ok(used.size > 80, `expected many used keys, found ${used.size}`)
  for (const key of used) {
    if (key.endsWith('.')) {
      const prefix = key
      const matches = Object.keys(module.__test.EN).filter(candidate => candidate.startsWith(prefix))
      assert.ok(matches.length > 0, `dynamic key prefix ${prefix} has no dictionary entry`)
      continue
    }
    assert.ok(Object.prototype.hasOwnProperty.call(module.__test.EN, key), `missing English key: ${key}`)
    assert.ok(Object.prototype.hasOwnProperty.call(module.__test.ZH, key), `missing Chinese key: ${key}`)
  }
})

test('apply registers dictionaries, the main panel, and the sidebar entry', () => {
  const { module } = loadModule()
  const registrations = []
  const injections = []
  const dictionaries = []
  const ctx = {
    effect(fn) {
      fn()
      return () => {}
    },
    get(name) {
      if (name === 'layout') return { selectPanel() {} }
      return undefined
    },
    locale: {
      register(ns, dicts) {
        dictionaries.push({ ns, dicts })
        return () => {}
      },
      bind(ns) {
        return (key, params) => module.__test.translate(module.__test.EN, key, params)
      },
      resolveText(text) {
        return module.__test.pickLocalized(text, 'zh')
      },
    },
    slots: {
      inject(owner, callback) {
        injections.push(owner)
        callback()
      },
      register(definition, component) {
        registrations.push({ definition, component })
        return () => {}
      },
    },
  }
  module.apply(ctx)
  assert.equal(dictionaries.length, 1)
  assert.equal(dictionaries[0].ns, 'mcpStore')
  assert.ok(injections.includes('main'))
  assert.ok(injections.includes('sidebar.panellist'))
  const panel = registrations.find(item => item.definition.name === 'main')
  const sidebar = registrations.find(item => item.definition.name === 'sidebar.panellist')
  assert.equal(panel.definition.key, 'mcp-store')
  assert.equal(sidebar.definition.id, 'mcp-store')
  assert.equal(typeof sidebar.definition.label, 'function')
  assert.equal(sidebar.definition.label(), 'MCP Store')
  const iconTree = render(sidebar.component({ size: 18 }))
  assert.equal(iconTree, '')
})

test('server card renders status, target, source, and actions', () => {
  const { module } = loadModule()
  const t = makeT(module, 'en')
  const tree = render(module.__test.ServerCard({
    t,
    busy: null,
    server: {
      name: 'context7',
      configured: true,
      source: 'user',
      entry: { transport: 'stdio', command: 'npx', args: ['-y', '@upstash/context7-mcp'], enabled: true },
      display: { transport: 'stdio', target: 'npx -y @upstash/context7-mcp', args: [], cwd: '', env: [], headers: [] },
      status: { state: 'connected', toolCount: 2, connectedAt: 1_700_000_000_000 },
      statusKey: 'connected',
      statusDetail: 'attempt 1',
      toolCount: 2,
      removable: true,
    },
    onLoadTools: async () => ({ tools: [] }),
    onToggle() {},
    onRestart() {},
    onProbe() {},
    onEdit() {},
    onDelete() {},
  }))
  assert.match(tree, /context7/)
  assert.match(tree, /Connected/)
  assert.match(tree, /npx -y @upstash\/context7-mcp/)
  assert.match(tree, /Configured/)
  assert.match(tree, /Test connection/)
  assert.match(tree, /Reconnect/)
  assert.match(tree, /Tools \(2\)/)
})

test('registered server rows cannot be edited or deleted', () => {
  const { module } = loadModule()
  const t = makeT(module, 'en')
  const tree = render(module.__test.ServerCard({
    t,
    busy: null,
    server: {
      name: 'plugin-server',
      configured: false,
      source: 'registered',
      entry: { transport: 'streamable-http', url: 'https://example.com/mcp', enabled: true },
      display: { transport: 'streamable-http', target: 'https://example.com/mcp', args: [], cwd: '', env: [], headers: [] },
      status: { state: 'failed', reason: 'gave-up', lastError: 'boom' },
      statusKey: 'failed:gave-up',
      statusDetail: 'boom',
      toolCount: 0,
      removable: false,
    },
    onLoadTools: async () => ({ tools: [] }),
    onToggle() {},
    onRestart() {},
    onProbe() {},
    onEdit() {},
    onDelete() {},
  }))
  assert.match(tree, /Plugin/)
  assert.match(tree, /Gave up/)
  assert.match(tree, /registered by an installed plugin/)
  assert.doesNotMatch(tree, /Edit/)
  assert.doesNotMatch(tree, /Delete/)
})

test('probe result renders success and failure details', () => {
  const { module } = loadModule()
  const t = makeT(module, 'en')
  const success = render(module.__test.ProbeResultView({
    t,
    result: { ok: true, serverInfo: { name: 'demo', version: '1.2.3' }, toolNames: ['a', 'b'], truncated: false, durationMs: 42, closeConfirmed: true },
  }))
  assert.match(success, /Connection succeeded/)
  assert.match(success, /demo 1\.2\.3/)
  assert.match(success, /2 tools discovered/)
  assert.match(success, /42 ms/)
  const failure = render(module.__test.ProbeResultView({ t, result: { ok: false, stage: 'connect', message: 'connection refused', durationMs: 7, closeConfirmed: false } }))
  assert.match(failure, /Connection failed/)
  assert.match(failure, /connection refused/)
  assert.match(failure, /connect/)
})

test('plugins tab renders bundles, rows, and read-only rows', () => {
  const { module } = loadModule()
  const t = makeT(module, 'en')
  const localize = makeLocalize(module)
  const data = {
    available: true,
    summary: { plugins: 2, active: 1, failed: 0, disabled: 1, bundles: 1, bundlesEnabled: 1 },
    bundles: [{
      name: 'dsh-mcp-store', version: '0.1.0', description: 'MCP manager bundle', enabled: true, installed: true,
      availability: 'profile', official: false, optional: false, removable: true, rows: [{ rowId: 'dsh-mcp-store', moduleName: 'dsh-mcp-store', entryId: 'dsh-mcp-store' }], overrides: [],
      meta: { title: { zh: 'MCP 管理器', en: 'MCP manager' } },
    }],
    plugins: [
      { entryId: 'dsh-mcp-store', moduleName: 'dsh-mcp-store', enabled: true, fiberPhase: 'active', patchId: 'dsh-mcp-store', meta: { title: { zh: 'MCP 管理器', en: 'MCP manager' } } },
      { entryId: 'stray', moduleName: 'stray-plugin', enabled: false, fiberPhase: null, readOnlyReason: 'unaddressable' },
    ],
  }
  const tree = render(module.__test.PluginsTab({
    t, localize, data, loading: false, error: null, busy: null,
    onReload() {}, onChange() {}, onOpenBuiltin() {},
  }))
  assert.match(tree, /MCP manager/)
  assert.match(tree, /MCP manager bundle/)
  assert.match(tree, /stray-plugin/)
  assert.match(tree, /Read-only/)
})

test('plugin row switches send the Loader entry id, not the profile patch id', () => {
  const { module } = loadModule()
  const t = makeT(module, 'en')
  const localize = makeLocalize(module)
  const changes = []
  const data = {
    available: true,
    summary: { plugins: 1, active: 1, failed: 0, disabled: 0, bundles: 1, bundlesEnabled: 1 },
    bundles: [{
      name: 'dsh-mcp-store', version: '0.1.3', description: 'MCP manager bundle', enabled: true, installed: true,
      availability: 'profile', official: false, optional: false, removable: true,
      rows: [{ rowId: 'dsh-mcp-store', moduleName: 'dsh-mcp-store', entryId: 'include:dsh-mcp-store' }], overrides: [],
    }],
    plugins: [
      { entryId: 'include:dsh-mcp-store', moduleName: 'dsh-mcp-store', enabled: false, fiberPhase: 'active', patchId: 'dsh-mcp-store', meta: { title: 'MCP Store' } },
    ],
  }
  const tree = module.__test.PluginsTab({
    t, localize, data, loading: false, error: null, busy: null,
    onReload() {}, onChange(request) { changes.push(request) }, onOpenBuiltin() {},
  })
  const toggles = collectNodes(tree, node => node.type === 'button' && node.props?.role === 'switch')
  const rowToggle = toggles.find(node => node.props['aria-label'] === 'Enable dsh-mcp-store')
  assert.ok(rowToggle, 'plugin row switch rendered')
  rowToggle.props.onClick()
  assert.equal(changes.length, 1)
  assert.equal(changes[0].action, 'plugin')
  assert.equal(changes[0].target, 'include:dsh-mcp-store')
  assert.equal(changes[0].enabled, true)
  const bundleToggle = toggles.find(node => node.props['aria-label'] === 'Disable dsh-mcp-store')
  assert.ok(bundleToggle, 'bundle switch rendered')
  bundleToggle.props.onClick()
  assert.equal(changes.length, 2)
  assert.equal(changes[1].action, 'bundle')
  assert.equal(changes[1].target, 'dsh-mcp-store')
  assert.equal(changes[1].enabled, false)
})

test('install dialog shows deploy token and declared env fields', () => {
  const { module } = loadModule()
  const t = makeT(module, 'en')
  const localize = makeLocalize(module)
  const detail = {
    item: {
      source: 'modelscope', id: '@x/demo', name: { zh: '示例', en: 'Demo' }, publisher: 'x', transport: 'stdio',
      command: 'npx', args: ['-y', 'demo'], env: [{ name: 'DEMO_TOKEN', required: true, secret: true, description: { zh: '令牌', en: 'Token' } }], headers: [],
    },
    install: { supported: true, requiresDeploy: true, transport: 'stdio', env: [{ name: 'DEMO_TOKEN', required: true, secret: true }], headers: [], note: { zh: '需要令牌', en: 'A token is needed' } },
  }
  const tree = render(module.__test.InstallDialog({
    t, localize, detail, busy: false, token: '', onToken() {}, onClose() {}, onInstall: async () => {},
  }))
  assert.match(tree, /Install MCP server/)
  assert.match(tree, /DEMO_TOKEN/)
  assert.match(tree, /ModelScope access token/)
  assert.match(tree, /需要令牌/)
})

test('entry draft conversion produces the manager entry shape', () => {
  const { module } = loadModule()
  const t = makeT(module, 'en')
  const draft = module.__test.entryToDraft({
    transport: 'stdio', command: 'npx', args: ['-y', 'pkg'], env: { TOKEN: 'a=b' }, cwd: 'C:\\work', enabled: false,
    startupTimeoutMs: 12000, toolCallTimeoutMs: 5000,
  })
  assert.equal(draft.transport, 'stdio')
  assert.equal(draft.argsText, '-y\npkg')
  assert.equal(draft.envText, 'TOKEN= a=b')
  assert.equal(draft.enabled, false)
  assert.equal(draft.startupTimeoutMs, '12000')
  const entry = module.__test.buildEntry(draft, t)
  assert.deepEqual(JSON.parse(JSON.stringify(entry)), {
    transport: 'stdio',
    command: 'npx',
    args: ['-y', 'pkg'],
    env: { TOKEN: 'a=b' },
    cwd: 'C:\\work',
    enabled: false,
    startupTimeoutMs: 12000,
    toolCallTimeoutMs: 5000,
  })
  assert.throws(() => module.__test.buildEntry(module.__test.entryToDraft({ transport: 'stdio', command: '', args: [] }), t), /command is required/i)
  assert.throws(() => module.__test.buildEntry(module.__test.entryToDraft({ transport: 'streamable-http', url: '' }), t), /endpoint URL is required/i)
})

test('key/value parsing accepts comments and reports malformed lines', () => {
  const { module } = loadModule()
  const parsed = module.__test.parseKeyValueLines('# comment\nA=1\nB=2=3\n', '=')
  assert.deepEqual(JSON.parse(JSON.stringify(parsed.value)), { A: '1', B: '2=3' })
  const bad = module.__test.parseKeyValueLines('not-a-pair', '=')
  assert.equal(bad.error, 'not-a-pair')
  const headers = module.__test.parseKeyValueLines('Authorization: Bearer x', ':')
  assert.deepEqual(JSON.parse(JSON.stringify(headers.value)), { Authorization: 'Bearer x' })
})

test('safeLink keeps only http(s) URLs', () => {
  const { module } = loadModule()
  assert.equal(module.__test.safeLink('javascript:alert(1)'), null)
  assert.equal(module.__test.safeLink('data:text/html,x'), null)
  assert.equal(module.__test.safeLink('/relative'), null)
  assert.match(module.__test.safeLink('https://example.com/x'), /^https:\/\/example\.com\/x$/)
})

test('status labels and tones cover the manager status union', () => {
  const { module } = loadModule()
  const t = makeT(module, 'en')
  const cases = [
    ['connected', 'Connected', 'ok'],
    ['connecting', 'Connecting', 'warn'],
    ['reconnecting', 'Reconnecting', 'warn'],
    ['disabled', 'Disabled', 'idle'],
    ['waiting-credentials', 'Waiting for credentials', 'warn'],
    ['closed', 'Closed', 'idle'],
    ['failed:load', 'Load failed', 'error'],
    ['failed:cleanup', 'Cleanup failed', 'error'],
    ['failed:gave-up', 'Gave up', 'error'],
    ['failed:reconnect-disabled', 'Disconnected', 'error'],
    ['failed:unclosed-generation', 'Unclosed transport', 'error'],
    ['failed:wat', 'Failed', 'error'],
    ['unknown-state', 'Unknown', 'idle'],
  ]
  for (const [key, label, tone] of cases) {
    const server = { statusKey: key }
    assert.equal(module.__test.statusLabel(t, server), label, key)
    assert.equal(module.__test.statusTone(server), tone, key)
  }
})
