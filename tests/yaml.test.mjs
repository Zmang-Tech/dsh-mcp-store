import assert from 'node:assert/strict'
import test from 'node:test'
import {
  formatServerConfig,
  parseServerConfig,
  parseYaml,
  stringifyYaml,
  YamlError,
} from '../lib/yaml.js'

test('parses a block mapping of MCP server entries', () => {
  const source = `# managed servers
servers:
  context7:
    transport: stdio
    command: npx
    args:
      - -y
      - "@upstash/context7-mcp"
    env:
      API_KEY: "\${credential:CTX_KEY}"
    enabled: true
    startupTimeoutMs: 30000
  web:
    transport: streamable-http
    url: https://mcp.example.com/mcp
    headers:
      Authorization: "Bearer \${credential:MCP_TOKEN}"
`
  const servers = parseServerConfig(source)
  assert.deepEqual(Object.keys(servers), ['context7', 'web'])
  assert.equal(servers.context7.transport, 'stdio')
  assert.deepEqual(servers.context7.args, ['-y', '@upstash/context7-mcp'])
  assert.equal(servers.context7.env.API_KEY, '${credential:CTX_KEY}')
  assert.equal(servers.context7.enabled, true)
  assert.equal(servers.context7.startupTimeoutMs, 30000)
  assert.equal(servers.web.headers.Authorization, 'Bearer ${credential:MCP_TOKEN}')
})

test('parses flow collections, quotes, comments, and scalars', () => {
  const value = parseYaml(`root:
  list: [a, "b c", 'd''e']
  map: { one: 1, two: true, three: null }
  quoted: "line\\nbreak" # trailing comment
  hash: "a # b"
  plain: 12.5
  flag: FALSE
`)
  assert.deepEqual(value.root.list, ['a', 'b c', "d'e"])
  assert.deepEqual(value.root.map, { one: 1, two: true, three: null })
  assert.equal(value.root.quoted, 'line\nbreak')
  assert.equal(value.root.hash, 'a # b')
  assert.equal(value.root.plain, 12.5)
  assert.equal(value.root.flag, false)
})

test('a mapping root without a servers key is read as the server map', () => {
  const servers = parseServerConfig('alpha:\n  transport: streamable-http\n  url: https://example.com/mcp\n')
  assert.equal(servers.alpha.transport, 'streamable-http')
  assert.deepEqual(parseServerConfig(''), {})
  assert.deepEqual(parseServerConfig('# only a comment\n'), {})
})

test('parses and renders round-trip without losing data', () => {
  const servers = {
    alpha: {
      transport: 'stdio',
      command: 'node',
      args: ['-e', 'console.log("hi: there")'],
      env: { TOKEN: '${credential:TOKEN}', PATH: 'C:\\tools' },
      cwd: 'C:\\work dir',
      enabled: false,
      startupTimeoutMs: 15000,
      toolCallTimeoutMs: 60000,
      reconnect: { maxAttempts: 3 },
    },
    beta: { transport: 'streamable-http', url: 'https://example.com/mcp', headers: { Authorization: 'Bearer x' }, enabled: true, startupTimeoutMs: 30000 },
  }
  const text = formatServerConfig(servers)
  assert.match(text, /^# MCP servers/)
  const parsed = parseServerConfig(text)
  assert.deepEqual(parsed, servers)
  assert.deepEqual(parseServerConfig(stringifyYaml({ servers })), servers)
})

test('quotes ambiguous scalar strings and serializes empty collections', () => {
  const value = { servers: { a: { transport: 'stdio', command: 'npx', args: [], env: {}, note: 'true', number: '12', colon: 'a: b' } } }
  const text = stringifyYaml(value)
  assert.match(text, /args: \[\]/)
  assert.match(text, /note: "true"/)
  assert.match(text, /number: "12"/)
  assert.deepEqual(parseYaml(text), value)
})

test('JSON documents are accepted by the configuration reader', () => {
  const servers = parseServerConfig('{"servers":{"a":{"transport":"stdio","command":"npx"}}}')
  assert.equal(servers.a.command, 'npx')
})

test('rejects unsupported or malformed YAML with a line number', () => {
  assert.throws(() => parseYaml('key:\n\tvalue'), error => error instanceof YamlError && /tab characters/.test(error.message))
  assert.throws(() => parseYaml('key: |\n  text'), error => error instanceof YamlError && /block scalars/.test(error.message))
  assert.throws(() => parseYaml('key: &anchor value'), error => error instanceof YamlError && /anchors/.test(error.message))
  assert.throws(() => parseYaml('a: 1\na: 2'), error => error instanceof YamlError && /duplicate key/.test(error.message))
  assert.throws(() => parseYaml('a:\n    b: 1\n  c: 2'), error => error instanceof YamlError && /indentation/.test(error.message))
  assert.throws(() => parseYaml('just a scalar'), error => error instanceof YamlError)
  assert.throws(() => parseServerConfig('- a\n- b'), error => error instanceof YamlError && /root must be a mapping/.test(error.message))
})
