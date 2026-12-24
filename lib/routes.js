/**
 * Browser-facing JSON API for the dsh-mcp-store sidebar console.
 *
 * All routes are registered on the Host's connection fetch registry, so the
 * browser's authenticated same-origin request reaches them. Reads project the
 * shipped MCP manager, settings, plugin manager, tool registry, and market
 * adapters; writes go through the Host settings service (the same path the
 * built-in configuration surfaces use).
 */

import { ApiError, guarded, ok, readJsonBody, requireString, queryParam, queryInteger } from './http.js'
import {
  applyServerConfig,
  buildState,
  editServer,
  readConfiguration,
  readServerTools,
  resolveMcpNamespace,
  DEFAULT_NAMESPACE,
} from './state.js'
import { changePluginEnablement, readPluginInventory } from './plugins.js'
import { formatServerConfig, parseServerConfig, YamlError } from './yaml.js'
import { EntryError, SERVER_NAME_PATTERN, suggestServerName } from './entries.js'
import {
  buildInstallEntry,
  curatedItems,
  DEFAULT_SOURCE,
  LOCAL_SOURCE,
  marketDetail,
  marketSources,
  pageItems,
  readLocalIndex,
} from './market.js'
import { deployModelScopeServer, MODEL_SCOPE_SOURCE_ID, modelScopeDetail, searchModelScope } from './modelscope.js'

/** Convert a service refusal into the API error taxonomy. */
function mapServiceError(error) {
  if (error instanceof ApiError) return error
  if (error instanceof EntryError) return new ApiError('invalid-entry', error.message, { status: 400 })
  if (error instanceof YamlError) return new ApiError('invalid-yaml', error.message, { status: 400 })
  const code = error && typeof error === 'object' && typeof error.code === 'string' ? error.code : ''
  const message = error instanceof Error ? error.message : String(error)
  if (code === 'SETTINGS_CONFLICT') {
    return new ApiError('conflict', message, { status: 409, detail: { expected: error.expected, actual: error.actual } })
  }
  if (/unknown server/i.test(message)) return new ApiError('unknown-server', message, { status: 404 })
  if (/cleanup .* incomplete|is changing/i.test(message)) return new ApiError('busy', message, { status: 409 })
  if (/manager is disposed/i.test(message)) return new ApiError('unavailable', message, { status: 503 })
  return error
}

/** Resolve the optional MCP manager service. */
function managerOf(ctx) {
  try {
    return ctx.get('mcpManager')
  } catch {
    return undefined
  }
}

/** Require a server name from a request body. */
function bodyServerName(body) {
  const name = requireString(body, 'name', 32)
  if (!SERVER_NAME_PATTERN.test(name)) throw new ApiError('invalid-name', 'server name must match [A-Za-z0-9_-]{1,32}')
  return name
}

/**
 * Create the route handlers for one Host context.
 * @param {object} deps handler dependencies.
 * @param {import('@deepseek-ai/cordis').Context} deps.ctx Host context.
 * @param {string} deps.dataDirectory plugin data directory for local market indexes.
 * @param {object} deps.logger plugin logger.
 * @param {string} [deps.version] plugin version for display.
 * @returns {Record<string, (request: Request) => Promise<Response>>} handlers by route name.
 */
export function createHandlers({ ctx, dataDirectory, logger, version }) {
  const stateHandler = guarded(async () => ok(buildState(ctx, { version, logger })), logger)

  const toolsHandler = guarded(async request => {
    const name = queryParam(request.url, 'name', 32)
    if (name === undefined) {
      const state = buildState(ctx, { version, logger })
      const tools = {}
      const errors = {}
      for (const server of state.servers) {
        const result = readServerTools(ctx, server.name)
        tools[server.name] = result.tools
        if (result.error !== undefined) errors[server.name] = result.error
      }
      return ok({ tools, ...Object.keys(errors).length === 0 ? {} : { errors } })
    }
    if (!SERVER_NAME_PATTERN.test(name)) throw new ApiError('invalid-name', 'server name must match [A-Za-z0-9_-]{1,32}')
    const result = readServerTools(ctx, name)
    return ok({ server: name, tools: result.tools, ...result.error === undefined ? {} : { error: result.error } })
  })

  const toolHandler = guarded(async request => {
    const name = queryParam(request.url, 'name', 32)
    if (name === undefined) throw new ApiError('invalid-query', 'the "name" query parameter is required')
    if (!SERVER_NAME_PATTERN.test(name)) throw new ApiError('invalid-name', 'server name must match [A-Za-z0-9_-]{1,32}')
    const result = readServerTools(ctx, name)
    const raw = queryParam(request.url, 'tool', 256)
    const tool = raw === undefined ? undefined : result.tools.find(candidate => candidate.rawName === raw || candidate.name === raw)
    if (raw !== undefined && tool === undefined) throw new ApiError('unknown-tool', `no live tool "${raw}" for server "${name}"`, { status: 404 })
    return ok({ server: name, tool })
  })

  const serversHandler = guarded(async request => {
    const body = await readJsonBody(request, 256 * 1024)
    const action = requireString(body, 'action', 32)
    const result = await editServer(ctx, {
      action,
      name: bodyServerName(body),
      entry: body.entry,
      enabled: body.enabled === true,
      expectedRevision: typeof body.expectedRevision === 'number' ? body.expectedRevision : undefined,
    }).catch(error => { throw mapServiceError(error) })
    return ok({ changed: result.changed, notes: result.notes, configuration: result.configuration, state: buildState(ctx, { version, logger }) })
  })

  const restartHandler = guarded(async request => {
    const manager = managerOf(ctx)
    if (manager === undefined || typeof manager.restart !== 'function') throw new ApiError('unavailable', 'the MCP manager service is absent', { status: 503 })
    const body = await readJsonBody(request, 64 * 1024)
    const name = bodyServerName(body)
    await manager.restart(name)
    return ok({ restarted: name, state: buildState(ctx, { version, logger }) })
  })

  const probeHandler = guarded(async request => {
    const manager = managerOf(ctx)
    if (manager === undefined || typeof manager.probe !== 'function') throw new ApiError('unavailable', 'the MCP manager service is absent', { status: 503 })
    const body = await readJsonBody(request, 64 * 1024)
    const name = bodyServerName(body)
    const timeoutMs = typeof body.timeoutMs === 'number' && Number.isFinite(body.timeoutMs)
      ? Math.min(Math.max(Math.trunc(body.timeoutMs), 1000), 120_000)
      : 20_000
    const result = await manager.probe(name, { timeoutMs })
    return ok({ server: name, result })
  })

  const configReadHandler = guarded(async () => {
    const configuration = readConfiguration(ctx)
    if (configuration.ok !== true) {
      throw new ApiError(configuration.code ?? 'configuration-unavailable', configuration.error ?? 'the MCP configuration is unavailable', { status: 503 })
    }
    return ok({ ...configuration, yaml: formatServerConfig(configuration.servers) })
  })

  const configWriteHandler = guarded(async request => {
    const body = await readJsonBody(request, 1024 * 1024)
    const expectedRevision = typeof body.expectedRevision === 'number' ? body.expectedRevision : undefined
    let desired
    if (typeof body.yaml === 'string') {
      try {
        desired = parseServerConfig(body.yaml)
      } catch (error) {
        throw mapServiceError(error)
      }
    } else if (body.servers !== undefined) {
      desired = body.servers
    } else {
      throw new ApiError('invalid-request', 'provide either "yaml" or "servers"')
    }
    const result = await applyServerConfig(ctx, desired, expectedRevision)
      .catch(error => { throw mapServiceError(error) })
    const configuration = readConfiguration(ctx)
    return ok({
      changed: result.changed,
      notes: result.notes,
      configuration,
      yaml: configuration.ok === true ? formatServerConfig(configuration.servers) : '',
      state: buildState(ctx, { version, logger }),
    })
  })

  const pluginsHandler = guarded(async () => {
    const inventory = await readPluginInventory(ctx)
    return ok(inventory)
  })

  const pluginChangeHandler = guarded(async request => {
    const body = await readJsonBody(request, 64 * 1024)
    const action = requireString(body, 'action', 32)
    if (action !== 'bundle' && action !== 'plugin') throw new ApiError('invalid-request', '"action" must be "bundle" or "plugin"')
    const target = requireString(body, 'target', 256)
    if (typeof body.enabled !== 'boolean') throw new ApiError('invalid-request', '"enabled" must be a boolean')
    const result = await changePluginEnablement(ctx, { action, target, enabled: body.enabled })
      .catch(error => { throw mapServiceError(error) })
    const inventory = await readPluginInventory(ctx)
    return ok({ result, inventory })
  })

  const sourcesHandler = guarded(async () => {
    let local = { exists: false, path: null }
    try {
      const index = await readLocalIndex(dataDirectory)
      local = { exists: index.exists, path: index.path, count: index.items.length }
    } catch (error) {
      local = { exists: true, path: null, error: error instanceof Error ? error.message : String(error) }
    }
    return ok({ sources: marketSources(), default: DEFAULT_SOURCE, local })
  })

  const searchHandler = guarded(async request => {
    const source = queryParam(request.url, 'source', 32) ?? DEFAULT_SOURCE
    const query = queryParam(request.url, 'q', 128)
    const page = queryInteger(request.url, 'page', 1, 1, 1000)
    const pageSize = queryInteger(request.url, 'pageSize', 20, 1, 50)
    const category = queryParam(request.url, 'category', 64)
    const language = queryParam(request.url, 'language', 32) ?? 'zh-CN'
    const paging = { query, page, pageSize, category }
    if (source === 'curated') {
      const paged = pageItems(curatedItems(), paging)
      return ok({ source, ...paged, attribution: null })
    }
    if (source === LOCAL_SOURCE) {
      const index = await readLocalIndex(dataDirectory)
      const paged = pageItems(index.items, paging)
      return ok({ source, ...paged, localPath: index.path, attribution: null })
    }
    if (source === MODEL_SCOPE_SOURCE_ID) {
      try {
        const result = await searchModelScope({ query, page, pageSize, category, language })
        return ok({ source, ...result, attribution: { zh: '数据来源：ModelScope 魔搭社区（modelscope.cn）', en: 'Data: ModelScope community (modelscope.cn)' } })
      } catch (error) {
        const code = error && typeof error.code === 'string' ? error.code : 'market-unavailable'
        const message = error instanceof Error ? error.message : String(error)
        logger?.warn?.(`[dsh-mcp-store] ModelScope MCP search failed: ${message}`)
        if (code === 'market-limit') {
          // A paging bound is not an outage: answer the error without
          // substituting unrelated curated results.
          return ok({ source, items: [], total: 0, page, pageSize, hasMore: false, error: { code, message } })
        }
        let fallback = pageItems(curatedItems(), paging)
        // A query with no curated match still shows the fallback catalog next
        // to the degraded banner rather than an empty page.
        if (fallback.items.length === 0) fallback = pageItems(curatedItems(), { ...paging, query: undefined })
        return ok({
          source,
          ...fallback,
          degraded: true,
          error: { code, message },
        })
      }
    }
    throw new ApiError('unknown-source', `unknown market source "${source}"`, { status: 404 })
  })

  const detailHandler = guarded(async request => {
    const body = await readJsonBody(request, 64 * 1024)
    const source = typeof body.source === 'string' && body.source.trim() !== '' ? body.source.trim() : DEFAULT_SOURCE
    const id = requireString(body, 'id', 512)
    const language = typeof body.language === 'string' ? body.language : 'zh-CN'
    const token = typeof body.token === 'string' ? body.token.trim() : ''
    let item
    if (source === 'curated') item = curatedItems().find(candidate => candidate.id === id)
    else if (source === LOCAL_SOURCE) item = (await readLocalIndex(dataDirectory)).items.find(candidate => candidate.id === id)
    else if (source === MODEL_SCOPE_SOURCE_ID) item = await modelScopeDetail(id, { language, token })
    else throw new ApiError('unknown-source', `unknown market source "${source}"`, { status: 404 })
    if (item === undefined || item === null) throw new ApiError('unknown-item', `no market item "${id}" in source "${source}"`, { status: 404 })
    return ok({ source, ...marketDetail(item) })
  })

  const installHandler = guarded(async request => {
    const body = await readJsonBody(request, 256 * 1024)
    const source = requireString(body, 'source', 32)
    const id = requireString(body, 'id', 512)
    const token = typeof body.token === 'string' ? body.token.trim() : ''
    let item
    if (source === 'curated') item = curatedItems().find(candidate => candidate.id === id)
    else if (source === LOCAL_SOURCE) item = (await readLocalIndex(dataDirectory)).items.find(candidate => candidate.id === id)
    else if (source === MODEL_SCOPE_SOURCE_ID) item = await modelScopeDetail(id, { language: 'zh-CN', token })
    else throw new ApiError('unknown-source', `unknown market source "${source}"`, { status: 404 })
    if (item === undefined || item === null) throw new ApiError('unknown-item', `no market item "${id}"`, { status: 404 })
    const envInput = body.env !== null && typeof body.env === 'object' && !Array.isArray(body.env) ? body.env : {}
    const headerInput = body.headers !== null && typeof body.headers === 'object' && !Array.isArray(body.headers) ? body.headers : {}
    if (item.unsupportedSse === true) {
      throw new ApiError('market-unsupported-transport', 'this market entry only publishes an SSE configuration; DSH MCP clients support stdio and streamable-http', { status: 400 })
    }
    let entry = buildInstallEntry(item, { env: envInput, headers: headerInput })
    let deployed = false
    if (entry === null && item.requiresDeploy === true && item.vendor === 'modelscope') {
      // A hosted plaza service has no static command: deploy it under the
      // caller's ModelScope account and connect the returned endpoint.
      try {
        const deployment = await deployModelScopeServer(item.id, { token, env: envInput })
        entry = { transport: 'streamable-http', url: deployment.url, enabled: true, startupTimeoutMs: 30000 }
        deployed = true
      } catch (error) {
        throw new ApiError('market-deploy', error instanceof Error ? error.message : String(error), { status: 502 })
      }
    }
    if (entry === null) throw new ApiError('market-not-installable', 'this market entry does not declare an MCP install command or endpoint', { status: 400 })
    const requestedName = typeof body.name === 'string' && body.name.trim() !== '' ? body.name.trim() : suggestServerName(item.nameText || item.id)
    const existing = readConfiguration(ctx)
    if (existing.ok === false) throw new ApiError('configuration-unavailable', existing.error, { status: 503 })
    const action = Object.hasOwn(existing.servers, requestedName) ? 'update' : 'create'
    const result = await editServer(ctx, {
      action,
      name: requestedName,
      entry,
      expectedRevision: typeof body.expectedRevision === 'number' ? body.expectedRevision : undefined,
    }).catch(error => { throw mapServiceError(error) })
    return ok({
      installed: requestedName,
      action,
      deployed,
      entry,
      notes: result.notes,
      configuration: result.configuration,
      state: buildState(ctx, { version, logger }),
    })
  })

  return {
    state: stateHandler,
    tools: toolsHandler,
    tool: toolHandler,
    servers: serversHandler,
    restart: restartHandler,
    probe: probeHandler,
    configRead: configReadHandler,
    configWrite: configWriteHandler,
    plugins: pluginsHandler,
    pluginChange: pluginChangeHandler,
    sources: sourcesHandler,
    search: searchHandler,
    detail: detailHandler,
    install: installHandler,
  }
}

/**
 * Register every route on the Host connection service.
 * @param {import('@deepseek-ai/cordis').Context} ctx Host context providing `connection`.
 * @param {ReturnType<typeof createHandlers>} handlers route handlers.
 * @param {{ warn?: Function, info?: Function }} logger plugin logger.
 * @returns {{ registered: number, failed: Array<{ path: string, message: string }> }} registration facts.
 */
export function registerRoutes(ctx, handlers, logger) {
  const base = '/api/mcp-store'
  const get = (path, fetch) => ({ path, methods: ['GET', 'HEAD'], requestBody: 'buffered', fetch })
  const post = (path, fetch) => ({ path, methods: ['POST'], requestBody: 'buffered', fetch })
  const routes = [
    get(`${base}/state`, handlers.state),
    get(`${base}/tools`, handlers.tools),
    get(`${base}/tool`, handlers.tool),
    post(`${base}/servers`, handlers.servers),
    post(`${base}/servers/restart`, handlers.restart),
    post(`${base}/servers/probe`, handlers.probe),
    get(`${base}/config`, handlers.configRead),
    post(`${base}/config`, handlers.configWrite),
    get(`${base}/plugins`, handlers.plugins),
    post(`${base}/plugins`, handlers.pluginChange),
    get(`${base}/market/sources`, handlers.sources),
    get(`${base}/market/search`, handlers.search),
    post(`${base}/market/detail`, handlers.detail),
    post(`${base}/market/install`, handlers.install),
  ]

  // DSH 0.3 keeps exact Fetch routes in a path-keyed map and refuses a second
  // registration for the same path. Merge the GET/HEAD and POST handlers of
  // `/config` and `/plugins` into one route per path, dispatching on method.
  const groups = new Map()
  for (const route of routes) {
    const existing = groups.get(route.path)
    if (existing === undefined) {
      groups.set(route.path, {
        path: route.path,
        methods: [...route.methods],
        requestBody: route.requestBody,
        handlers: [{ methods: route.methods, fetch: route.fetch }],
      })
      continue
    }
    if (existing.requestBody !== route.requestBody) {
      throw new Error(`dsh-mcp-store: conflicting request body modes for ${route.path}`)
    }
    for (const method of route.methods) {
      if (!existing.methods.includes(method)) existing.methods.push(method)
    }
    existing.handlers.push({ methods: route.methods, fetch: route.fetch })
  }
  const registrations = [...groups.values()].map(group => ({
    path: group.path,
    methods: group.methods,
    requestBody: group.requestBody,
    fetch: request => {
      const entry = group.handlers.find(candidate => candidate.methods.includes(request.method))
      return entry === undefined
        ? Promise.resolve(new Response('method not allowed', { status: 405 }))
        : entry.fetch(request)
    },
  }))

  return ctx.effect(() => {
    const disposers = []
    const failed = []
    for (const route of registrations) {
      try {
        const registration = ctx.connection.fetch.register(route)
        const dispose = typeof registration === 'function'
          ? registration
          : registration !== null && typeof registration === 'object' && typeof registration.dispose === 'function'
            ? () => registration.dispose()
            : null
        if (dispose !== null) disposers.push(dispose)
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        failed.push({ path: route.path, message })
        logger?.warn?.(`[dsh-mcp-store] cannot register ${route.path}: ${message}`)
      }
    }
    logger?.info?.(`[dsh-mcp-store] ${String(disposers.length)}/${String(registrations.length)} API routes registered`)
    return () => {
      for (const dispose of disposers) {
        try {
          Promise.resolve(dispose()).catch(() => {})
        } catch {
          // registration cleanup is best effort
        }
      }
    }
  }, 'dsh-mcp-store: API routes')
}

export { DEFAULT_NAMESPACE }
