/**
 * Read the live MCP fleet and the shipped manager's configuration for the
 * sidebar console, and persist edits through the Host settings service.
 *
 * The shipped `@deepseek-ai/dsh-mcp-manager` (`ctx.mcpManager`) owns instances
 * and status; `@deepseek-ai/dsh-settings` (`ctx.settings`) exposes the
 * manager's volatile `servers` configuration as a settings namespace named
 * after the manager's Loader entry id (`mcp-manager` in the shipped Web
 * profile). This module reads both and writes path-addressed edits, so an
 * untouched server keeps its inherited configuration.
 */

import { isPlainObject, diffServerOps, describeEntry, normalizeEntry, normalizeServerMap, assertServerName, EntryError } from './entries.js'
import { collectMcpTools, hasToolRegistry } from './tools.js'

/** Module specifier of the shipped manager that owns the fleet. */
export const MANAGER_MODULE = '@deepseek-ai/dsh-mcp-manager'

/** Default Loader entry id of the shipped manager in the Web and Desktop profiles. */
export const DEFAULT_NAMESPACE = 'mcp-manager'

/** Resolve the optional settings service. */
function settingsOf(ctx) {
  try {
    return ctx.get('settings')
  } catch {
    return undefined
  }
}

/** Resolve the optional config editor service. */
function configEditorOf(ctx) {
  try {
    return ctx.get('configEditor')
  } catch {
    return undefined
  }
}

/** Resolve the optional MCP manager service. */
function managerOf(ctx) {
  try {
    return ctx.get('mcpManager')
  } catch {
    return undefined
  }
}

/** Resolve the optional profile context used for Host display facts. */
function profileOf(ctx) {
  try {
    return ctx.get('profileContext')
  } catch {
    return undefined
  }
}

/**
 * Locate the settings namespace owned by the shipped MCP manager.
 * @param {import('@deepseek-ai/cordis').Context} ctx Host context.
 * @returns {{ settings: object, configEditor: object, id: string, entry: object } | { error: string, code: string }} the located namespace or a diagnostic.
 */
export function resolveMcpNamespace(ctx) {
  const settings = settingsOf(ctx)
  if (settings === undefined || typeof settings.describe !== 'function' || typeof settings.mutate !== 'function') {
    return { code: 'settings-unavailable', error: 'The Host settings service is absent, so MCP server configuration cannot be read or written. Mount @deepseek-ai/dsh-settings with @deepseek-ai/dsh-config-editor in the profile.' }
  }
  const configEditor = configEditorOf(ctx)
  if (configEditor === undefined || typeof configEditor.entries !== 'function') {
    return { code: 'editor-unavailable', error: 'The Host configuration editor is absent, so the MCP server configuration cannot be located.' }
  }
  const entries = configEditor.entries()
  const matching = entries.filter(entry => entry?.options?.name === MANAGER_MODULE)
  const preferred = matching.find(entry => entry.options.id === DEFAULT_NAMESPACE) ?? matching[0]
  if (preferred === undefined) {
    return { code: 'manager-row-absent', error: `No editable profile row mounts ${MANAGER_MODULE}. Enable the MCP manager row (id "mcp-manager") in the profile composition.` }
  }
  return { settings, configEditor, id: preferred.options.id, entry: preferred }
}

/**
 * Read one namespace descriptor from the settings service.
 * @param {object} settings settings service.
 * @param {string} id namespace (Loader entry id).
 * @returns {object|undefined} the redacted descriptor when present.
 */
export function readNamespace(settings, id) {
  try {
    return settings.describe({ redactSecrets: true }).find(candidate => candidate.ns === id)
  } catch {
    return undefined
  }
}

/** Read the effective server map from a namespace descriptor. */
export function effectiveServers(descriptor) {
  const value = descriptor?.value
  if (!isPlainObject(value) || !isPlainObject(value.servers)) return {}
  return value.servers
}

/** Read the server names explicitly stored in the profile's user layer. */
export function userServerNames(descriptor) {
  const user = descriptor?.user
  if (!isPlainObject(user) || !isPlainObject(user.servers)) return new Set()
  return new Set(Object.keys(user.servers))
}

/** Read the server names inherited from a lower composition layer. */
export function baseServerNames(descriptor) {
  const base = descriptor?.base
  if (!isPlainObject(base) || !isPlainObject(base.servers)) return new Set()
  return new Set(Object.keys(base.servers))
}

/** Map the manager's status union to a short client-side status key. */
export function statusKey(status) {
  if (!isPlainObject(status)) return 'unknown'
  const state = typeof status.state === 'string' ? status.state : 'unknown'
  if (state === 'failed') {
    const reason = typeof status.reason === 'string' ? status.reason : 'load'
    return `failed:${reason}`
  }
  return state
}

/** Human-readable detail for one status, used when no localized label applies. */
function statusDetail(status) {
  if (!isPlainObject(status)) return ''
  if (status.state === 'reconnecting') return `attempt ${String(status.attempt)}/${String(status.maxAttempts)}`
  if (status.state === 'connecting') return status.attempt > 0 ? `attempt ${String(status.attempt + 1)}` : 'attempt 1'
  if (status.state === 'failed') return typeof status.lastError === 'string' ? status.lastError : typeof status.reason === 'string' ? status.reason : ''
  if (status.state === 'waiting-credentials') return typeof status.lastError === 'string' ? status.lastError : ''
  if (status.state === 'closed') return isPlainObject(status.result) && status.result.cleanupError !== undefined ? String(status.result.cleanupError) : ''
  return ''
}

/**
 * Build the server array shown by the console: configured entries with their
 * runtime status, plus plugin-registered and retained-cleanup servers.
 * @param {object} options read facts.
 * @returns {Array<object>} one row per managed server.
 */
export function summarizeServers({ descriptor, views, toolCounts, userNames, baseNames, managerAvailable = true }) {
  const configured = effectiveServers(descriptor)
  const viewByName = new Map()
  for (const view of views) viewByName.set(view.name, view)
  const names = [...new Set([...Object.keys(configured), ...viewByName.keys()])]
  return names.map(name => {
    const entry = isPlainObject(configured[name]) ? configured[name] : null
    const view = viewByName.get(name)
    // Without the manager service no live status exists; report that instead of
    // pretending every configured server is still connecting.
    const status = view?.status ?? (managerAvailable === true
      ? (entry?.enabled === false ? { state: 'disabled' } : { state: 'connecting', attempt: 0 })
      : { state: 'unknown' })
    const source = userNames.has(name) ? 'user' : baseNames.has(name) ? 'inherited' : view !== undefined && view.configured === false ? 'registered' : entry === null ? 'registered' : 'inherited'
    return {
      name,
      configured: view?.configured ?? entry !== null,
      source,
      entry,
      display: describeEntry(entry),
      status,
      statusKey: statusKey(status),
      statusDetail: statusDetail(status),
      toolCount: toolCounts.get(name) ?? (isPlainObject(status) && typeof status.toolCount === 'number' ? status.toolCount : 0),
      removable: view?.configured !== false,
    }
  })
}

/**
 * Read the complete console state: Host facts, namespace metadata, managed
 * servers, and capability flags.
 * @param {import('@deepseek-ai/cordis').Context} ctx Host context.
 * @param {{ version?: string, logger?: object }} options plugin facts.
 * @returns {object} JSON-safe state.
 */
export function buildState(ctx, options = {}) {
  const profile = profileOf(ctx)
  const manager = managerOf(ctx)
  const located = resolveMcpNamespace(ctx)
  const capabilities = {
    mcpManager: manager !== undefined && typeof manager.list === 'function',
    settings: settingsOf(ctx) !== undefined,
    configEditor: configEditorOf(ctx) !== undefined,
    pluginManager: (() => { try { return ctx.get('pluginManager') !== undefined } catch { return false } })(),
    tools: hasToolRegistry(ctx),
  }
  const host = {
    plugin: 'dsh-mcp-store',
    version: options.version ?? null,
    profile: typeof profile?.name === 'string' ? profile.name : null,
    platform: process.platform,
    namespaceId: 'id' in located ? located.id : DEFAULT_NAMESPACE,
    managerModule: MANAGER_MODULE,
  }
  if (!('settings' in located)) {
    const views = capabilities.mcpManager ? manager.list() : []
    return {
      host,
      capabilities,
      namespace: null,
      servers: summarizeServers({ descriptor: undefined, views, toolCounts: new Map(), userNames: new Set(), baseNames: new Set(), managerAvailable: capabilities.mcpManager }),
      summary: summarizeServerStates([]),
      error: { code: located.code, message: located.error },
    }
  }
  const descriptor = readNamespace(located.settings, located.id)
  if (descriptor === undefined) {
    return {
      host,
      capabilities,
      namespace: null,
      servers: [],
      summary: summarizeServerStates([]),
      error: { code: 'namespace-unavailable', message: `The settings namespace "${located.id}" is not served. The manager row may be disabled or still starting.` },
    }
  }
  const userNames = userServerNames(descriptor)
  const baseNames = baseServerNames(descriptor)
  const views = capabilities.mcpManager ? manager.list() : []
  const nameSet = new Set([...Object.keys(effectiveServers(descriptor)), ...views.map(view => view.name)])
  const { tools: toolsByServer, error: toolError } = collectMcpTools(ctx, nameSet)
  // A registry read failure must not mask the manager's advertised count:
  // leave the map empty so summarizeServers falls back to status.toolCount.
  const toolCounts = toolError === undefined
    ? new Map([...toolsByServer].map(([name, list]) => [name, list.length]))
    : new Map()
  const servers = summarizeServers({ descriptor, views, toolCounts, userNames, baseNames, managerAvailable: capabilities.mcpManager })
  return {
    host,
    capabilities,
    namespace: {
      id: located.id,
      revision: descriptor.revision,
      writable: true,
      configPath: typeof located.configEditor.documentPath === 'string' ? located.configEditor.documentPath : null,
    },
    servers,
    summary: summarizeServerStates(servers),
    ...toolError === undefined ? {} : { toolError },
  }
}

/** Count servers by connection state for the header summary. */
export function summarizeServerStates(servers) {
  const summary = { total: servers.length, connected: 0, connecting: 0, failed: 0, disabled: 0, other: 0 }
  for (const server of servers) {
    const key = server.statusKey
    if (key === 'connected') summary.connected += 1
    else if (key === 'connecting' || key === 'reconnecting') summary.connecting += 1
    else if (key === 'failed' || key === 'failed:load' || key === 'failed:cleanup' || key === 'failed:gave-up' || key === 'failed:reconnect-disabled' || key === 'failed:unclosed-generation') summary.failed += 1
    else if (key === 'disabled') summary.disabled += 1
    else summary.other += 1
  }
  return summary
}

/**
 * Read the whole editable server configuration: effective, user, and base
 * layers for the configuration editor.
 * @param {import('@deepseek-ai/cordis').Context} ctx Host context.
 * @returns {{ ok: true, namespace: object, servers: object, userServers: Record<string,boolean>, baseServers: Record<string,boolean> } | { ok: false, code: string, error: string }} configuration facts.
 */
export function readConfiguration(ctx) {
  const located = resolveMcpNamespace(ctx)
  if (!('settings' in located)) return { ok: false, code: located.code, error: located.error }
  const descriptor = readNamespace(located.settings, located.id)
  if (descriptor === undefined) return { ok: false, code: 'namespace-unavailable', error: `The settings namespace "${located.id}" is not served.` }
  const users = userServerNames(descriptor)
  const bases = baseServerNames(descriptor)
  return {
    ok: true,
    namespace: {
      id: located.id,
      revision: descriptor.revision,
      configPath: typeof located.configEditor.documentPath === 'string' ? located.configEditor.documentPath : null,
    },
    servers: effectiveServers(descriptor),
    userServers: Object.fromEntries([...users].map(name => [name, true])),
    baseServers: Object.fromEntries([...bases].map(name => [name, true])),
  }
}

/**
 * Apply a desired server map through path-addressed settings edits.
 *
 * Servers a user layer owns are unset when removed; a server that only an
 * inherited layer provides cannot be removed through the user layer, so it is
 * disabled instead (matching the manager's documented behavior).
 * @param {import('@deepseek-ai/cordis').Context} ctx Host context.
 * @param {unknown} desiredServers untrusted desired map from a form or editor.
 * @param {number|undefined} expectedRevision revision the caller read.
 * @returns {Promise<{ changed: boolean, notes: string[], configuration: object }>} application result.
 * @throws {EntryError} for invalid entries; the Host settings service throws its own refusals.
 */
export async function applyServerConfig(ctx, desiredServers, expectedRevision) {
  const located = resolveMcpNamespace(ctx)
  if (!('settings' in located)) throw new EntryError(located.error)
  const descriptor = readNamespace(located.settings, located.id)
  if (descriptor === undefined) throw new EntryError(`The settings namespace "${located.id}" is not served.`)
  const next = normalizeServerMap(desiredServers)
  const current = effectiveServers(descriptor)
  const users = userServerNames(descriptor)
  const bases = baseServerNames(descriptor)
  const ops = []
  const notes = []
  for (const name of Object.keys(current)) {
    if (Object.hasOwn(next, name)) continue
    if (users.has(name)) ops.push({ op: 'unset', path: ['servers', name] })
    else if (bases.has(name)) {
      const disabled = { ...normalizeEntry(current[name]), enabled: false }
      ops.push({ op: 'set', path: ['servers', name], value: disabled })
      notes.push(`"${name}" is provided by an inherited configuration layer and cannot be deleted here; it was disabled instead.`)
    } else if (current[name] !== undefined) {
      ops.push({ op: 'unset', path: ['servers', name] })
    }
  }
  for (const [name, entry] of Object.entries(next)) {
    const adjusted = { ...entry }
    if (users.has(name) || !Object.hasOwn(current, name)) {
      ops.push({ op: 'set', path: ['servers', name], value: adjusted })
    } else {
      ops.push({ op: 'set', path: ['servers', name], value: adjusted })
    }
  }
  // The loop above restates every desired server; drop entries whose value is
  // unchanged so an unrelated edit never rewrites an inherited definition.
  const effectiveOps = ops.filter(op => op.op === 'unset' || !isDeeplyEqualJson(current[op.path[1]], op.value))
  if (effectiveOps.length === 0) {
    return { changed: false, notes, configuration: readConfiguration(ctx) }
  }
  await located.settings.mutate(located.id, effectiveOps, expectedRevision)
  return { changed: true, notes, configuration: readConfiguration(ctx) }
}

/**
 * Add, update, enable, disable, or delete one server.
 * @param {import('@deepseek-ai/cordis').Context} ctx Host context.
 * @param {{ action: string, name: string, entry?: unknown, enabled?: boolean, expectedRevision?: number }} request edit request.
 * @returns {Promise<{ changed: boolean, notes: string[], configuration: object }>} application result.
 */
export async function editServer(ctx, request) {
  const located = resolveMcpNamespace(ctx)
  if (!('settings' in located)) throw new EntryError(located.error)
  const descriptor = readNamespace(located.settings, located.id)
  if (descriptor === undefined) throw new EntryError(`The settings namespace "${located.id}" is not served.`)
  const name = assertServerName(request.name)
  const current = effectiveServers(descriptor)
  const users = userServerNames(descriptor)
  const bases = baseServerNames(descriptor)
  const revision = request.expectedRevision
  const notes = []
  if (request.action === 'delete') {
    if (!Object.hasOwn(current, name)) throw new EntryError(`no managed server named "${name}"`)
    if (!users.has(name) && bases.has(name)) {
      const disabled = { ...normalizeEntry(current[name]), enabled: false }
      await located.settings.mutate(located.id, [{ op: 'set', path: ['servers', name], value: disabled }], revision)
      return { changed: true, notes: [`"${name}" is inherited and cannot be deleted here; it was disabled instead.`], configuration: readConfiguration(ctx) }
    }
    await located.settings.mutate(located.id, [{ op: 'unset', path: ['servers', name] }], revision)
    return { changed: true, notes, configuration: readConfiguration(ctx) }
  }
  if (request.action === 'enabled') {
    if (!Object.hasOwn(current, name)) throw new EntryError(`no managed server named "${name}"`)
    const entry = normalizeEntry({ ...current[name], enabled: request.enabled === true })
    await located.settings.mutate(located.id, [{ op: 'set', path: ['servers', name], value: entry }], revision)
    return { changed: true, notes, configuration: readConfiguration(ctx) }
  }
  if (request.action !== 'create' && request.action !== 'update') {
    throw new EntryError(`unknown action "${String(request.action)}"`)
  }
  if (request.action === 'create' && Object.hasOwn(current, name)) {
    throw new EntryError(`a server named "${name}" already exists`)
  }
  if (request.action === 'update' && !Object.hasOwn(current, name)) {
    throw new EntryError(`no managed server named "${name}" exists`)
  }
  const entry = normalizeEntry(request.entry)
  await located.settings.mutate(located.id, [{ op: 'set', path: ['servers', name], value: entry }], revision)
  return { changed: true, notes, configuration: readConfiguration(ctx) }
}

/** Local deep equality for JSON-shaped values (key order irrelevant). */
function isDeeplyEqualJson(left, right) {
  if (left === right) return true
  if (typeof left !== typeof right || left === null || right === null || typeof left !== 'object') return false
  if (Array.isArray(left) || Array.isArray(right)) {
    if (!Array.isArray(left) || !Array.isArray(right) || left.length !== right.length) return false
    return left.every((item, index) => isDeeplyEqualJson(item, right[index]))
  }
  const leftKeys = Object.keys(left)
  const rightKeys = Object.keys(right)
  if (leftKeys.length !== rightKeys.length) return false
  return leftKeys.every(key => Object.hasOwn(right, key) && isDeeplyEqualJson(left[key], right[key]))
}

/** Read one server's live tools without caching. */
export function readServerTools(ctx, serverName) {
  const { tools, error } = collectMcpTools(ctx, [serverName])
  return { tools: tools.get(serverName) ?? [], error }
}

export { diffServerOps }
