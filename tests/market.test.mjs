import assert from 'node:assert/strict'
import test from 'node:test'
import { normalizeItem, safeHttpUrl } from '../lib/market.js'
import { deployModelScopeServer, modelScopeDetail, searchModelScope } from '../lib/modelscope.js'

const SEARCH_RESPONSE = {
  success: true,
  data: {
    mcp_server_list: [
      {
        id: '@amap/amap-maps',
        publisher: '@amap/amap-maps',
        name: '高德地图',
        chinese_name: '高德地图',
        description: '高德地图 MCP 服务',
        tags: [],
        logo_url: 'https://resources.modelscope.cn/logo.png',
        view_count: 477148,
        locales: {
          zh: { name: '高德地图', description: '高德地图 MCP 服务' },
          en: { name: 'amap-maps', description: 'Amap Maps MCP server' },
        },
        categories: ['location-services'],
        is_hosted: false,
      },
      {
        id: '@modelcontextprotocol/fetch',
        publisher: '@modelcontextprotocol/fetch',
        name: 'Fetch网页内容抓取',
        chinese_name: 'Fetch网页内容抓取',
        description: '抓取网页内容',
        locales: { zh: { name: 'Fetch网页内容抓取', description: '抓取网页内容' }, en: { name: 'fetch', description: 'Fetch web pages' } },
        categories: ['browser-automation'],
        is_hosted: true,
      },
    ],
    total_count: 13136,
  },
}

const DETAIL_RESPONSE = {
  success: true,
  data: {
    id: '@amap/amap-maps',
    name: '高德地图',
    chinese_name: '高德地图',
    description: '高德地图 MCP 服务',
    author: 'amap',
    license: 'MIT',
    source_url: 'https://www.npmjs.com/package/@amap/amap-maps-mcp-server',
    tags: [],
    operational_urls: [],
    server_config: [
      {
        mcpServers: {
          'amap-maps': { args: ['-y', '@amap/amap-maps-mcp-server'], command: 'npx', env: { AMAP_MAPS_API_KEY: '' } },
        },
        parameters: {
          env_AMAP_MAPS_API_KEY: { description: '您在高德官网上申请的key', in: 'env', name: 'AMAP_MAPS_API_KEY', required: true, schema: { type: 'string' } },
        },
        transport: 'stdio',
      },
    ],
  },
}

const HOSTED_DETAIL_RESPONSE = {
  success: true,
  data: {
    id: '@modelcontextprotocol/fetch',
    name: 'Fetch网页内容抓取',
    chinese_name: 'Fetch网页内容抓取',
    description: '抓取网页内容',
    is_hosted: true,
    operational_urls: [],
    server_config: [],
    locales: { zh: { name: 'Fetch网页内容抓取', description: '抓取网页内容' }, en: { name: 'fetch', description: 'Fetch web pages' } },
  },
}

/** Install a temporary global fetch stub and return a call log. */
function stubFetch(handler) {
  const original = globalThis.fetch
  const calls = []
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), init })
    return handler(String(url), init)
  }
  return {
    calls,
    restore() { globalThis.fetch = original },
  }
}

function jsonResponse(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    async text() { return JSON.stringify(body) },
  }
}

test('drops non-http links from untrusted market data', () => {
  assert.equal(safeHttpUrl('javascript:alert(1)'), '')
  assert.equal(safeHttpUrl('data:text/html,<script>alert(1)</script>'), '')
  assert.equal(safeHttpUrl('/relative/path'), '')
  assert.equal(safeHttpUrl('https://example.com/a'), 'https://example.com/a')
  const item = normalizeItem({
    id: 'evil',
    name: 'Evil',
    homepage: 'javascript:alert(1)',
    repository: 'data:text/html,x',
    transport: 'stdio',
    command: 'npx',
  }, 'local')
  assert.equal(item.homepage, '')
  assert.equal(item.repository, '')
})

test('searches ModelScope and normalizes plaza records', async () => {
  const stub = stubFetch(() => jsonResponse(SEARCH_RESPONSE))
  try {
    const result = await searchModelScope({ query: 'unittest-search-1', page: 1, pageSize: 12 })
    assert.equal(result.items.length, 2)
    assert.equal(result.total, 13136)
    assert.equal(result.hasMore, true)
    assert.equal(stub.calls[0].url, 'https://modelscope.cn/openapi/v1/mcp/servers')
    assert.equal(stub.calls[0].init.method, 'PUT')
    const body = JSON.parse(stub.calls[0].init.body)
    assert.equal(body.search, 'unittest-search-1')
    assert.equal(body.page_number, 1)
    assert.equal(body.page_size, 12)
    const amap = result.items[0]
    assert.equal(amap.id, '@amap/amap-maps')
    assert.equal(amap.source, 'modelscope')
    assert.equal(amap.vendor, 'modelscope')
    assert.equal(amap.name.zh, '高德地图')
    assert.equal(amap.name.en, 'amap-maps')
    assert.equal(amap.publisher, '@amap/amap-maps')
    assert.match(amap.homepage, /modelscope\.cn\/mcp/)
    assert.deepEqual(amap.tags, ['location-services'])

    // Pagination without a search key is refused by ModelScope; the adapter
    // always sends one (empty means "no keyword").
    const empty = await searchModelScope({ query: '', page: 1, pageSize: 5 })
    assert.equal(JSON.parse(stub.calls[stub.calls.length - 1].init.body).search, '')
    assert.equal(empty.items.length, 2)
  } finally {
    stub.restore()
  }
})

test('rejects searches beyond the published page limit', async () => {
  await assert.rejects(() => searchModelScope({ query: 'limit', page: 5, pageSize: 50 }), /page × pageSize to 100/)
})

test('reads a public detail and turns server_config into install instructions', async () => {
  const stub = stubFetch(() => jsonResponse(DETAIL_RESPONSE))
  try {
    const item = await modelScopeDetail('@amap/amap-maps')
    assert.equal(item.installable, true)
    assert.equal(item.transport, 'stdio')
    assert.equal(item.command, 'npx')
    assert.deepEqual(item.args, ['-y', '@amap/amap-maps-mcp-server'])
    assert.equal(item.env.length, 1)
    assert.equal(item.env[0].name, 'AMAP_MAPS_API_KEY')
    assert.equal(item.env[0].required, true)
    assert.equal(item.env[0].secret, true)
    assert.equal(item.license, 'MIT')
    assert.equal(item.repository, 'https://www.npmjs.com/package/@amap/amap-maps-mcp-server')
    // The anonymous read must not ask for operational URLs: that query needs a token.
    assert.doesNotMatch(stub.calls[0].url, /get_operational_url/)
    assert.equal(stub.calls[0].init.headers.authorization, undefined)

    // A token-bearing read asks for the caller's deployed endpoints and sends
    // the bearer token only on that request.
    const authenticated = await modelScopeDetail('@amap/amap-maps', { token: 'ms-test-token' })
    assert.equal(authenticated.installable, true)
    assert.match(stub.calls[1].url, /@amap\/amap-maps\?get_operational_url=true|%40amap\/amap-maps\?get_operational_url=true/)
    assert.equal(stub.calls[1].init.headers.authorization, 'Bearer ms-test-token')
  } finally {
    stub.restore()
  }
})

test('marks a hosted detail without a static config as requiring deployment', async () => {
  const stub = stubFetch(() => jsonResponse(HOSTED_DETAIL_RESPONSE))
  try {
    const item = await modelScopeDetail('@modelcontextprotocol/fetch')
    assert.equal(item.installable, false)
    assert.equal(item.requiresDeploy, true)
    assert.equal(item.hosted, true)
  } finally {
    stub.restore()
  }
})

test('falls back to env_schema and skips SSE-only configurations', async () => {
  const response = {
    success: true,
    data: {
      id: 'demo/sse-only',
      name: 'SSE only',
      is_hosted: true,
      server_config: [
        { transport: 'sse', url: 'https://example.com/sse' },
      ],
      env_schema: { type: 'object', required: ['DEMO_TOKEN'], properties: { DEMO_TOKEN: { type: 'string', description: 'Token' } } },
    },
  }
  const stub = stubFetch(() => jsonResponse(response))
  try {
    const item = await modelScopeDetail('demo/sse-only')
    assert.equal(item.installable, false)
    assert.equal(item.unsupportedSse, true)
    assert.equal(item.requiresDeploy, false)
    assert.equal(item.env.length, 1)
    assert.equal(item.env[0].name, 'DEMO_TOKEN')
    assert.equal(item.env[0].required, true)
    assert.equal(item.env[0].secret, true)
  } finally {
    stub.restore()
  }
})

test('picks the first supported configuration among several entries', async () => {
  const response = {
    success: true,
    data: {
      id: 'demo/multi',
      name: 'Multi',
      server_config: [
        { transport: 'sse', url: 'https://example.com/sse' },
        { transport: 'stdio', mcpServers: { demo: { command: 'npx', args: ['-y', 'demo'] } }, parameters: {} },
      ],
    },
  }
  const stub = stubFetch(() => jsonResponse(response))
  try {
    const item = await modelScopeDetail('demo/multi')
    assert.equal(item.installable, true)
    assert.equal(item.transport, 'stdio')
    assert.equal(item.command, 'npx')
  } finally {
    stub.restore()
  }
})

test('reports a token requirement when ModelScope answers 401', async () => {
  const stub = stubFetch(() => jsonResponse({ message: 'unauthorized' }, 401))
  try {
    await assert.rejects(() => modelScopeDetail('private/server', { token: '' }), error => error.code === 'market-auth' && /access token/.test(error.message))
  } finally {
    stub.restore()
  }
})

test('deploys a hosted server and returns its endpoint', async () => {
  let step = 0
  const stub = stubFetch(() => {
    step += 1
    if (step === 1) return jsonResponse({ success: true, data: { url: 'https://mcp.api-inference.modelscope.net/uuid/mcp' } })
    return jsonResponse({ success: true, data: { operational_urls: [{ url: 'https://fallback.example.com/mcp', transport_type: 'streamable_http' }] } })
  })
  try {
    const deployment = await deployModelScopeServer('@modelcontextprotocol/fetch', { token: 'ms-test', env: { A: 'b' } })
    assert.equal(deployment.url, 'https://mcp.api-inference.modelscope.net/uuid/mcp')
    assert.equal(stub.calls[0].url, 'https://modelscope.cn/openapi/v1/mcp/servers/%40modelcontextprotocol/fetch/deploy')
    assert.equal(stub.calls[0].init.headers.authorization, 'Bearer ms-test')
    const body = JSON.parse(stub.calls[0].init.body)
    assert.equal(body.transport_type, 'streamable_http')
    assert.deepEqual(body.environment_variables, { A: 'b' })
  } finally {
    stub.restore()
  }
})

test('requires a token before deploying and falls back to the operational URL', async () => {
  await assert.rejects(() => deployModelScopeServer('@modelcontextprotocol/fetch', { token: '' }), /access token is required/)
  let step = 0
  const stub = stubFetch(() => {
    step += 1
    if (step === 1) return jsonResponse({ success: true, data: {} })
    return jsonResponse({ success: true, data: { operational_urls: [{ url: 'https://fallback.example.com/mcp', transport_type: 'streamable_http' }] } })
  })
  try {
    const deployment = await deployModelScopeServer('@x/y', { token: 'token' })
    assert.equal(deployment.url, 'https://fallback.example.com/mcp')
  } finally {
    stub.restore()
  }
})
