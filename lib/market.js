/**
 * MCP market sources for the sidebar console.
 *
 * The console only integrates Chinese open-source MCP hubs. Each source is an
 * adapter that turns its public data into one normalized item; the Host proxies
 * every request, so the browser page needs no cross-origin access and a market
 * without CORS still works. A deployment can add a local JSON index without
 * changing code: `<DSH home>/dsh-mcp-manager/market.json`.
 *
 * Network access is optional. When a remote source is unreachable the search
 * answer says so instead of failing the whole panel, and the local index plus
 * the curated fallback list stay browsable.
 */

import { readFile } from 'node:fs/promises'
import path from 'node:path'

/** Curated domestic MCP servers shipped with the plugin as an offline fallback. */
export const CURATED_ITEMS = [
  {
    id: 'modelscope-mcp',
    name: { zh: '魔搭 MCP 广场', en: 'ModelScope MCP hub' },
    description: {
      zh: '魔搭社区的 MCP 服务广场，汇集官方与社区贡献的国内 MCP 服务；本插件默认从这里搜索与安装。',
      en: 'The ModelScope MCP hub, collecting official and community MCP servers; the default search source of this plugin.',
    },
    publisher: 'ModelScope 魔搭社区',
    homepage: 'https://modelscope.cn/mcp',
    transport: null,
    tags: ['market'],
    kind: 'source-link',
  },
  {
    id: 'amap-maps',
    name: { zh: '高德地图 MCP', en: 'AMap Maps MCP' },
    description: {
      zh: '高德开放平台的地图服务 MCP，提供地理编码、路径规划、POI 检索等工具；需要高德 API Key。',
      en: 'AMap open-platform map MCP with geocoding, routing, and POI tools; requires an AMap API key.',
    },
    publisher: '高德开放平台',
    homepage: 'https://lbs.amap.com/api/mcp-server/summary',
    transport: 'stdio',
    command: 'npx',
    args: ['-y', '@amap/amap-maps-mcp-server'],
    env: [{ name: 'AMAP_MAPS_API_KEY', required: true, secret: true, description: { zh: '高德开放平台 Web 服务 API Key', en: 'AMap Web service API key' } }],
    tags: ['maps', 'geo'],
  },
  {
    id: 'baidu-map',
    name: { zh: '百度地图 MCP', en: 'Baidu Map MCP' },
    description: {
      zh: '百度地图的 MCP 服务，提供地点检索、路线规划、天气等工具；需要百度地图 AK。',
      en: 'Baidu Maps MCP with place search, routing, and weather tools; requires a Baidu Maps AK.',
    },
    publisher: '百度地图开放平台',
    homepage: 'https://lbsyun.baidu.com/faq/api?title=mcpserver',
    transport: 'stdio',
    command: 'npx',
    args: ['-y', '@baidumap/mcp-server-baidu-map'],
    env: [{ name: 'BAIDU_MAP_API_KEY', required: true, secret: true, description: { zh: '百度地图开放平台 AK', en: 'Baidu Maps AK' } }],
    tags: ['maps', 'geo'],
  },
  {
    id: 'railway-12306',
    name: { zh: '12306 车票 MCP', en: 'Railway 12306 MCP' },
    description: {
      zh: '社区维护的 12306 余票与车次查询 MCP，无需 API Key 即可使用。',
      en: 'Community-maintained 12306 ticket and schedule search MCP; no API key required.',
    },
    publisher: 'Joooook（社区）',
    homepage: 'https://www.npmjs.com/package/12306-mcp',
    transport: 'stdio',
    command: 'npx',
    args: ['-y', '12306-mcp'],
    tags: ['travel', 'search'],
  },
  {
    id: 'dingtalk',
    name: { zh: '钉钉 MCP', en: 'DingTalk MCP' },
    description: {
      zh: '钉钉开放平台的 MCP 服务，覆盖通讯录、群聊、日程等企业能力；需要钉钉应用凭证。',
      en: 'DingTalk open-platform MCP covering contacts, groups, and calendars; requires app credentials.',
    },
    publisher: '钉钉开放平台',
    homepage: 'https://www.npmjs.com/package/dingtalk-mcp',
    transport: 'stdio',
    command: 'npx',
    args: ['-y', 'dingtalk-mcp@latest'],
    env: [
      { name: 'DINGTALK_Client_ID', required: true, secret: true, description: { zh: '钉钉应用 Client ID', en: 'DingTalk app Client ID' } },
      { name: 'DINGTALK_Client_Secret', required: true, secret: true, description: { zh: '钉钉应用 Client Secret', en: 'DingTalk app Client Secret' } },
    ],
    tags: ['office', 'enterprise'],
  },
  {
    id: 'alibaba-cloud-ops',
    name: { zh: '阿里云 CloudOps MCP', en: 'Alibaba Cloud Ops MCP' },
    description: {
      zh: '阿里云官方运维 MCP，覆盖 ECS 等云资源的查询与操作；需要阿里云 AccessKey，且本机需安装 uv。',
      en: 'Alibaba Cloud operations MCP for ECS and related resources; requires an AccessKey and a local uv install.',
    },
    publisher: '阿里云',
    homepage: 'https://github.com/aliyun/alibaba-cloud-ops-mcp-server',
    transport: 'stdio',
    command: 'uvx',
    args: ['alibaba-cloud-ops-mcp-server@latest'],
    env: [
      { name: 'ALIBABA_CLOUD_ACCESS_KEY_ID', required: true, secret: true, description: { zh: '阿里云 AccessKey ID', en: 'Alibaba Cloud AccessKey ID' } },
      { name: 'ALIBABA_CLOUD_ACCESS_KEY_SECRET', required: true, secret: true, description: { zh: '阿里云 AccessKey Secret', en: 'Alibaba Cloud AccessKey Secret' } },
    ],
    tags: ['cloud', 'ops'],
  },
  {
    id: 'antv-chart',
    name: { zh: 'AntV 图表 MCP', en: 'AntV Chart MCP' },
    description: {
      zh: '蚂蚁 AntV 的图表生成 MCP，可根据自然语言描述生成常见统计图表；可选私有渲染服务。',
      en: 'Ant Group AntV chart MCP that renders common charts from descriptions; an optional private render service is supported.',
    },
    publisher: 'Ant Group',
    homepage: 'https://www.npmjs.com/package/@antv/mcp-server-chart',
    transport: 'stdio',
    command: 'npx',
    args: ['-y', '@antv/mcp-server-chart'],
    tags: ['charts', 'visualization'],
  },
  {
    id: 'modelscope-mcp-server',
    name: { zh: 'ModelScope MCP 官方服务', en: 'ModelScope MCP official server' },
    description: {
      zh: '魔搭社区提供的官方 MCP 服务入口，可在 ModelScope 个人令牌授权后调用模型与社区能力。',
      en: 'The official ModelScope MCP entry; authorize with a ModelScope access token to call model and community tools.',
    },
    publisher: 'ModelScope 魔搭社区',
    homepage: 'https://modelscope.cn/mcp',
    transport: 'streamable-http',
    url: 'https://mcp.modelscope.cn/mcp',
    headers: [{ name: 'Authorization', required: false, secret: true, description: { zh: '可选：ModelScope 访问令牌（Bearer）', en: 'Optional: ModelScope access token (Bearer)' } }],
    tags: ['models', 'community'],
  },
]

/** Default market source id. */
export const DEFAULT_SOURCE = 'modelscope'

/** Marker used by the local index source. */
export const LOCAL_SOURCE = 'local'

/**
 * Describe the sources this plugin can browse. Remote adapters whose service is
 * temporarily unreachable are still listed; the search answer reports the
 * failure.
 * @returns {Array<object>} source descriptors.
 */
export function marketSources() {
  return [
    {
      id: 'modelscope',
      name: { zh: '魔搭 MCP 广场', en: 'ModelScope MCP' },
      description: {
        zh: 'ModelScope（魔搭）是阿里达摩院开源的模型社区，其 MCP 广场提供国内 MCP 服务的检索与调用信息。',
        en: 'ModelScope is Alibaba DAMO\'s open-source model community; its MCP hub lists Chinese MCP servers and their calling details.',
      },
      homepage: 'https://modelscope.cn/mcp',
      attribution: { zh: '数据来源：ModelScope 魔搭社区（modelscope.cn）', en: 'Data: ModelScope community (modelscope.cn)' },
      kind: 'remote',
      default: true,
    },
    {
      id: LOCAL_SOURCE,
      name: { zh: '本地索引', en: 'Local index' },
      description: {
        zh: '读取 <DSH 主目录>/dsh-mcp-manager/market.json 的自建索引，可放入团队或私有 MCP 目录。',
        en: 'Reads a private index from <DSH home>/dsh-mcp-manager/market.json for team or private MCP catalogs.',
      },
      kind: 'local',
    },
    {
      id: 'curated',
      name: { zh: '内置精选', en: 'Curated fallback' },
      description: {
        zh: '插件内置的国内常用 MCP 服务，离线可用；条目可能随服务方调整而变化，请以服务方文档为准。',
        en: 'Built-in popular Chinese MCP servers available offline; providers may change their details, so follow the provider documentation.',
      },
      kind: 'builtin',
    },
  ]
}

/** A local-index failure with a user-facing message. */
export class MarketError extends Error {
  constructor(message, code = 'market-unavailable') {
    super(message)
    this.name = 'MarketError'
    this.code = code
  }
}

/** Localize one localized text value for a language. */
function text(value, language) {
  if (typeof value === 'string') return value
  if (value === null || typeof value !== 'object') return ''
  const lang = String(language ?? 'en').toLowerCase()
  const exact = value[lang]
  if (typeof exact === 'string' && exact !== '') return exact
  const base = lang.split('-')[0]
  if (typeof value[base] === 'string' && value[base] !== '') return value[base]
  if (typeof value.en === 'string') return value.en
  const first = Object.values(value).find(item => typeof item === 'string' && item !== '')
  return typeof first === 'string' ? first : ''
}

/**
 * Keep only absolute http(s) URLs from untrusted market data; anything else
 * (javascript:, data:, relative paths) becomes an empty string so the panel
 * never renders it as a clickable link.
 * @param {unknown} value candidate URL.
 * @returns {string} an http(s) href, or ''.
 */
export function safeHttpUrl(value) {
  if (typeof value !== 'string' || value.trim() === '') return ''
  try {
    const url = new URL(value.trim())
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return ''
    return url.href
  } catch {
    return ''
  }
}

/** Normalize one market item; unknown fields are dropped, missing ids rejected. */
function normalizeItem(raw, sourceId) {
  if (raw === null || typeof raw !== 'object') return null
  const id = typeof raw.id === 'string' ? raw.id.trim() : ''
  if (id === '') return null
  const transport = raw.transport === 'stdio' || raw.transport === 'streamable-http' ? raw.transport : null
  const command = typeof raw.command === 'string' ? raw.command.trim() : ''
  const args = Array.isArray(raw.args) ? raw.args.filter(item => typeof item === 'string') : []
  const url = typeof raw.url === 'string' ? raw.url.trim() : ''
  const env = Array.isArray(raw.env)
    ? raw.env.filter(item => item !== null && typeof item === 'object' && typeof item.name === 'string').map(item => ({
      name: item.name,
      required: item.required === true,
      secret: item.secret === true,
      description: item.description,
    }))
    : []
  const headers = Array.isArray(raw.headers)
    ? raw.headers.filter(item => item !== null && typeof item === 'object' && typeof item.name === 'string').map(item => ({
      name: item.name,
      required: item.required === true,
      secret: item.secret === true,
      description: item.description,
    }))
    : []
  return {
    source: sourceId,
    id,
    name: raw.name,
    nameText: text(raw.name, 'en'),
    description: raw.description,
    publisher: typeof raw.publisher === 'string' ? raw.publisher : '',
    homepage: safeHttpUrl(raw.homepage),
    repository: safeHttpUrl(raw.repository),
    license: typeof raw.license === 'string' ? raw.license : '',
    tags: Array.isArray(raw.tags) ? raw.tags.filter(tag => typeof tag === 'string') : [],
    transport: transport ?? (command !== '' ? 'stdio' : url !== '' ? 'streamable-http' : null),
    command,
    args,
    url,
    env,
    headers,
    kind: typeof raw.kind === 'string' ? raw.kind : 'server',
    installable: (command !== '' || url !== '') && raw.kind !== 'source-link',
  }
}

/** Read the local index file, returning an empty index when absent. */
export async function readLocalIndex(dataDirectory) {
  const file = path.join(dataDirectory, 'market.json')
  let source
  try {
    source = await readFile(file, 'utf8')
  } catch (error) {
    if (error && error.code === 'ENOENT') return { items: [], path: file, exists: false }
    throw new MarketError(`cannot read the local MCP index at ${file}: ${error instanceof Error ? error.message : String(error)}`, 'market-local-read')
  }
  let parsed
  try {
    parsed = JSON.parse(source)
  } catch (error) {
    throw new MarketError(`the local MCP index at ${file} is not valid JSON: ${error instanceof Error ? error.message : String(error)}`, 'market-local-invalid')
  }
  const list = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.servers) ? parsed.servers : []
  const items = list.map(item => normalizeItem(item, LOCAL_SOURCE)).filter(item => item !== null)
  return { items, path: file, exists: true }
}

/** Tokenize a query into lowercase terms. */
function terms(query) {
  return String(query ?? '').toLowerCase().split(/\s+/).filter(term => term !== '')
}

/** Whether an item matches every query term. */
function matches(item, queryTerms) {
  if (queryTerms.length === 0) return true
  const haystack = [item.nameText, text(item.description, 'zh'), text(item.description, 'en'), item.publisher, ...item.tags, item.id].join(' ').toLowerCase()
  return queryTerms.every(term => haystack.includes(term))
}

/** Filter and page an already-normalized item list. */
export function pageItems(items, { query, page, pageSize, category }) {
  const queryTerms = terms(query)
  const filtered = items.filter(item => (category === undefined || item.tags.includes(category)) && matches(item, queryTerms))
  const start = (page - 1) * pageSize
  return {
    items: filtered.slice(start, start + pageSize),
    total: filtered.length,
    page,
    pageSize,
    hasMore: start + pageSize < filtered.length,
  }
}

/** Built-in curated items normalized for one source id. */
export function curatedItems() {
  return CURATED_ITEMS.map(item => normalizeItem(item, 'curated')).filter(item => item !== null)
}

/** Build the market detail payload for one item. */
export function marketDetail(item) {
  return {
    item,
    install: {
      supported: item.installable === true,
      requiresDeploy: item.requiresDeploy === true,
      unsupportedSse: item.unsupportedSse === true,
      transport: item.transport,
      command: item.command,
      args: item.args,
      url: item.url,
      env: item.env,
      headers: item.headers,
      vendor: item.vendor,
      note: item.installable === true
        ? undefined
        : {
          zh: item.requiresDeploy === true
            ? '该服务需要先在 ModelScope 托管部署；填写 ModelScope 访问令牌后可直接部署并连接。'
            : item.unsupportedSse === true
              ? '该条目只提供 SSE 配置，而 DSH 的 MCP 客户端支持 stdio 与 streamable-http；请改用服务方提供的 streamable-http 入口或本地安装方式。'
              : '该条目只提供市场来源链接，请在来源站点查看安装方式。',
          en: item.requiresDeploy === true
            ? 'This server must be hosted on ModelScope first; add a ModelScope access token to deploy and connect it from here.'
            : item.unsupportedSse === true
              ? 'This entry only publishes an SSE configuration, while DSH MCP clients support stdio and streamable-http; use the provider streamable-http endpoint or a local installation instead.'
              : 'This entry links to the market source; see the source site for installation instructions.',
        },
    },
  }
}

/**
 * Build one MCP manager entry from a normalized market item and the values a
 * user supplied for its declared environment/headers.
 * @param {object} item normalized market item.
 * @param {{ env?: Record<string, unknown>, headers?: Record<string, unknown> }} inputs user values.
 * @returns {object|null} a server entry, or null when the item is not directly installable.
 */
export function buildInstallEntry(item, inputs = {}) {
  const providedEnv = inputs.env !== null && typeof inputs.env === 'object' ? inputs.env : {}
  const providedHeaders = inputs.headers !== null && typeof inputs.headers === 'object' ? inputs.headers : {}
  const collect = (fields, values) => {
    const result = {}
    for (const field of Array.isArray(fields) ? fields : []) {
      const value = values[field.name]
      if (typeof value === 'string' && value.trim() !== '') result[field.name] = value.trim()
    }
    return result
  }
  if (item.transport === 'stdio' && typeof item.command === 'string' && item.command !== '') {
    const entry = {
      transport: 'stdio',
      command: item.command,
      args: Array.isArray(item.args) ? item.args.filter(arg => typeof arg === 'string') : [],
      enabled: true,
      startupTimeoutMs: 30000,
    }
    const declared = collect(item.env, providedEnv)
    if (Object.keys(declared).length > 0) entry.env = declared
    return entry
  }
  if (item.transport === 'streamable-http' && typeof item.url === 'string' && item.url !== '') {
    const entry = {
      transport: 'streamable-http',
      url: item.url,
      enabled: true,
      startupTimeoutMs: 30000,
    }
    const declared = collect(item.headers, providedHeaders)
    if (Object.keys(declared).length > 0) entry.headers = declared
    return entry
  }
  return null
}

/** Discard older cached responses so a failing source retries with a fresh request. */
const cache = new Map()

/** Read a cached entry within its TTL. */
function cached(key, ttlMs) {
  const hit = cache.get(key)
  if (hit === undefined) return undefined
  if (Date.now() - hit.at > ttlMs) {
    cache.delete(key)
    return undefined
  }
  return hit.value
}

/** Store one response for a bounded time and a bounded number of keys. */
function store(key, value) {
  if (cache.size > 200) cache.clear()
  cache.set(key, { at: Date.now(), value })
}

/**
 * Fetch a JSON document with a bounded timeout and no credential leakage.
 * @param {string} url absolute http(s) URL.
 * @param {{ method?: string, body?: unknown, headers?: Record<string,string>, timeoutMs?: number }} [options] request shape and bounds.
 * @returns {Promise<unknown>} parsed JSON.
 */
export async function fetchJson(url, options = {}) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 12_000)
  const headers = Object.assign(
    { accept: 'application/json', 'user-agent': 'dsh-mcp-manager' },
    options.body === undefined ? {} : { 'content-type': 'application/json' },
    options.headers ?? {},
  )
  try {
    const response = await fetch(url, {
      method: options.method ?? 'GET',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: controller.signal,
      redirect: 'follow',
    })
    if (!response.ok) throw new MarketError(`the market answered HTTP ${String(response.status)} for ${url}`, 'market-http')
    const body = await response.text()
    try {
      return JSON.parse(body)
    } catch {
      throw new MarketError(`the market answered non-JSON data for ${url}`, 'market-not-json')
    }
  } catch (error) {
    if (error instanceof MarketError) throw error
    if (error && error.name === 'AbortError') throw new MarketError(`the market request to ${url} timed out`, 'market-timeout')
    throw new MarketError(`the market request to ${url} failed: ${error instanceof Error ? error.message : String(error)}`, 'market-network')
  } finally {
    clearTimeout(timer)
  }
}

export { normalizeItem, text }
