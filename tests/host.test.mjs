import assert from 'node:assert/strict'
import test from 'node:test'
import { createHandlers, registerRoutes } from '../lib/routes.js'
import { normalizeEntry } from '../lib/entries.js'

const CONTEXT7 = {
  transport: 'stdio',
  command: 'npx',
  args: ['-y', '@upstash/context7-mcp'],
  enabled: true,
  startupTimeoutMs: 30000,
}

const PLUGIN_SERVER = {
  transport: 'streamable-http',
  url: 'https://plugin.example.com/mcp',
  enabled: true,
}

/** A fake Host context exposing the services the routes read. */
function createFakeRuntime() {
  const routes = []
  const logs = []
  const restarted = []
  const probed = []
  const pluginChanges = []
  const store = {
    revision: 2,
    baseServers: {},
    userServers: { context7: normal(CONTEXT7) },
  }
  const registeredServers = { 'plugin-server': normal(PLUGIN_SERVER) }
  const statuses = {
    context7: { state: 'connected', toolCount: 2, connectedAt: 1_700_000_000_000 },
    'plugin-server': { state: 'failed', reason: 'gave-up', lastError: 'connection refused' },
  }
  function normal(value) {
    return normalizeEntry(value)
  }
  function effective() {
    return Object.assign({}, store.baseServers, store.userServers, registeredServers)
  }
  const settings = {
    describe() {
      return [{
        ns: 'mcp-manager',
        revision: store.revision,
        autoGenerate: true,
        schema: { type: 'object' },
        value: { servers: effective() },
        user: { servers: Object.assign({}, store.userServers) },
        base: { servers: Object.assign({}, store.baseServers) },
        applies: 'live',
        secrets: [],
      }]
    },
    async mutate(ns, ops, expectedRevision) {
      assert.equal(ns, 'mcp-manager')
      if (expectedRevision !== undefined && expectedRevision !== store.revision) {
        const error = new Error(`settings namespace "mcp-manager" changed since it was read (expected revision ${String(expectedRevision)}, now ${String(store.revision)})`)
        error.code = 'SETTINGS_CONFLICT'
        error.expected = expectedRevision
        error.actual = store.revision
        throw error
      }
      for (const op of ops) {
        const name = op.path[1]
        if (op.path.length !== 2) continue
        if (op.op === 'unset') {
          if (Object.hasOwn(store.userServers, name)) delete store.userServers[name]
          else if (Object.hasOwn(store.baseServers, name)) store.userServers[name] = store.baseServers[name]
        } else {
          store.userServers[name] = op.value
        }
      }
      store.revision += 1
    },
  }
  const manager = {
    list() {
      const configured = Object.assign({}, store.baseServers, store.userServers)
      const names = [...new Set([...Object.keys(configured), ...Object.keys(registeredServers)])]
      return names.map(name => ({
        name,
        configured: Object.hasOwn(configured, name),
        status: statuses[name] ?? { state: 'connecting', attempt: 0 },
      }))
    },
    async restart(name) { restarted.push(name) },
    async probe(name) {
      probed.push(name)
      return { ok: true, serverInfo: { name: 'demo', version: '1.0.0' }, toolNames: ['search'], truncated: false, durationMs: 8, closeConfirmed: true }
    },
  }
  const pluginManager = {
    async listPlugins() {
      return [
        { entryId: 'include:dsh-mcp-store', moduleName: 'dsh-mcp-store', enabled: true, fiberPhase: 'active', patchId: 'dsh-mcp-store', meta: { title: { zh: 'MCP 管理器', en: 'MCP manager' } } },
        { entryId: 'stray-row', moduleName: 'stray', enabled: false, fiberPhase: null, readOnlyReason: 'unaddressable' },
      ]
    },
    async listBundles() {
      return [{
        name: 'dsh-mcp-store',
        version: '0.1.0',
        description: 'MCP manager',
        enabled: true,
        installed: true,
        availability: 'profile',
        official: false,
        optional: false,
        removable: true,
        rows: [{ rowId: 'dsh-mcp-store', moduleName: 'dsh-mcp-store', entryId: 'include:dsh-mcp-store' }],
        overrides: [],
      }]
    },
    async setBundleEnabled(name, enabled) {
      return { changed: true, application: 'applied', stage: 'enable', target: name, enabled }
    },
    async setPluginEnabled(id, enabled) {
      pluginChanges.push({ id, enabled })
      return { changed: true, application: 'restart-required', stage: 'enable', target: id, enabled, restartReason: 'host-module' }
    },
  }
  const tools = {
    getAll() {
      return [
        { name: 'mcp__context7__resolve-library-id', description: 'Resolve a library id', parameters: { type: 'object', properties: { name: { type: 'string' } } } },
        { name: 'mcp__context7__get-docs', description: 'Fetch docs', parameters: { type: 'object' } },
        { name: 'read_file', description: 'Not an MCP tool', parameters: { type: 'object' } },
      ]
    },
  }
  const ctx = {
    logger: {
      info: message => logs.push(String(message)),
      warn: message => logs.push(String(message)),
      error: message => logs.push(String(message)),
      debug: () => {},
    },
    tools,
    get(name) {
      if (name === 'settings') return settings
      if (name === 'configEditor') return { entries: () => [{ options: { id: 'mcp-manager', name: '@deepseek-ai/dsh-mcp-manager' } }], documentPath: 'C:/profile/cordis.patch.yml' }
      if (name === 'mcpManager') return manager
      if (name === 'pluginManager') return pluginManager
      if (name === 'profileContext') return { name: 'desktop' }
      if (name === 'dshHomePath') return segment => `C:/home/${segment}`
      return undefined
    },
    effect(fn) {
      const dispose = fn()
      return dispose
    },
    connection: {
      fetch: {
        register(route) {
          if (routes.some(existing => existing.path === route.path)) {
            throw new Error(`connection: exact Fetch route "${route.path}" is already registered`)
          }
          routes.push(route)
          return () => {}
        },
      },
    },
  }
  return { ctx, routes, logs, store, manager, pluginManager, restarted, probed, pluginChanges }
}

function jsonRequest(path, body, method = 'POST') {
  return new Request('http://localhost' + path, {
    method,
    headers: { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
}

async function call(handler, request) {
  const response = await handler(request)
  const payload = await response.json()
  return { status: response.status, payload }
}

function createRuntimeHandlers() {
  const runtime = createFakeRuntime()
  const handlers = createHandlers({ ctx: runtime.ctx, dataDirectory: 'C:/home/dsh-mcp-store', logger: runtime.ctx.logger, version: '0.1.0' })
  return { ...runtime, handlers }
}

test('state reports servers, statuses, tools, and capabilities', async () => {
  const { handlers } = createRuntimeHandlers()
  const { status, payload } = await call(handlers.state, new Request('http://localhost/api/mcp-store/state'))
  assert.equal(status, 200)
  assert.equal(payload.ok, true)
  assert.equal(payload.namespace.id, 'mcp-manager')
  assert.equal(payload.namespace.revision, 2)
  assert.equal(payload.servers.length, 2)
  const context7 = payload.servers.find(server => server.name === 'context7')
  assert.equal(context7.statusKey, 'connected')
  assert.equal(context7.toolCount, 2)
  assert.equal(context7.source, 'user')
  assert.equal(context7.display.transport, 'stdio')
  const plugin = payload.servers.find(server => server.name === 'plugin-server')
  assert.equal(plugin.source, 'registered')
  assert.equal(plugin.removable, false)
  assert.equal(plugin.statusKey, 'failed:gave-up')
  assert.equal(payload.summary.connected, 1)
  assert.equal(payload.summary.failed, 1)
  assert.equal(payload.host.profile, 'desktop')
  assert.equal(payload.capabilities.mcpManager, true)
  assert.equal(payload.capabilities.tools, true)
  assert.equal(payload.toolError, undefined)
})

test('tools routes list live MCP tools by server', async () => {
  const { handlers } = createRuntimeHandlers()
  const all = await call(handlers.tools, new Request('http://localhost/api/mcp-store/tools'))
  assert.equal(all.payload.ok, true)
  assert.equal(all.payload.tools.context7.length, 2)
  assert.equal(all.payload.tools['plugin-server'].length, 0)
  const one = await call(handlers.tools, new Request('http://localhost/api/mcp-store/tools?name=context7'))
  assert.deepEqual(one.payload.tools.map(tool => tool.rawName), ['get-docs', 'resolve-library-id'])
  const single = await call(handlers.tool, new Request('http://localhost/api/mcp-store/tool?name=context7&tool=resolve-library-id'))
  assert.equal(single.payload.tool.name, 'mcp__context7__resolve-library-id')
  const missing = await call(handlers.tool, new Request('http://localhost/api/mcp-store/tool?name=context7&tool=nope'))
  assert.equal(missing.status, 404)
  assert.equal(missing.payload.error.code, 'unknown-tool')
})

test('state accepts the legacy schemas() registry API', async () => {
  const runtime = createFakeRuntime()
  runtime.ctx.tools = {
    schemas() {
      return [
        { name: 'mcp__context7__resolve-library-id', description: 'Resolve a library id', parameters: { type: 'object' } },
        { name: 'mcp__context7__get-docs', description: 'Fetch docs', parameters: { type: 'object' } },
      ]
    },
  }
  const handlers = createHandlers({ ctx: runtime.ctx, dataDirectory: 'C:/home/dsh-mcp-store', logger: runtime.ctx.logger, version: '0.1.0' })
  const state = await call(handlers.state, new Request('http://localhost/api/mcp-store/state'))
  assert.equal(state.payload.capabilities.tools, true)
  assert.equal(state.payload.toolError, undefined)
  assert.equal(state.payload.servers.find(server => server.name === 'context7').toolCount, 2)
  const one = await call(handlers.tools, new Request('http://localhost/api/mcp-store/tools?name=context7'))
  assert.deepEqual(one.payload.tools.map(tool => tool.rawName), ['get-docs', 'resolve-library-id'])
})

test('a missing tool registry reports an error and keeps the manager tool count', async () => {
  const runtime = createFakeRuntime()
  runtime.ctx.tools = {}
  const handlers = createHandlers({ ctx: runtime.ctx, dataDirectory: 'C:/home/dsh-mcp-store', logger: runtime.ctx.logger, version: '0.1.0' })
  const state = await call(handlers.state, new Request('http://localhost/api/mcp-store/state'))
  assert.equal(state.payload.capabilities.tools, false)
  assert.equal(state.payload.toolError, 'the Host tool registry is unavailable')
  assert.equal(state.payload.servers.find(server => server.name === 'context7').toolCount, 2)
  const one = await call(handlers.tools, new Request('http://localhost/api/mcp-store/tools?name=context7'))
  assert.deepEqual(one.payload.tools, [])
  assert.equal(one.payload.error, 'the Host tool registry is unavailable')
})

test('a throwing tool registry surfaces its message through the tools route', async () => {
  const runtime = createFakeRuntime()
  runtime.ctx.tools = {
    getAll() {
      const error = new Error('The selected tool registry is unavailable.')
      error.code = 'TOOL_REGISTRY_UNAVAILABLE'
      throw error
    },
  }
  const handlers = createHandlers({ ctx: runtime.ctx, dataDirectory: 'C:/home/dsh-mcp-store', logger: runtime.ctx.logger, version: '0.1.0' })
  const state = await call(handlers.state, new Request('http://localhost/api/mcp-store/state'))
  assert.equal(state.payload.toolError, 'The selected tool registry is unavailable.')
  assert.equal(state.payload.servers.find(server => server.name === 'context7').toolCount, 2)
  const one = await call(handlers.tools, new Request('http://localhost/api/mcp-store/tools?name=context7'))
  assert.equal(one.payload.error, 'The selected tool registry is unavailable.')
})

test('creates, updates, disables, and deletes a configured server', async () => {
  const { handlers, store } = createRuntimeHandlers()
  const created = await call(handlers.servers, jsonRequest('/api/mcp-manager/servers', {
    action: 'create', name: 'demo', expectedRevision: 2,
    entry: { transport: 'stdio', command: 'npx', args: ['-y', 'demo-mcp'], env: { TOKEN: 'abc' }, enabled: true },
  }))
  assert.equal(created.status, 200)
  assert.equal(created.payload.ok, true)
  assert.equal(created.payload.changed, true)
  assert.equal(store.userServers.demo.command, 'npx')
  assert.deepEqual(store.userServers.demo.args, ['-y', 'demo-mcp'])
  assert.deepEqual(store.userServers.demo.env, { TOKEN: 'abc' })
  const state = created.payload.state
  assert.equal(state.servers.find(server => server.name === 'demo').source, 'user')

  const disabled = await call(handlers.servers, jsonRequest('/api/mcp-manager/servers', {
    action: 'enabled', name: 'demo', enabled: false, expectedRevision: state.namespace.revision,
  }))
  assert.equal(disabled.payload.ok, true)
  assert.equal(store.userServers.demo.enabled, false)

  const deleted = await call(handlers.servers, jsonRequest('/api/mcp-manager/servers', {
    action: 'delete', name: 'demo', expectedRevision: disabled.payload.state.namespace.revision,
  }))
  assert.equal(deleted.payload.ok, true)
  assert.equal(Object.hasOwn(store.userServers, 'demo'), false)
})

test('refuses invalid entries and stale revisions', async () => {
  const { handlers } = createRuntimeHandlers()
  const invalid = await call(handlers.servers, jsonRequest('/api/mcp-manager/servers', {
    action: 'create', name: 'broken', entry: { transport: 'stdio' },
  }))
  assert.equal(invalid.status, 400)
  assert.equal(invalid.payload.error.code, 'invalid-entry')
  assert.match(invalid.payload.error.message, /requires "command"/)

  const conflict = await call(handlers.servers, jsonRequest('/api/mcp-manager/servers', {
    action: 'create', name: 'demo', expectedRevision: 1, entry: { transport: 'stdio', command: 'npx' },
  }))
  assert.equal(conflict.status, 409)
  assert.equal(conflict.payload.error.code, 'conflict')
  assert.equal(conflict.payload.error.detail.expected, 1)

  const duplicate = await call(handlers.servers, jsonRequest('/api/mcp-manager/servers', {
    action: 'create', name: 'context7', entry: { transport: 'stdio', command: 'npx' },
  }))
  assert.equal(duplicate.status, 400)
  assert.match(duplicate.payload.error.message, /already exists/)
})

test('probes and restarts servers through the manager service', async () => {
  const { handlers, restarted, probed } = createRuntimeHandlers()
  const restart = await call(handlers.restart, jsonRequest('/api/mcp-manager/servers/restart', { name: 'context7' }))
  assert.equal(restart.payload.ok, true)
  assert.deepEqual(restarted, ['context7'])
  const probe = await call(handlers.probe, jsonRequest('/api/mcp-manager/servers/probe', { name: 'context7' }))
  assert.equal(probe.payload.result.ok, true)
  assert.deepEqual(probed, ['context7'])
  const unknown = await call(handlers.restart, jsonRequest('/api/mcp-manager/servers/restart', { name: 'bad name' }))
  assert.equal(unknown.status, 400)
})

test('reads and writes the server configuration document', async () => {
  const { handlers } = createRuntimeHandlers()
  const read = await call(handlers.configRead, new Request('http://localhost/api/mcp-store/config'))
  assert.equal(read.payload.ok, true)
  assert.match(read.payload.yaml, /servers:/)
  assert.match(read.payload.yaml, /context7:/)
  assert.equal(read.payload.namespace.configPath, 'C:/profile/cordis.patch.yml')

  const next = [
    'servers:',
    '  context7:',
    '    transport: stdio',
    '    command: npx',
    '    args: [-y, "@upstash/context7-mcp"]',
    '  web:',
    '    transport: streamable-http',
    '    url: https://example.com/mcp',
    '    enabled: true',
  ].join('\n')
  const write = await call(handlers.configWrite, jsonRequest('/api/mcp-manager/config', { yaml: next, expectedRevision: 2 }))
  assert.equal(write.status, 200)
  assert.equal(write.payload.ok, true)
  assert.equal(write.payload.changed, true)
  assert.match(write.payload.yaml, /web:/)
  assert.equal(write.payload.state.servers.some(server => server.name === 'web'), true)

  const noChange = await call(handlers.configWrite, jsonRequest('/api/mcp-manager/config', { yaml: write.payload.yaml, expectedRevision: write.payload.configuration.namespace.revision }))
  assert.equal(noChange.payload.changed, false)

  const broken = await call(handlers.configWrite, jsonRequest('/api/mcp-manager/config', { yaml: 'servers:\n  bad name:\n    transport: stdio\n    command: npx\n' }))
  assert.equal(broken.status, 400)
  assert.equal(broken.payload.error.code, 'invalid-entry')
})

test('reports plugins, toggles bundles, and drops unaddressable rows', async () => {
  const { handlers } = createRuntimeHandlers()
  const inventory = await call(handlers.plugins, new Request('http://localhost/api/mcp-store/plugins'))
  assert.equal(inventory.payload.available, true)
  assert.equal(inventory.payload.plugins.length, 2)
  assert.equal(inventory.payload.plugins[0].patchId, 'dsh-mcp-store')
  assert.equal(inventory.payload.plugins[1].readOnlyReason, 'unaddressable')
  assert.equal(inventory.payload.plugins[0].entryId, 'include:dsh-mcp-store')
  assert.equal(inventory.payload.bundles[0].rows[0].entryId, 'include:dsh-mcp-store')
  assert.equal(inventory.payload.summary.active, 1)

  const bundle = await call(handlers.pluginChange, jsonRequest('/api/mcp-manager/plugins', { action: 'bundle', target: 'dsh-mcp-store', enabled: false }))
  assert.equal(bundle.payload.ok, true)
  assert.equal(bundle.payload.result.application, 'applied')
  const row = await call(handlers.pluginChange, jsonRequest('/api/mcp-manager/plugins', { action: 'plugin', target: 'include:dsh-mcp-store', enabled: true }))
  assert.equal(row.payload.result.application, 'restart-required')
  assert.equal(row.payload.result.target, 'include:dsh-mcp-store')
  const invalid = await call(handlers.pluginChange, jsonRequest('/api/mcp-manager/plugins', { action: 'nope', target: 'x', enabled: true }))
  assert.equal(invalid.status, 400)
})

test('plugin row changes normalize a legacy patch id to its Loader entry id', async () => {
  const { handlers, pluginChanges } = createRuntimeHandlers()
  const byEntry = await call(handlers.pluginChange, jsonRequest('/api/mcp-store/plugins', { action: 'plugin', target: 'include:dsh-mcp-store', enabled: false }))
  assert.equal(byEntry.payload.ok, true)
  assert.equal(byEntry.payload.result.target, 'include:dsh-mcp-store')
  const byPatch = await call(handlers.pluginChange, jsonRequest('/api/mcp-store/plugins', { action: 'plugin', target: 'dsh-mcp-store', enabled: true }))
  assert.equal(byPatch.payload.ok, true)
  assert.equal(byPatch.payload.result.target, 'include:dsh-mcp-store')
  assert.deepEqual(pluginChanges, [
    { id: 'include:dsh-mcp-store', enabled: false },
    { id: 'include:dsh-mcp-store', enabled: true },
  ])
})

test('lists market sources and curated market results', async () => {
  const { handlers } = createRuntimeHandlers()
  const sources = await call(handlers.sources, new Request('http://localhost/api/mcp-store/market/sources'))
  assert.equal(sources.payload.ok, true)
  assert.equal(sources.payload.default, 'modelscope')
  assert.ok(sources.payload.sources.some(source => source.id === 'modelscope'))
  assert.equal(sources.payload.local.exists, false)

  const curated = await call(handlers.search, new Request('http://localhost/api/mcp-store/market/search?source=curated&q=地图'))
  assert.equal(curated.payload.ok, true)
  assert.ok(curated.payload.items.length >= 1)
  assert.ok(curated.payload.items.every(item => item.source === 'curated'))

  const detail = await call(handlers.detail, jsonRequest('/api/mcp-manager/market/detail', { source: 'curated', id: 'amap-maps' }))
  assert.equal(detail.payload.ok, true)
  assert.equal(detail.payload.install.supported, true)
  assert.equal(detail.payload.install.transport, 'stdio')

  const unknown = await call(handlers.detail, jsonRequest('/api/mcp-manager/market/detail', { source: 'curated', id: 'missing' }))
  assert.equal(unknown.status, 404)
})

test('installs a curated market entry into the MCP configuration', async () => {
  const { handlers, store } = createRuntimeHandlers()
  const install = await call(handlers.install, jsonRequest('/api/mcp-store/market/install', {
    source: 'curated',
    id: 'amap-maps',
    name: 'amap',
    env: { AMAP_MAPS_API_KEY: 'test-key' },
    expectedRevision: 2,
  }))
  assert.equal(install.status, 200)
  assert.equal(install.payload.ok, true)
  assert.equal(install.payload.installed, 'amap')
  assert.equal(store.userServers.amap.transport, 'stdio')
  assert.equal(store.userServers.amap.command, 'npx')
  assert.deepEqual(store.userServers.amap.env, { AMAP_MAPS_API_KEY: 'test-key' })
  const notInstallable = await call(handlers.install, jsonRequest('/api/mcp-store/market/install', { source: 'curated', id: 'modelscope-mcp' }))
  assert.equal(notInstallable.status, 400)
  assert.equal(notInstallable.payload.error.code, 'market-not-installable')
})

test('searches ModelScope through the API route and degrades to curated results', async () => {
  const { handlers } = createRuntimeHandlers()
  const original = globalThis.fetch
  try {
    let calls = 0
    globalThis.fetch = async () => {
      calls += 1
      return {
        ok: true,
        status: 200,
        async text() {
          return JSON.stringify({
            success: true,
            data: {
              mcp_server_list: [{ id: '@amap/amap-maps', name: '高德地图', description: '地图', publisher: '@amap', categories: ['location-services'] }],
              total_count: 1,
            },
          })
        },
      }
    }
    const result = await call(handlers.search, new Request('http://localhost/api/mcp-store/market/search?source=modelscope&q=route-test-maps'))
    assert.equal(result.payload.ok, true)
    assert.equal(result.payload.degraded, undefined)
    assert.equal(result.payload.items[0].id, '@amap/amap-maps')
    assert.equal(calls, 1)

    globalThis.fetch = async () => {
      throw new Error('network down')
    }
    const degraded = await call(handlers.search, new Request('http://localhost/api/mcp-store/market/search?source=modelscope&q=degraded-test'))
    assert.equal(degraded.payload.ok, true)
    assert.equal(degraded.payload.degraded, true)
    assert.ok(degraded.payload.items.length > 0)
  } finally {
    globalThis.fetch = original
  }
})

test('merges routes that share a path and dispatches GET and POST separately', async () => {
  const runtime = createFakeRuntime()
  const handlers = createHandlers({ ctx: runtime.ctx, dataDirectory: 'C:/home/dsh-mcp-store', logger: runtime.ctx.logger, version: '0.1.0' })
  registerRoutes(runtime.ctx, handlers, runtime.ctx.logger)
  const route = runtime.routes.find(candidate => candidate.path === '/api/mcp-store/config')
  assert.ok(route !== undefined)
  assert.deepEqual([...route.methods].sort(), ['GET', 'HEAD', 'POST'])

  const read = await route.fetch(new Request('http://localhost/api/mcp-store/config', { method: 'GET' }))
  assert.equal(read.status, 200)
  const readPayload = await read.json()
  assert.equal(readPayload.namespace.id, 'mcp-manager')
  assert.equal(readPayload.servers.context7.command, 'npx')

  const write = await route.fetch(new Request('http://localhost/api/mcp-store/config', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ yaml: 'servers: [', expectedRevision: 2 }),
  }))
  assert.equal(write.status, 400)
  const writePayload = await write.json()
  assert.equal(writePayload.ok, false)
  assert.equal(writePayload.error.code, 'invalid-yaml')

  const plugins = runtime.routes.find(candidate => candidate.path === '/api/mcp-store/plugins')
  assert.ok(plugins !== undefined)
  assert.deepEqual([...plugins.methods].sort(), ['GET', 'HEAD', 'POST'])
})

test('registers every route through the connection service', () => {
  const runtime = createFakeRuntime()
  const handlers = createHandlers({ ctx: runtime.ctx, dataDirectory: 'C:/home/dsh-mcp-store', logger: runtime.ctx.logger, version: '0.1.0' })
  const disposers = []
  runtime.ctx.effect = fn => {
    const dispose = fn()
    disposers.push(dispose)
    return dispose
  }
  const effect = registerRoutes(runtime.ctx, handlers, runtime.ctx.logger)
  assert.equal(runtime.routes.length, 12)
  assert.equal(new Set(runtime.routes.map(route => route.path)).size, 12)
  assert.deepEqual([...runtime.routes.find(route => route.path === '/api/mcp-store/config').methods].sort(), ['GET', 'HEAD', 'POST'])
  assert.deepEqual([...runtime.routes.find(route => route.path === '/api/mcp-store/plugins').methods].sort(), ['GET', 'HEAD', 'POST'])
  assert.ok(runtime.routes.some(route => route.path === '/api/mcp-store/state'))
  assert.ok(runtime.routes.some(route => route.path === '/api/mcp-store/market/install'))
  assert.ok(runtime.routes.every(route => route.requestBody === 'buffered'))
  assert.ok(runtime.logs.some(line => line.includes('12/12 API routes registered')))
  assert.ok(!runtime.logs.some(line => line.includes('cannot register')))
  assert.equal(typeof effect, 'function')
  for (const dispose of disposers.reverse()) {
    try { dispose() } catch { /* best effort */ }
  }
})

test('normalizeEntry keeps reconnect and budgets for the form round-trip', () => {
  const entry = normalizeEntry({
    transport: 'stdio', command: 'npx', args: ['-y', 'pkg'], reconnect: { maxAttempts: 4, initialDelayMs: 500 }, toolCallTimeoutMs: 1000, closeTimeoutMs: 2000,
  })
  assert.deepEqual(entry.reconnect, { maxAttempts: 4, initialDelayMs: 500 })
  assert.equal(entry.toolCallTimeoutMs, 1000)
  assert.equal(entry.closeTimeoutMs, 2000)
})
