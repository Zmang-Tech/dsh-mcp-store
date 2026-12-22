import assert from 'node:assert/strict'
import test from 'node:test'
import { collectMcpTools, countMcpTools, hasToolRegistry } from '../lib/tools.js'

const ECHO_PARAMETERS = { type: 'object', properties: { text: { type: 'string' } }, required: ['text'] }

function entries() {
  return [
    { name: 'mcp__demo__echo', description: 'Echo text', parameters: ECHO_PARAMETERS },
    { name: 'mcp__demo__zebra', description: 'Zebra', parameters: { type: 'object' } },
    { name: 'mcp__a__tool', description: 'From a', parameters: { type: 'object' } },
    { name: 'mcp__a_b__other', description: 'From a_b', parameters: { type: 'object' } },
    { name: 'read_file', description: 'Not an MCP tool', parameters: { type: 'object' } },
  ]
}

test('collectMcpTools reads DSH 0.3 getAll() definitions and uses the longest server prefix', () => {
  const ctx = {
    tools: {
      getAll: () => entries(),
      schemas: () => { throw new Error('the legacy method must not be used when getAll() exists') },
    },
  }
  assert.equal(hasToolRegistry(ctx), true)
  const { tools, error } = collectMcpTools(ctx, ['a', 'a_b', 'demo', 'missing'])
  assert.equal(error, undefined)
  assert.deepEqual([...tools.keys()], ['a', 'a_b', 'demo', 'missing'])
  assert.deepEqual(tools.get('demo').map(tool => tool.rawName), ['echo', 'zebra'])
  assert.deepEqual(tools.get('demo')[0], {
    name: 'mcp__demo__echo',
    rawName: 'echo',
    description: 'Echo text',
    parameters: ECHO_PARAMETERS,
  })
  assert.deepEqual(tools.get('a').map(tool => tool.name), ['mcp__a__tool'])
  assert.deepEqual(tools.get('a_b').map(tool => tool.name), ['mcp__a_b__other'])
  assert.deepEqual(tools.get('missing'), [])
})

test('collectMcpTools falls back to the legacy schemas() registry method', () => {
  const ctx = { tools: { schemas: () => entries() } }
  assert.equal(hasToolRegistry(ctx), true)
  const { tools, error } = collectMcpTools(ctx, ['demo'])
  assert.equal(error, undefined)
  assert.deepEqual(tools.get('demo').map(tool => tool.rawName), ['echo', 'zebra'])
})

test('collectMcpTools reports missing, throwing, and malformed registries without throwing', () => {
  const unavailable = collectMcpTools({}, ['demo'])
  assert.equal(unavailable.error, 'the Host tool registry is unavailable')
  assert.deepEqual(unavailable.tools.get('demo'), [])

  const noReader = collectMcpTools({ tools: {} }, ['demo'])
  assert.equal(noReader.error, 'the Host tool registry is unavailable')

  const throwing = collectMcpTools({
    tools: {
      getAll() {
        const error = new Error('The selected tool registry is unavailable.')
        error.code = 'TOOL_REGISTRY_UNAVAILABLE'
        throw error
      },
    },
  }, ['demo'])
  assert.equal(throwing.error, 'The selected tool registry is unavailable.')
  assert.deepEqual(throwing.tools.get('demo'), [])

  const malformed = collectMcpTools({ tools: { getAll: () => undefined } }, ['demo'])
  assert.equal(malformed.error, 'the Host tool registry returned no schema list')

  assert.equal(hasToolRegistry({}), false)
  assert.equal(hasToolRegistry({ tools: {} }), false)
  assert.equal(hasToolRegistry({ get tools() { throw new Error('service unavailable') } }), false)
  assert.equal(hasToolRegistry({ tools: { getAll: () => [] } }), true)
})

test('collectMcpTools tolerates entries with missing fields and keeps fallback parameters', () => {
  const ctx = {
    tools: {
      getAll: () => [
        { name: 'mcp__demo__bare' },
        { name: 'mcp__demo__odd', description: 42, parameters: null },
        null,
        { name: 7 },
      ],
    },
  }
  const { tools, error } = collectMcpTools(ctx, ['demo'])
  assert.equal(error, undefined)
  assert.deepEqual(tools.get('demo'), [
    { name: 'mcp__demo__bare', rawName: 'bare', description: '', parameters: { type: 'object' } },
    { name: 'mcp__demo__odd', rawName: 'odd', description: '', parameters: { type: 'object' } },
  ])
})

test('countMcpTools counts only tools from the managed server names', () => {
  const counts = countMcpTools({ tools: { getAll: () => entries() } }, ['demo', 'a', 'a_b', 'missing'])
  assert.deepEqual([...counts], [['demo', 2], ['a', 1], ['a_b', 1], ['missing', 0]])
})
