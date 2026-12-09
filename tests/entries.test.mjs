import assert from 'node:assert/strict'
import test from 'node:test'
import {
  assertServerName,
  describeEntry,
  diffServerOps,
  EntryError,
  normalizeEntry,
  normalizeServerMap,
  suggestServerName,
} from '../lib/entries.js'

test('normalizes a stdio entry and drops unrelated or unknown fields', () => {
  const entry = normalizeEntry({
    transport: 'stdio',
    command: ' npx ',
    args: ['-y', 42],
    env: { TOKEN: 'x', PORT: 8080, DROP: null },
    cwd: ' C:\\work ',
    url: 'https://ignored.example.com',
    headers: { ignored: 'yes' },
    startupTimeoutMs: '20000',
    toolCallTimeoutMs: 45000,
    enabled: false,
    unknownField: 'dropped',
  })
  assert.deepEqual(entry, {
    transport: 'stdio',
    command: 'npx',
    args: ['-y', '42'],
    env: { TOKEN: 'x', PORT: '8080' },
    cwd: 'C:\\work',
    enabled: false,
    startupTimeoutMs: 20000,
    toolCallTimeoutMs: 45000,
  })
})

test('normalizes a streamable-http entry and validates the URL', () => {
  const entry = normalizeEntry({
    transport: 'streamable-http',
    url: ' https://example.com/mcp ',
    headers: { Authorization: 'Bearer ${credential:MCP_TOKEN}' },
    command: 'ignored',
    args: ['ignored'],
  })
  assert.deepEqual(entry, {
    transport: 'streamable-http',
    url: 'https://example.com/mcp',
    headers: { Authorization: 'Bearer ${credential:MCP_TOKEN}' },
    enabled: true,
    startupTimeoutMs: 30000,
  })
  assert.throws(() => normalizeEntry({ transport: 'streamable-http', url: 'ftp://example.com' }), EntryError)
  assert.throws(() => normalizeEntry({ transport: 'streamable-http', url: '' }), /requires "url"/)
})

test('accepts one argument per line from the form', () => {
  const entry = normalizeEntry({ transport: 'stdio', command: 'npx', args: '-y\n  @scope/pkg \n\n' })
  assert.deepEqual(entry.args, ['-y', '@scope/pkg'])
})

test('rejects invalid entries with a field-naming message', () => {
  assert.throws(() => normalizeEntry(null), /entry must be an object/)
  assert.throws(() => normalizeEntry({ transport: 'sse' }), /transport must be/)
  assert.throws(() => normalizeEntry({ transport: 'stdio', command: '' }), /requires "command"/)
  assert.throws(() => normalizeEntry({ transport: 'stdio', command: 'npx', startupTimeoutMs: 0 }), /startupTimeoutMs/)
  assert.throws(() => normalizeEntry({ transport: 'stdio', command: 'npx', env: ['A'] }), /env must be a mapping/)
  assert.throws(() => assertServerName('bad name'), EntryError)
  assert.throws(() => assertServerName('x'.repeat(33)), EntryError)
})

test('normalizes a server map and names the failing server', () => {
  const map = normalizeServerMap({
    one: { transport: 'stdio', command: 'npx' },
    two: { transport: 'streamable-http', url: 'https://example.com/mcp' },
  })
  assert.deepEqual(Object.keys(map), ['one', 'two'])
  assert.throws(
    () => normalizeServerMap({ ok: { transport: 'stdio', command: 'npx' }, broken: { transport: 'stdio' } }),
    /broken: a stdio server requires "command"/,
  )
})

test('suggests readable valid server names', () => {
  assert.equal(suggestServerName('@modelcontextprotocol/server-github'), 'modelcontextprotocol-server-gith')
  assert.equal(suggestServerName('@amap/amap-maps-mcp-server'), 'amap-amap-maps-mcp-server')
  assert.equal(suggestServerName('高德地图 MCP'), 'mcp')
  assert.equal(suggestServerName('A'.repeat(80)).length, 32)
})

test('diffs server maps into path-addressed operations', () => {
  const previous = {
    keep: { transport: 'stdio', command: 'npx', enabled: true },
    change: { transport: 'stdio', command: 'old', enabled: true },
    remove: { transport: 'stdio', command: 'gone', enabled: true },
  }
  const next = {
    keep: { transport: 'stdio', command: 'npx', enabled: true },
    change: { transport: 'stdio', command: 'new', enabled: true },
    add: { transport: 'streamable-http', url: 'https://example.com/mcp' },
  }
  const ops = diffServerOps(previous, next)
  assert.deepEqual(ops.map(op => `${op.op}:${op.path.join('.')}`).sort(), [
    'set:servers.add',
    'set:servers.change',
    'unset:servers.remove',
  ])
  // Key order is irrelevant for equality.
  assert.deepEqual(diffServerOps({ a: { x: 1, y: 2 } }, { a: { y: 2, x: 1 } }), [])
})

test('describes an entry for the server list', () => {
  assert.deepEqual(describeEntry({ transport: 'stdio', command: 'npx', args: ['-y', 'pkg'], env: { A: '1' } }), {
    transport: 'stdio',
    target: 'npx -y pkg',
    args: ['-y', 'pkg'],
    cwd: '',
    env: ['A'],
    headers: [],
  })
  assert.equal(describeEntry({ transport: 'streamable-http', url: 'https://example.com/mcp' }).target, 'https://example.com/mcp')
  assert.deepEqual(describeEntry(null), { transport: null, target: '', args: [], cwd: '', env: [], headers: [] })
})
