/**
 * ModelScope (魔搭) MCP hub adapter.
 *
 * ModelScope is Alibaba's open-source model community; its MCP plaza exposes a
 * public OpenAPI under `https://modelscope.cn/openapi/v1/mcp/servers`:
 *
 *  - search: `PUT /mcp/servers` with `{ search, page_number, page_size }`,
 *    answered as `{ success, data: { mcp_server_list, total_count } }`;
 *  - detail: `GET /mcp/servers/{id}` (optional `?get_operational_url=true`),
 *    answered with a server record whose `server_config` holds the installable
 *    command/endpoint and whose `parameters` holds the required env schema;
 *  - deploy: `POST /mcp/servers/{id}/deploy` with `{ transport_type }` under a
 *    user's ModelScope token, for services that must be hosted before use.
 *
 * No ModelScope token is needed to search or to read public details. A token is
 * only used for a private detail read or a hosted deployment, is supplied by
 * the user per request, and is never persisted by this plugin.
 */

import { fetchJson, MarketError, normalizeItem, safeHttpUrl } from './market.js'

/** ModelScope MCP OpenAPI base URL. */
export const MODEL_SCOPE_BASE = 'https://modelscope.cn/openapi/v1/mcp/servers'

/** Market source id used by the search and detail routes. */
export const MODEL_SCOPE_SOURCE_ID = 'modelscope'

/** Page-size hard limit from the published ModelScope constraint. */
const MAX_PAGE_SIZE = 100

/** Normalize one `locales` entry or fall back to the flat fields. */
function localizedFrom(entry, field, fallback) {
  const locales = entry !== null && typeof entry === 'object' && entry.locales !== null && typeof entry.locales === 'object' ? entry.locales : {}
  const zh = locales.zh !== null && typeof locales.zh === 'object' ? locales.zh[field] : undefined
  const en = locales.en !== null && typeof locales.en === 'object' ? locales.en[field] : undefined
  if (typeof zh === 'string' && zh !== '') {
    return { zh: zh, en: typeof en === 'string' && en !== '' ? en : zh }
  }
  if (typeof en === 'string' && en !== '') return { zh: en, en: en }
  return typeof fallback === 'string' && fallback !== '' ? fallback : ''
}

/** Build the public plaza URL for one server id. */
function plazaUrl(id) {
  return 'https://modelscope.cn/mcp/servers/' + id.split('/').map(encodeURIComponent).join('/')
}

/** Secret-looking env names are rendered as password fields in the install dialog. */
function looksSecret(name) {
  return /key|token|secret|password|credential/i.test(name)
}

/** Normalize one search-list record into the shared market item shape. */
function normalizeSearchEntry(entry) {
  const item = normalizeItem({
    id: typeof entry.id === 'string' ? entry.id : '',
    name: localizedFrom(entry, 'name', entry.chinese_name || entry.name),
    description: localizedFrom(entry, 'description', entry.description),
    publisher: typeof entry.publisher === 'string' ? entry.publisher : '',
    homepage: typeof entry.id === 'string' ? plazaUrl(entry.id) : 'https://modelscope.cn/mcp',
    tags: [...Array.isArray(entry.categories) ? entry.categories : [], ...Array.isArray(entry.tags) ? entry.tags : []].filter(tag => typeof tag === 'string'),
    kind: 'modelscope',
  }, MODEL_SCOPE_SOURCE_ID)
  if (item === null) return null
  item.vendor = 'modelscope'
  item.hosted = entry.is_hosted === true
  item.viewCount = typeof entry.view_count === 'number' ? entry.view_count : undefined
  item.logoUrl = typeof entry.logo_url === 'string' && entry.logo_url !== '' ? safeHttpUrl(entry.logo_url) || undefined : undefined
  return item
}

/** Read the parameters map into declared env/header fields. */
function readParameters(serverConfig) {
  const parameters = serverConfig !== null && typeof serverConfig === 'object' && serverConfig.parameters !== null && typeof serverConfig.parameters === 'object'
    ? serverConfig.parameters
    : {}
  const env = []
  const headers = []
  for (const value of Object.values(parameters)) {
    if (value === null || typeof value !== 'object') continue
    const name = typeof value.name === 'string' ? value.name : ''
    if (name === '') continue
    const field = {
      name,
      required: value.required === true,
      secret: looksSecret(name),
      description: typeof value.description === 'string' ? { zh: value.description, en: value.description } : undefined,
    }
    if (value.in === 'header') headers.push(field)
    else env.push(field)
  }
  return { env, headers }
}

/** Fall back to the detail record's JSON-schema-shaped env declaration. */
function readEnvSchema(schema) {
  if (schema === null || typeof schema !== 'object') return { env: [], headers: [] }
  const required = new Set(Array.isArray(schema.required) ? schema.required.filter(name => typeof name === 'string') : [])
  const properties = schema.properties !== null && typeof schema.properties === 'object' ? schema.properties : {}
  const env = []
  for (const [name, value] of Object.entries(properties)) {
    const description = value !== null && typeof value === 'object' && typeof value.description === 'string'
      ? { zh: value.description, en: value.description }
      : undefined
    env.push({ name, required: required.has(name), secret: looksSecret(name), description })
  }
  return { env, headers: [] }
}

/** The transports this plugin can hand to the DSH MCP client. */
const SUPPORTED_CONFIG_TRANSPORTS = new Set(['stdio', 'streamable-http', 'streamable_http', 'http'])

/**
 * Find the first installable configuration among the record's `server_config`
 * entries. SSE-only records are reported so the UI can explain the refusal
 * (the DSH MCP client supports stdio and streamable-http, not SSE).
 */
function readServerConfig(serverConfig) {
  if (!Array.isArray(serverConfig) || serverConfig.length === 0) return { config: null, unsupportedSse: false }
  let unsupportedSse = false
  for (const entry of serverConfig) {
    if (entry === null || typeof entry !== 'object') continue
    const transport = typeof entry.transport === 'string' ? entry.transport.toLowerCase() : ''
    if (!SUPPORTED_CONFIG_TRANSPORTS.has(transport)) {
      if (transport === 'sse') unsupportedSse = true
      continue
    }
    if (transport === 'stdio') {
      const servers = entry.mcpServers !== null && typeof entry.mcpServers === 'object' ? entry.mcpServers : {}
      const definition = Object.values(servers).find(value => value !== null && typeof value === 'object')
      if (definition === undefined) continue
      return {
        config: {
          transport: 'stdio',
          command: typeof definition.command === 'string' ? definition.command : '',
          args: Array.isArray(definition.args) ? definition.args.filter(item => typeof item === 'string') : [],
          env: definition.env !== null && typeof definition.env === 'object' ? definition.env : {},
        },
        parametersOwner: entry,
        unsupportedSse,
      }
    }
    if (typeof entry.url === 'string' && entry.url !== '') {
      return { config: { transport: 'streamable-http', url: entry.url }, parametersOwner: entry, unsupportedSse }
    }
  }
  return { config: null, unsupportedSse }
}

/** Normalize one detail record into a market item with install facts. */
function normalizeDetailEntry(entry) {
  if (entry === null || typeof entry !== 'object') return null
  const id = typeof entry.id === 'string' ? entry.id : ''
  if (id === '') return null
  const base = normalizeItem({
    id,
    name: localizedFrom(entry, 'name', entry.chinese_name || entry.name),
    description: localizedFrom(entry, 'description', entry.description),
    publisher: typeof entry.author === 'string' ? entry.author : typeof entry.owner === 'string' ? entry.owner : '',
    repository: typeof entry.source_url === 'string' ? entry.source_url : '',
    homepage: plazaUrl(id),
    license: typeof entry.license === 'string' ? entry.license : '',
    tags: Array.isArray(entry.tags) ? entry.tags.filter(tag => typeof tag === 'string') : [],
    kind: 'modelscope',
  }, MODEL_SCOPE_SOURCE_ID)
  if (base === null) return null
  base.vendor = 'modelscope'
  base.hosted = entry.is_hosted === true
  base.verified = entry.is_verified === true
  base.logoUrl = typeof entry.logo_url === 'string' && entry.logo_url !== '' ? safeHttpUrl(entry.logo_url) || undefined : undefined
  const resolved = readServerConfig(entry.server_config)
  const config = resolved.config
  const operational = Array.isArray(entry.operational_urls) ? entry.operational_urls.filter(item => item !== null && typeof item === 'object' && typeof item.url === 'string') : []
  const streamable = operational.find(item => String(item.transport_type || '').toLowerCase().indexOf('streamable') !== -1) || operational[0]
  const declared = config !== null
    ? readParameters(resolved.parametersOwner)
    : { env: [], headers: [] }
  const envFallback = declared.env.length > 0 ? declared : readEnvSchema(entry.env_schema)
  base.env = envFallback.env
  base.headers = declared.headers
  if (config !== null) {
    base.transport = config.transport
    base.command = config.command || ''
    base.args = config.args || []
    base.url = config.url || ''
    base.installable = true
  } else if (streamable !== undefined) {
    base.transport = 'streamable-http'
    base.url = String(streamable.url)
    base.installable = true
    base.operationalUrl = base.url
  } else {
    base.installable = false
    base.unsupportedSse = resolved.unsupportedSse
    base.requiresDeploy = resolved.unsupportedSse !== true && (entry.is_hosted === true || operational.length > 0)
  }
  return base
}

/** Read the ModelScope success envelope or throw its message. */
function unwrap(body, what) {
  if (body === null || typeof body !== 'object') throw new MarketError(`ModelScope returned an unexpected ${what} response`, 'market-invalid')
  if (body.success !== true && body.success !== undefined) {
    throw new MarketError(`ModelScope refused the ${what}: ${typeof body.message === 'string' ? body.message : 'unknown error'}`, 'market-refused')
  }
  return body.data ?? {}
}

/** Search the plaza; results are cached briefly by the route layer through this module's own map. */
const searchCache = new Map()

/**
 * Search ModelScope's MCP plaza.
 * @param {{ query?: string, page?: number, pageSize?: number, category?: string }} options search options.
 * @returns {Promise<{ items: object[], total: number, page: number, pageSize: number, hasMore: boolean }>} normalized page.
 */
export async function searchModelScope(options) {
  const page = Number.isSafeInteger(options.page) && options.page > 0 ? options.page : 1
  const pageSize = Math.min(Math.max(Number.isSafeInteger(options.pageSize) ? options.pageSize : 20, 1), MAX_PAGE_SIZE)
  // The published constraint is page_number * page_size <= 100.
  if (page * pageSize > 100) {
    throw new MarketError('ModelScope limits page × pageSize to 100; choose an earlier page or a smaller page size', 'market-limit')
  }
  const body = { page_number: page, page_size: pageSize, search: typeof options.query === 'string' ? options.query.trim() : '' }
  if (typeof options.category === 'string' && options.category.trim() !== '') body.filter = { category: options.category.trim() }
  const key = JSON.stringify(body)
  const hit = searchCache.get(key)
  if (hit !== undefined && Date.now() - hit.at < 60_000) return hit.value
  let payload
  try {
    payload = await fetchJson(MODEL_SCOPE_BASE, {
      method: 'PUT',
      body,
      timeoutMs: 15_000,
    })
  } catch (error) {
    throw error instanceof MarketError ? error : new MarketError(error instanceof Error ? error.message : String(error), 'market-network')
  }
  const data = unwrap(payload, 'search')
  const list = Array.isArray(data.mcp_server_list) ? data.mcp_server_list : []
  const items = list.map(entry => normalizeSearchEntry(entry)).filter(item => item !== null)
  const total = typeof data.total_count === 'number' ? data.total_count : items.length
  const value = { items, total, page, pageSize, hasMore: page * pageSize < total }
  if (searchCache.size > 100) searchCache.clear()
  searchCache.set(key, { at: Date.now(), value })
  return value
}

/** Detail cache; a token-bearing read is never cached. */
const detailCache = new Map()

/**
 * Read one plaza server's detail, optionally authenticated for a private entry.
 * @param {string} id server id such as `@amap/amap-maps`.
 * @param {{ language?: string, token?: string }} [options] read options.
 * @returns {Promise<object|null>} normalized item, or null when the entry is gone.
 */
export async function modelScopeDetail(id, options = {}) {
  if (typeof id !== 'string' || id.trim() === '') throw new MarketError('a ModelScope server id is required', 'market-request')
  const clean = id.trim()
  const token = typeof options.token === 'string' ? options.token.trim() : ''
  if (token === '') {
    const hit = detailCache.get(clean)
    if (hit !== undefined && Date.now() - hit.at < 300_000) return hit.value
  }
  // `get_operational_url=true` requires authentication; an anonymous detail
  // read must not ask for it.
  const path = MODEL_SCOPE_BASE + '/' + clean.split('/').map(encodeURIComponent).join('/')
  const url = token === '' ? path : path + '?get_operational_url=true'
  let payload
  try {
    payload = await fetchJson(url, { timeoutMs: 15_000, headers: token === '' ? undefined : { authorization: 'Bearer ' + token } })
  } catch (error) {
    if (error && error.code === 'market-http' && /HTTP 401/.test(error.message)) {
      throw new MarketError('ModelScope requires an access token to read this MCP server; add a ModelScope token and retry', 'market-auth')
    }
    throw error
  }
  const data = unwrap(payload, 'detail request')
  const item = normalizeDetailEntry(data)
  if (item === null) return null
  if (token === '') {
    if (detailCache.size > 200) detailCache.clear()
    detailCache.set(clean, { at: Date.now(), value: item })
  }
  return item
}

/**
 * Host one plaza server under the caller's ModelScope account and return the
 * streamable-http endpoint to connect to.
 * @param {string} id server id.
 * @param {{ token: string, env?: Record<string,string> }} options deployment inputs.
 * @returns {Promise<{ url: string, transportType: string }>} the endpoint.
 */
export async function deployModelScopeServer(id, options) {
  const token = typeof options.token === 'string' ? options.token.trim() : ''
  if (token === '') throw new MarketError('a ModelScope access token is required to host this MCP server', 'market-auth')
  const url = MODEL_SCOPE_BASE + '/' + id.split('/').map(encodeURIComponent).join('/') + '/deploy'
  const env = options.env !== null && typeof options.env === 'object' ? options.env : {}
  const payload = await fetchJson(url, {
    method: 'POST',
    timeoutMs: 120_000,
    headers: { authorization: 'Bearer ' + token },
    body: { transport_type: 'streamable_http', environment_variables: env },
  })
  const data = unwrap(payload, 'deployment request')
  if (typeof data.url === 'string' && data.url !== '') return { url: data.url, transportType: 'streamable-http' }
  // Older answers omit the URL: read the freshly deployed endpoint from detail.
  const detailResponse = await fetchJson(
    MODEL_SCOPE_BASE + '/' + id.split('/').map(encodeURIComponent).join('/') + '?get_operational_url=true',
    { timeoutMs: 20_000, headers: { authorization: 'Bearer ' + token } },
  )
  const detail = unwrap(detailResponse, 'deployment detail request')
  const operational = Array.isArray(detail.operational_urls) ? detail.operational_urls : []
  const streamable = operational.find(entry => entry !== null && typeof entry === 'object'
    && String(entry.transport_type || '').toLowerCase().indexOf('streamable') !== -1)
  const chosen = streamable || operational.find(entry => entry !== null && typeof entry === 'object' && typeof entry.url === 'string')
  if (chosen === undefined) throw new MarketError('ModelScope reported a deployment but returned no endpoint URL', 'market-deploy')
  return { url: String(chosen.url), transportType: 'streamable-http' }
}
