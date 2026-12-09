/**
 * MCP server entry normalization and configuration diffs.
 *
 * The shipped `@deepseek-ai/dsh-mcp-manager` owns validation; these helpers
 * only shape user input into the flat entry schema the manager documents, keep
 * unrelated fields out, and compute the path-addressed settings edits the
 * configuration editor uses. Malformed entries are still refused by the Host,
 * and that message is returned to the UI unchanged.
 */

/** Valid `serverName`; the same pattern the manager and `dsh-mcp-client` enforce. */
export const SERVER_NAME_PATTERN = /^[A-Za-z0-9_-]{1,32}$/

/** Largest timer value DSH accepts for the startup/cleanup budgets. */
export const MAX_TIMER_DELAY_MS = 2_147_483_647

const TRANSPORTS = new Set(['stdio', 'streamable-http'])

/** One entry field the Host accepts, with its canonical output position. */
export const ENTRY_FIELDS = [
  'transport',
  'command',
  'args',
  'env',
  'cwd',
  'url',
  'headers',
  'enabled',
  'startupTimeoutMs',
  'toolCallTimeoutMs',
  'closeTimeoutMs',
  'reconnect',
]

/** A user-facing validation failure for one entry field. */
export class EntryError extends Error {
  /**
   * @param {string} message diagnostic that names the offending field.
   */
  constructor(message) {
    super(message)
    this.name = 'EntryError'
  }
}

/** Return true for a plain object (not a class instance or array). */
export function isPlainObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * Require a valid server name.
 * @param {unknown} name candidate key.
 * @returns {string} the same name.
 * @throws {EntryError} when the name would be refused by the Host.
 */
export function assertServerName(name) {
  if (typeof name !== 'string' || !SERVER_NAME_PATTERN.test(name)) {
    throw new EntryError('server name must match [A-Za-z0-9_-]{1,32}')
  }
  return name
}

/** Turn an arbitrary label into a valid, readable `serverName` suggestion. */
export function suggestServerName(value) {
  const base = String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32)
  return SERVER_NAME_PATTERN.test(base) && base !== '' ? base : 'mcp-server'
}

function coerceString(value, where) {
  if (typeof value === 'string') return value
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  throw new EntryError(`${where} must be a string`)
}

function coerceStringMap(value, where) {
  if (value === undefined || value === null || value === '') return {}
  if (!isPlainObject(value)) throw new EntryError(`${where} must be a mapping of string values`)
  const result = {}
  for (const [key, raw] of Object.entries(value)) {
    if (key.trim() === '') throw new EntryError(`${where} contains an empty key`)
    if (raw === undefined || raw === null) continue
    result[key] = coerceString(raw, `${where}.${key}`)
  }
  return result
}

function coerceArgumentList(value, where) {
  if (value === undefined || value === null || value === '') return []
  if (typeof value === 'string') {
    // The form posts one argument per line; accept a plain string too.
    return value.split(/\r?\n/).map(line => line.trim()).filter(line => line !== '')
  }
  if (!Array.isArray(value)) throw new EntryError(`${where} must be an array of strings`)
  return value.map((item, index) => coerceString(item, `${where}[${String(index)}]`))
}

function coercePositiveInteger(value, where, min, max) {
  if (value === undefined || value === null || value === '') return undefined
  const number = typeof value === 'number' ? value : Number(value)
  if (!Number.isSafeInteger(number) || number < min || number > max) {
    throw new EntryError(`${where} must be an integer between ${String(min)} and ${String(max)}`)
  }
  return number
}

function coerceReconnect(value) {
  if (value === undefined || value === null || value === '') return undefined
  if (!isPlainObject(value)) throw new EntryError('reconnect must be a mapping')
  const result = {}
  for (const [key, raw] of Object.entries(value)) {
    if (raw === undefined || raw === null) continue
    if (typeof raw === 'number' || typeof raw === 'boolean') result[key] = raw
    else if (typeof raw === 'string' && raw.trim() !== '') {
      const number = Number(raw)
      result[key] = Number.isFinite(number) ? number : raw
    }
  }
  return result
}

/**
 * Normalize one user-supplied server entry into the manager's flat entry
 * shape. Unknown fields are dropped, transport-specific fields are cleared,
 * and budgets are bounded; the Host re-validates the result authoritatively.
 * @param {unknown} raw browser form or market mapping.
 * @returns {Record<string, unknown>} a detached normalized entry.
 * @throws {EntryError} for a malformed field the UI can report directly.
 */
export function normalizeEntry(raw) {
  if (!isPlainObject(raw)) throw new EntryError('entry must be an object')
  const transport = typeof raw.transport === 'string' ? raw.transport.trim() : ''
  if (!TRANSPORTS.has(transport)) throw new EntryError('transport must be "stdio" or "streamable-http"')
  const entry = { transport }
  if (transport === 'stdio') {
    const command = coerceString(raw.command ?? '', 'command').trim()
    if (command === '') throw new EntryError('a stdio server requires "command"')
    entry.command = command
    entry.args = coerceArgumentList(raw.args, 'args')
    const env = coerceStringMap(raw.env, 'env')
    if (Object.keys(env).length > 0) entry.env = env
    const cwd = coerceString(raw.cwd ?? '', 'cwd').trim()
    if (cwd !== '') entry.cwd = cwd
  } else {
    const url = coerceString(raw.url ?? '', 'url').trim()
    if (url === '') throw new EntryError('a streamable-http server requires "url"')
    if (!/^https?:\/\//i.test(url)) throw new EntryError('"url" must start with http:// or https://')
    entry.url = url
    const headers = coerceStringMap(raw.headers, 'headers')
    if (Object.keys(headers).length > 0) entry.headers = headers
  }
  entry.enabled = raw.enabled === undefined ? true : raw.enabled === true || raw.enabled === 'true'
  const startup = coercePositiveInteger(raw.startupTimeoutMs, 'startupTimeoutMs', 1, MAX_TIMER_DELAY_MS)
  entry.startupTimeoutMs = startup ?? 30_000
  const toolCall = coercePositiveInteger(raw.toolCallTimeoutMs, 'toolCallTimeoutMs', 1, MAX_TIMER_DELAY_MS)
  if (toolCall !== undefined) entry.toolCallTimeoutMs = toolCall
  const close = coercePositiveInteger(raw.closeTimeoutMs, 'closeTimeoutMs', 1, MAX_TIMER_DELAY_MS)
  if (close !== undefined) entry.closeTimeoutMs = close
  const reconnect = coerceReconnect(raw.reconnect)
  if (reconnect !== undefined) entry.reconnect = reconnect
  return entry
}

/**
 * Normalize a whole server map.
 * @param {unknown} raw mapping of name to entry.
 * @returns {Record<string, Record<string, unknown>>} normalized map.
 * @throws {EntryError} naming the first invalid server.
 */
export function normalizeServerMap(raw) {
  if (raw === undefined || raw === null) return {}
  if (!isPlainObject(raw)) throw new EntryError('servers must be a mapping')
  const result = {}
  for (const [name, entry] of Object.entries(raw)) {
    try {
      assertServerName(name)
      result[name] = normalizeEntry(entry)
    } catch (error) {
      throw new EntryError(`${name}: ${error instanceof Error ? error.message : String(error)}`)
    }
  }
  return result
}

/** Deep structural equality for JSON-shaped data; key order is irrelevant. */
export function jsonEqual(left, right) {
  if (left === right) return true
  if (typeof left !== typeof right || left === null || right === null) return false
  if (typeof left !== 'object') return false
  if (Array.isArray(left) || Array.isArray(right)) {
    if (!Array.isArray(left) || !Array.isArray(right) || left.length !== right.length) return false
    return left.every((item, index) => jsonEqual(item, right[index]))
  }
  const leftKeys = Object.keys(left)
  const rightKeys = Object.keys(right)
  if (leftKeys.length !== rightKeys.length) return false
  return leftKeys.every(key => Object.hasOwn(right, key) && jsonEqual(left[key], right[key]))
}

/**
 * Compute the path-addressed settings edits that turn `previous` into `next`.
 * Unchanged servers produce no operation, so an unrelated server's inherited
 * base configuration is never restated by an edit.
 * @param {Record<string, unknown>} previous effective server map.
 * @param {Record<string, unknown>} next desired server map.
 * @returns {Array<{ op: 'set'|'unset', path: string[], value?: unknown }>} ordered edits.
 */
export function diffServerOps(previous, next) {
  const ops = []
  const previousServers = isPlainObject(previous) ? previous : {}
  const nextServers = isPlainObject(next) ? next : {}
  for (const name of Object.keys(previousServers)) {
    if (!Object.hasOwn(nextServers, name)) ops.push({ op: 'unset', path: ['servers', name] })
  }
  for (const [name, entry] of Object.entries(nextServers)) {
    if (jsonEqual(previousServers[name], entry)) continue
    ops.push({ op: 'set', path: ['servers', name], value: entry })
  }
  return ops
}

/**
 * Summarize one entry for the management UI.
 * @param {unknown} entry effective entry from the settings view.
 * @returns {{ transport: string|null, target: string, args: string[], cwd: string, env: string[], headers: string[] }} display facts.
 */
export function describeEntry(entry) {
  if (!isPlainObject(entry)) {
    return { transport: null, target: '', args: [], cwd: '', env: [], headers: [] }
  }
  const transport = typeof entry.transport === 'string' ? entry.transport : null
  const args = Array.isArray(entry.args) ? entry.args.filter(item => typeof item === 'string') : []
  const target = transport === 'stdio'
    ? [typeof entry.command === 'string' ? entry.command : '', ...args].join(' ').trim()
    : typeof entry.url === 'string' ? entry.url : ''
  return {
    transport,
    target,
    args,
    cwd: typeof entry.cwd === 'string' ? entry.cwd : '',
    env: isPlainObject(entry.env) ? Object.keys(entry.env) : [],
    headers: isPlainObject(entry.headers) ? Object.keys(entry.headers) : [],
  }
}
